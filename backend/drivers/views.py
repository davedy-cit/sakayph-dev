"""
Views for drivers app - Vehicle, Accreditation, Documents, LGU Officer.
"""
import base64
from rest_framework import status, viewsets, generics
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.utils import timezone
from django.db.models import Q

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
        obj, created = DriverAccreditation.objects.get_or_create(driver=self.request.user)
        return obj

    @action(detail=False, methods=['get'])
    def me(self, request):
        """Get current driver's accreditation status."""
        accreditation, created = DriverAccreditation.objects.get_or_create(driver=request.user)
        serializer = self.get_serializer(accreditation)
        return Response(serializer.data)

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

        # TODO: Filter by officer's assigned LGU when LGU officer profile is implemented
        return DriverAccreditation.objects.select_related('driver', 'lgu_unit', 'verified_by').all()

    @action(detail=False, methods=['get'])
    def pending(self, request):
        """List pending accreditation applications."""
        queryset = self.get_queryset().filter(
            accreditation_status__in=[
                DriverAccreditation.AccreditationStatus.PENDING,
                DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW
            ]
        )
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
        return DriverDocument.objects.filter(
            status=DriverDocument.DocumentStatus.PENDING
        ).select_related('driver', 'reviewed_by')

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

        # If driver_id not provided, try to find from badge_number pattern
        # Badge format: LGU_CODE-YEAR-SEQUENCE
        if not driver_id and lgu_code:
            # We need driver_id for the service - would need to parse badge or add endpoint
            return Response(
                {'success': False, 'error': 'driver_id or lgu_code with driver lookup needed'},
                status=status.HTTP_400_BAD_REQUEST
            )

        service = AccreditationService()
        result = service.verify_accreditation(
            driver_id=driver_id,
            lgu_code=lgu_code or '',
            badge_number=badge_number
        )

        if result.get('success'):
            return Response(result)
        return Response(result, status=status.HTTP_404_NOT_FOUND if not result.get('verified') else status.HTTP_200_OK)