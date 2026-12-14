"""
Views for drivers app - Vehicle, Accreditation, Documents, LGU Officer.
"""
import base64
from rest_framework import status, viewsets, generics
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import NotFound
from django.http import Http404
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.utils import timezone
from django.db.models import Q
from django.conf import settings

from .models import (
    Vehicle, LGUUnit, DriverAccreditation, DriverDocument,
    VehicleInspection, Franchise, DriverTraining
)
from .serializers import (
    VehicleSerializer, VehicleRegistrationSerializer,
    LGUUnitSerializer, DriverAccreditationSerializer,
    DriverAccreditationApplicationSerializer,
    DriverDocumentSerializer, VehicleInspectionSerializer,
    FranchiseSerializer, DriverTrainingSerializer,
    DriverProfileSerializer
)
from core.permissions import (
    IsDriver, IsAccreditedDriver, IsLGUOfficer,
    CanVerifyDocuments, IsAccreditationOwner, CanReviewAccreditation
)
from core.exceptions import ValidationError
from drivers.services import (
    AccreditationService, VehicleService, DocumentService,
    InspectionService, FranchiseService, TrainingService
)


class VehicleViewSet(viewsets.ModelViewSet):
    """
    Vehicle CRUD for drivers.

    Endpoints:
    GET    /api/v1/driver/vehicles/              # List driver's vehicles
    POST   /api/v1/driver/vehicles/              # Register vehicle
    GET    /api/v1/driver/vehicles/{id}/         # Get vehicle details
    PUT    /api/v1/driver/vehicles/{id}/         # Update vehicle
    PATCH  /api/v1/driver/vehicles/{id}/         # Partial update
    DELETE /api/v1/driver/vehicles/{id}/         # Delete vehicle
    POST   /api/v1/driver/vehicles/{id}/set-primary/
    """
    permission_classes = [IsAuthenticated, IsDriver]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    serializer_class = VehicleSerializer

    def get_queryset(self):
        return Vehicle.objects.filter(driver=self.request.user)

    def get_serializer_class(self):
        if self.action == 'create':
            return VehicleRegistrationSerializer
        return VehicleSerializer

    def perform_create(self, serializer):
        serializer.save(driver=self.request.user)

    @action(detail=True, methods=['post'])
    def set_primary(self, request, pk=None):
        """Set vehicle as primary."""
        vehicle = self.get_object()
        Vehicle.objects.filter(driver=request.user).update(is_primary=False)
        vehicle.is_primary = True
        vehicle.save(update_fields=['is_primary'])
        return Response({'success': True, 'message': 'Primary vehicle updated'})


class DriverAccreditationViewSet(viewsets.ModelViewSet):
    """
    Driver accreditation workflow (Sertipikadong Manong).

    Endpoints:
    GET    /api/v1/driver/accreditation/         # Get my accreditation status
    POST   /api/v1/driver/accreditation/apply/   # Submit accreditation application
    GET    /api/v1/driver/accreditation/badge/   # Get badge data (QR code, etc.)
    """
    permission_classes = [IsAuthenticated, IsDriver]
    serializer_class = DriverAccreditationSerializer

    def get_queryset(self):
        return DriverAccreditation.objects.filter(driver=self.request.user)

    def get_object(self):
        try:
            return DriverAccreditation.objects.get(driver=self.request.user)
        except DriverAccreditation.DoesNotExist:
            raise Http404("No accreditation found for this driver")

    @action(detail=False, methods=['get'])
    def me(self, request):
        """Get current driver's accreditation status."""
        try:
            accreditation = DriverAccreditation.objects.get(driver=request.user)
            serializer = self.get_serializer(accreditation)
            return Response(serializer.data)
        except DriverAccreditation.DoesNotExist:
            # Return status info without creating a record
            return Response({
                'accreditation_status': 'not_applied',
                'message': 'No accreditation application found. Use POST /apply/ to submit.',
                'driver_id': str(request.user.id),
                'has_license': bool(getattr(request.user, 'driver_profile', None) and request.user.driver_profile.license_number)
            }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def apply(self, request):
        """Submit accreditation application with documents."""
        serializer = DriverAccreditationApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        lgu_code = serializer.validated_data['lgu_code']
        documents = serializer.validated_data.get('documents', [])

        service = AccreditationService()
        result = service.submit_application(
            driver_id=str(request.user.id),
            lgu_code=lgu_code,
            documents=documents
        )

        if result.get('success'):
            return Response(result, status=status.HTTP_201_CREATED)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['get'])
    def badge(self, request):
        """Get badge data with QR code for display."""
        try:
            accreditation = DriverAccreditation.objects.get(driver=request.user)
        except DriverAccreditation.DoesNotExist:
            return Response(
                {'success': False, 'error': 'No accreditation found'},
                status=status.HTTP_404_NOT_FOUND
            )

        service = AccreditationService()
        result = service.generate_badge(accreditation)

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)


class DriverDocumentViewSet(viewsets.ModelViewSet):
    """
    Document upload and management.

    Endpoints:
    GET    /api/v1/driver/documents/             # List documents
    POST   /api/v1/driver/documents/             # Upload document
    GET    /api/v1/driver/documents/{id}/        # Get document
    PUT    /api/v1/driver/documents/{id}/        # Update document
    PATCH  /api/v1/driver/documents/{id}/        # Partial update
    DELETE /api/v1/driver/documents/{id}/        # Delete document
    """
    permission_classes = [IsAuthenticated, IsDriver]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    serializer_class = DriverDocumentSerializer

    def get_queryset(self):
        return DriverDocument.objects.filter(driver=self.request.user)

    def perform_create(self, serializer):
        serializer.save(driver=self.request.user)

    @action(detail=True, methods=['post'])
    def resubmit(self, request, pk=None):
        """Resubmit a rejected document with a new file (driver side)."""
        document = self.get_object()

        if document.status != DriverDocument.DocumentStatus.REJECTED:
            return Response(
                {'success': False, 'error': 'Only rejected documents can be resubmitted'},
                status=status.HTTP_400_BAD_REQUEST
            )

        file = request.FILES.get('file')
        if not file:
            return Response(
                {'success': False, 'error': 'File is required for resubmission'},
                status=status.HTTP_400_BAD_REQUEST
            )

        notes = request.data.get('notes', '')

        service = DocumentService()
        result = service.resubmit_document(
            document_id=str(document.id),
            file=file,
            notes=notes
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)


class VehicleInspectionViewSet(viewsets.ModelViewSet):
    """
    Vehicle inspection records.

    Endpoints:
    GET    /api/v1/driver/inspections/           # List inspections
    POST   /api/v1/driver/inspections/           # Create inspection
    GET    /api/v1/driver/inspections/{id}/      # Get inspection
    PUT    /api/v1/driver/inspections/{id}/      # Update inspection
    DELETE /api/v1/driver/inspections/{id}/      # Delete inspection
    """
    permission_classes = [IsAuthenticated, IsDriver]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    serializer_class = VehicleInspectionSerializer

    def get_queryset(self):
        return VehicleInspection.objects.filter(vehicle__driver=self.request.user)


class FranchiseViewSet(viewsets.ModelViewSet):
    """
    Franchise/permit management.

    Endpoints:
    GET    /api/v1/driver/franchises/            # List franchises
    POST   /api/v1/driver/franchises/            # Create franchise
    GET    /api/v1/driver/franchises/{id}/       # Get franchise
    PUT    /api/v1/driver/franchises/{id}/       # Update franchise
    DELETE /api/v1/driver/franchises/{id}/       # Delete franchise
    """
    permission_classes = [IsAuthenticated, IsDriver]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    serializer_class = FranchiseSerializer

    def get_queryset(self):
        return Franchise.objects.filter(vehicle__driver=self.request.user)


class DriverTrainingViewSet(viewsets.ModelViewSet):
    """
    Driver training certificates.

    Endpoints:
    GET    /api/v1/driver/trainings/             # List trainings
    POST   /api/v1/driver/trainings/             # Add training
    GET    /api/v1/driver/trainings/{id}/        # Get training
    PUT    /api/v1/driver/trainings/{id}/        # Update training
    DELETE /api/v1/driver/trainings/{id}/        # Delete training
    """
    permission_classes = [IsAuthenticated, IsDriver]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    serializer_class = DriverTrainingSerializer

    def get_queryset(self):
        return DriverTraining.objects.filter(driver=self.request.user)


class DriverProfileViewSet(viewsets.GenericViewSet):
    """
    Extended driver profile with all onboarding data.

    Endpoints:
    GET    /api/v1/driver/profile/me/            # Get full driver profile
    """
    permission_classes = [IsAuthenticated, IsDriver]
    serializer_class = DriverProfileSerializer

    @action(detail=False, methods=['get'])
    def me(self, request):
        """Get complete driver profile with accreditation, vehicles, documents."""
        # Pass the User instance since the serializer accesses both User and Driver fields
        serializer = self.get_serializer(request.user)
        return Response(serializer.data)


# ==================== LGU Officer Views ====================

class LGUUnitViewSet(viewsets.ReadOnlyModelViewSet):
    """
    LGU unit lookup (public for driver application).

    Endpoints:
    GET    /api/v1/lgu/units/                    # List active LGUs
    GET    /api/v1/lgu/units/{id}/               # Get LGU details
    """
    permission_classes = [AllowAny]
    serializer_class = LGUUnitSerializer
    queryset = LGUUnit.objects.filter(is_active=True)


class LGUAccreditationViewSet(viewsets.ModelViewSet):
    """
    LGU Officer accreditation review.

    Endpoints:
    GET    /api/v1/lgu/accreditations/           # List all accreditations (with filters)
    GET    /api/v1/lgu/accreditations/pending/   # List pending applications
    GET    /api/v1/lgu/accreditations/{id}/      # Review application details
    POST   /api/v1/lgu/accreditations/{id}/approve/
    POST   /api/v1/lgu/accreditations/{id}/reject/
    POST   /api/v1/lgu/accreditations/{id}/request-more-docs/
    """
    permission_classes = [IsAuthenticated, IsLGUOfficer]
    serializer_class = DriverAccreditationSerializer

    def get_queryset(self):
        # LGU officers see applications for their LGU (or all if admin)
        user = self.request.user
        if user.is_staff or user.is_superuser:
            return DriverAccreditation.objects.select_related('driver', 'lgu_unit', 'verified_by').all()

        # Filter by officer's assigned LGU unit
        if hasattr(user, 'lgu_officer_profile') and user.lgu_officer_profile.is_active:
            return DriverAccreditation.objects.select_related(
                'driver', 'lgu_unit', 'verified_by'
            ).filter(lgu_unit=user.lgu_officer_profile.lgu_unit)

        # No LGU assignment - return empty queryset
        return DriverAccreditation.objects.none()

    @action(detail=False, methods=['get'])
    def pending(self, request):
        """List pending accreditation applications."""
        queryset = self.get_queryset()

        # Status filter: if provided, filter by that status; otherwise default
        # to pending and document_review applications.
        status = request.query_params.get('status')
        if status:
            queryset = queryset.filter(accreditation_status=status)
        else:
            queryset = queryset.filter(
                accreditation_status__in=[
                    DriverAccreditation.AccreditationStatus.PENDING,
                    DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW
                ]
            )

        # Search filter across driver full name, phone, and badge number.
        search = request.query_params.get('search')
        if search:
            queryset = queryset.filter(
                Q(driver__full_name__icontains=search)
                | Q(driver__phone__icontains=search)
                | Q(badge_number__icontains=search)
            )

        # Ordering.
        ordering = request.query_params.get('ordering')
        if ordering:
            queryset = queryset.order_by(ordering)

        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated, CanReviewAccreditation])
    def approve(self, request, pk=None):
        """Approve accreditation application."""
        accreditation = self.get_object()
        notes = request.data.get('notes', '')

        service = AccreditationService()
        result = service.review_application(
            accreditation_id=str(accreditation.id),
            officer_id=str(request.user.id),
            action='approve',
            notes=notes
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated, CanReviewAccreditation])
    def reject(self, request, pk=None):
        """Reject accreditation application."""
        accreditation = self.get_object()
        notes = request.data.get('notes', '')

        if not notes:
            return Response(
                {'success': False, 'error': 'Rejection reason is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        service = AccreditationService()
        result = service.review_application(
            accreditation_id=str(accreditation.id),
            officer_id=str(request.user.id),
            action='reject',
            notes=notes
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated, CanReviewAccreditation])
    def request_more_docs(self, request, pk=None):
        """Request more documents from driver."""
        accreditation = self.get_object()
        notes = request.data.get('notes', '')

        if not notes:
            return Response(
                {'success': False, 'error': 'Notes explaining what documents are needed is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        service = AccreditationService()
        result = service.review_application(
            accreditation_id=str(accreditation.id),
            officer_id=str(request.user.id),
            action='request_docs',
            notes=notes
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)


class LGUDocumentViewSet(viewsets.ModelViewSet):
    """
    LGU Officer document verification.

    Endpoints:
    GET    /api/v1/lgu/documents/                # List documents for review
    GET    /api/v1/lgu/documents/{id}/           # Get document
    POST   /api/v1/lgu/documents/{id}/approve/   # Approve document
    POST   /api/v1/lgu/documents/{id}/reject/    # Reject document
    """
    permission_classes = [IsAuthenticated, CanVerifyDocuments]
    serializer_class = DriverDocumentSerializer

    def get_queryset(self):
        user = self.request.user
        # Admin/staff see all documents (pending, approved, rejected)
        if user.is_staff or user.is_superuser:
            queryset = DriverDocument.objects.all().select_related('driver', 'reviewed_by', 'driver__accreditation', 'driver__accreditation__lgu_unit')
        else:
            # LGU officers see all documents for applications in their LGU unit
            if hasattr(user, 'lgu_officer_profile') and user.lgu_officer_profile.is_active:
                lgu_unit = user.lgu_officer_profile.lgu_unit
                if lgu_unit:
                    queryset = DriverDocument.objects.filter(
                        driver__accreditation__lgu_unit=lgu_unit
                    ).select_related('driver', 'reviewed_by', 'driver__accreditation', 'driver__accreditation__lgu_unit')
                else:
                    return DriverDocument.objects.none()
            else:
                return DriverDocument.objects.none()

        # Support filtering by accreditation (application) ID via query param
        application_id = self.request.query_params.get('application')
        if application_id:
            queryset = queryset.filter(driver__accreditation__id=application_id)

        return queryset

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approve document."""
        document = self.get_object()
        notes = request.data.get('notes', '')

        service = DocumentService()
        result = service.verify_document(
            document_id=str(document.id),
            officer_id=str(request.user.id),
            approve=True,
            notes=notes
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Reject document."""
        document = self.get_object()
        notes = request.data.get('notes', '')

        if not notes:
            return Response(
                {'success': False, 'error': 'Rejection reason is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        service = DocumentService()
        result = service.verify_document(
            document_id=str(document.id),
            officer_id=str(request.user.id),
            approve=False,
            notes=notes
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_400_BAD_REQUEST)


# ==================== Public Verification ====================

class BadgeVerificationView(generics.GenericAPIView):
    """
    Public badge verification endpoint.

    Endpoint:
    GET    /api/v1/public/verify-badge/?badge_number=MM-QC-001-2024-00123
    """
    permission_classes = [AllowAny]

    def get(self, request):
        badge_number = request.query_params.get('badge_number')
        lgu_code = request.query_params.get('lgu_code')
        driver_id = request.query_params.get('driver_id')

        if not badge_number:
            return Response(
                {'success': False, 'error': 'badge_number is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # badge_number is unique, so we can verify with just the badge number.
        # lgu_code and driver_id are optional additional filters.
        service = AccreditationService()
        result = service.verify_accreditation(
            driver_id=driver_id,
            lgu_code=lgu_code or '',
            badge_number=badge_number
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_404_NOT_FOUND if not result.get('verified') else status.HTTP_200_OK)


# ==================== Test Utilities (DEBUG only) ====================

@api_view(['POST'])
@permission_classes([AllowAny])
def test_create_lgu_officer_profile(request):
    """
    Test-only endpoint to create LGUOfficerProfile for a user.
    Only available when DEBUG=True.

    POST /api/v1/driver/test/create-lgu-officer-profile/
    {
        "user_id": "uuid",
        "lgu_unit_id": "uuid",
        "position": "LGU Officer" (optional)
    }
    """
    if not settings.DEBUG:
        return Response(
            {'error': 'This endpoint is only available in DEBUG mode'},
            status=status.HTTP_403_FORBIDDEN
        )

    user_id = request.data.get('user_id')
    lgu_unit_id = request.data.get('lgu_unit_id')
    position = request.data.get('position', 'LGU Officer')

    if not user_id or not lgu_unit_id:
        return Response(
            {'error': 'user_id and lgu_unit_id are required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    from accounts.models import User
    from drivers.models import LGUUnit, LGUOfficerProfile

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response(
            {'error': 'User not found'},
            status=status.HTTP_404_NOT_FOUND
        )

    try:
        lgu_unit = LGUUnit.objects.get(id=lgu_unit_id)
    except LGUUnit.DoesNotExist:
        return Response(
            {'error': 'LGU unit not found'},
            status=status.HTTP_404_NOT_FOUND
        )

    # Create or update LGUOfficerProfile
    profile, created = LGUOfficerProfile.objects.update_or_create(
        user=user,
        defaults={
            'lgu_unit': lgu_unit,
            'position': position,
            'is_active': True
        }
    )

    return Response({
        'success': True,
        'created': created,
        'profile_id': str(profile.id),
        'user_id': str(user.id),
        'lgu_unit_code': lgu_unit.code
    }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def test_promote_to_staff(request):
    """
    Test-only endpoint to promote a user to staff.
    Only available when DEBUG=True.

    POST /api/v1/driver/test/promote-to-staff/
    {
        "user_id": "uuid"
    }
    """
    if not settings.DEBUG:
        return Response(
            {'error': 'This endpoint is only available in DEBUG mode'},
            status=status.HTTP_403_FORBIDDEN
        )

    user_id = request.data.get('user_id')

    if not user_id:
        return Response(
            {'error': 'user_id is required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    from accounts.models import User

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response(
            {'error': 'User not found'},
            status=status.HTTP_404_NOT_FOUND
        )

    user.is_staff = True
    user.save(update_fields=['is_staff'])

    return Response({
        'success': True,
        'user_id': str(user.user_id),
        'is_staff': user.is_staff
    })