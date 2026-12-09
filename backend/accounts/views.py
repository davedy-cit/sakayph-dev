"""
Views for accounts app - Authentication and user management.

TODO: Feature #2 - Driver Onboarding & Accreditation
- Add DriverAccreditationViewSet for document upload/review
- Add LGUOfficerViewSet for accreditation approval workflow

TODO: Feature #3 - Payment Integration
- Add WalletViewSet for balance, top-up, transaction history
- Add PaymentMethodViewSet for saved payment methods

TODO: Feature #5 - Safety/SOS Bantay
- Add EmergencyContactViewSet for trusted contacts
- Add SOSAlertViewSet for emergency alerts
- Add TripShareViewSet for real-time trip sharing

TODO: Feature #7 - Bagyo Mode
- Add driver notification for surge activation
"""
import pyotp
import qrcode
import io
import base64
from django.conf import settings
from django.utils import timezone
from rest_framework import status, viewsets, generics
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import get_user_model

from .models import User, Passenger, Driver
from .serializers import (
    UserRegistrationSerializer, UserLoginSerializer,
    OTPRequestSerializer, OTPVerifySerializer,
    UserSerializer, PassengerProfileSerializer,
    DriverProfileSerializer, DriverRegistrationSerializer,
    UserUpdateSerializer, PasswordChangeSerializer,
    CustomTokenObtainPairSerializer, CustomTokenRefreshSerializer,
)
from core.exceptions import (
    OTPError, OTPExpiredError, OTPInvalidError,
    OTPMaxAttemptsError, UserNotVerifiedError,
    ConflictError, ValidationError
)
from core.permissions import IsPassenger, IsDriver

User = get_user_model()


class AuthViewSet(viewsets.GenericViewSet):
    """
    Authentication viewset - registration, login, OTP verification.

    Single Responsibility: Only handles authentication flows.
    """
    permission_classes = [AllowAny]
    serializer_class = UserRegistrationSerializer

    def get_serializer_class(self):
        if self.action == 'register':
            return UserRegistrationSerializer
        elif self.action == 'login':
            return UserLoginSerializer
        elif self.action == 'request_otp':
            return OTPRequestSerializer
        elif self.action == 'verify_otp':
            return OTPVerifySerializer
        return UserRegistrationSerializer

    @action(detail=False, methods=['post'])
    def register(self, request):
        """Register a new user."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Generate OTP for verification
        otp_code = self._generate_otp()
        user.set_otp(otp_code)

        # In production, send OTP via SMS
        # For development, return OTP in response
        response_data = {
            'success': True,
            'message': 'Registration successful. Please verify your phone number.',
            'user_id': str(user.id),
            'user_role': user.user_role,
        }

        if settings.DEBUG:
            response_data['otp'] = otp_code
            response_data['otp_expires_in'] = f"{getattr(settings, 'OTP_TTL_MINUTES', 5)} minutes"

        return Response(response_data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def login(self, request):
        """Login with phone and password, then send OTP."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        # Generate OTP for 2FA
        otp_code = self._generate_otp()
        user.set_otp(otp_code)

        response_data = {
            'success': True,
            'message': 'Login successful. Please verify with OTP sent to your phone.',
            'user_id': str(user.id),
            'requires_otp': True,
        }

        if settings.DEBUG:
            response_data['otp'] = otp_code

        return Response(response_data)

    @action(detail=False, methods=['post'])
    def request_otp(self, request):
        """Request OTP for verification."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        phone = serializer.validated_data['phone']
        purpose = serializer.validated_data['purpose']

        try:
            user = User.objects.get(phone=phone)
        except User.DoesNotExist:
            # Don't reveal if user exists
            return Response({
                'success': True,
                'message': 'If the phone number is registered, an OTP has been sent.',
            })

        # Check if user can request OTP for this purpose
        if purpose == 'registration' and user.account_status != User.AccountStatus.PENDING_VERIFICATION:
            raise ValidationError('Account already verified')

        otp_code = self._generate_otp()
        user.set_otp(otp_code)

        response_data = {
            'success': True,
            'message': 'OTP sent to your phone number.',
        }

        if settings.DEBUG:
            response_data['otp'] = otp_code

        return Response(response_data)

    @action(detail=False, methods=['post'])
    def verify_otp(self, request):
        """Verify OTP and complete authentication."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        phone = serializer.validated_data['phone']
        code = serializer.validated_data['code']
        purpose = serializer.validated_data['purpose']

        try:
            user = User.objects.get(phone=phone)
        except User.DoesNotExist:
            raise OTPInvalidError('Invalid phone number or OTP')

        # Verify OTP
        max_attempts = getattr(settings, 'OTP_MAX_ATTEMPTS', 3)
        if not user.verify_otp(code, max_attempts=max_attempts):
            if user.otp_attempts >= max_attempts:
                raise OTPMaxAttemptsError('Maximum OTP attempts exceeded. Request a new OTP.')
            raise OTPInvalidError('Invalid or expired OTP')

        # Handle different purposes
        if purpose == 'registration':
            user.activate_account()
            message = 'Account verified successfully!'
        elif purpose == 'login':
            message = 'Login verified successfully!'
        elif purpose == 'password_reset':
            message = 'OTP verified. You can now reset your password.'
        elif purpose == 'phone_change':
            message = 'Phone number verified.'
        else:
            message = 'OTP verified successfully!'

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)

        return Response({
            'success': True,
            'message': message,
            'access_token': access_token,
            'refresh_token': str(refresh),
            'user': UserSerializer(user).data,
        })

    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def logout(self, request):
        """Logout - blacklist refresh token."""
        try:
            refresh_token = request.data.get('refresh_token')
            if refresh_token:
                token = RefreshToken(refresh_token)
                token.blacklist()
            return Response({'success': True, 'message': 'Logged out successfully'})
        except Exception as e:
            return Response({'success': True, 'message': 'Logged out'})

    def _generate_otp(self, length: int = 6) -> str:
        """Generate numeric OTP."""
        import random
        return ''.join(str(random.randint(0, 9)) for _ in range(length))


class CustomTokenObtainPairView(TokenObtainPairView):
    """Custom JWT token obtain view."""
    serializer_class = CustomTokenObtainPairSerializer


class CustomTokenRefreshView(TokenRefreshView):
    """Custom JWT token refresh view."""
    serializer_class = CustomTokenRefreshSerializer


class UserProfileViewSet(viewsets.ModelViewSet):
    """
    User profile management.

    Single Responsibility: Only handles user profile CRUD.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get_queryset(self):
        return User.objects.filter(id=self.request.user.id)

    def get_object(self):
        return self.request.user

    def get_serializer_class(self):
        if self.action in ['update', 'partial_update']:
            return UserUpdateSerializer
        return UserSerializer

    @action(detail=False, methods=['get', 'patch', 'put'])
    def me(self, request):
        """Get or update current user profile."""
        if request.method == 'GET':
            serializer = self.get_serializer(request.user)
            return Response(serializer.data)

        # Update profile
        serializer = self.get_serializer(request.user, data=request.data, partial=request.method == 'PATCH')
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def change_password(self, request):
        """Change password."""
        serializer = PasswordChangeSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'success': True, 'message': 'Password changed successfully'})

    @action(detail=False, methods=['post'])
    def update_fcm_token(self, request):
        """Update FCM token for push notifications."""
        fcm_token = request.data.get('fcm_token')
        device_id = request.data.get('device_id')

        if not fcm_token:
            return Response(
                {'success': False, 'error': 'FCM token is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = request.user
        user.fcm_token = fcm_token
        if device_id:
            user.device_id = device_id
        user.save(update_fields=['fcm_token', 'device_id'])

        return Response({'success': True, 'message': 'FCM token updated'})


class PassengerProfileViewSet(viewsets.GenericViewSet):
    """
    Passenger profile management.

    Single Responsibility: Only handles passenger-specific operations.
    """
    permission_classes = [IsAuthenticated, IsPassenger]
    serializer_class = PassengerProfileSerializer

    def get_object(self):
        return self.request.user.passenger_profile

    @action(detail=False, methods=['get'])
    def me(self, request):
        """Get current passenger profile."""
        serializer = self.get_serializer(request.user.passenger_profile)
        return Response(serializer.data)

    @action(detail=False, methods=['put', 'patch'])
    def update_profile(self, request):
        """Update passenger profile."""
        passenger = request.user.passenger_profile
        serializer = self.get_serializer(passenger, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def add_emergency_contact(self, request):
        """Add emergency contact."""
        contact = request.data
        required_fields = ['name', 'phone', 'relationship']

        for field in required_fields:
            if field not in contact:
                return Response(
                    {'success': False, 'error': f'{field} is required'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        passenger = request.user.passenger_profile
        contacts = passenger.emergency_contacts or []
        contacts.append(contact)
        passenger.emergency_contacts = contacts
        passenger.save(update_fields=['emergency_contacts'])

        return Response({'success': True, 'message': 'Emergency contact added'})

    @action(detail=False, methods=['delete'])
    def remove_emergency_contact(self, request):
        """Remove emergency contact by index."""
        index = request.data.get('index')
        if index is None:
            return Response(
                {'success': False, 'error': 'Index is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        passenger = request.user.passenger_profile
        contacts = passenger.emergency_contacts or []

        if 0 <= index < len(contacts):
            contacts.pop(index)
            passenger.emergency_contacts = contacts
            passenger.save(update_fields=['emergency_contacts'])
            return Response({'success': True, 'message': 'Emergency contact removed'})

        return Response(
            {'success': False, 'error': 'Invalid index'},
            status=status.HTTP_400_BAD_REQUEST
        )


class DriverProfileViewSet(viewsets.GenericViewSet):
    """
    Driver profile management.

    Single Responsibility: Only handles driver-specific operations.
    """
    permission_classes = [IsAuthenticated, IsDriver]
    serializer_class = DriverProfileSerializer

    def get_object(self):
        return self.request.user.driver_profile

    @action(detail=False, methods=['get'])
    def me(self, request):
        """Get current driver profile."""
        serializer = self.get_serializer(request.user.driver_profile)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def register_driver(self, request):
        """Register as driver (complete driver profile)."""
        user = request.user

        if user.user_role != User.UserRole.DRIVER:
            user.user_role = User.UserRole.DRIVER
            user.save(update_fields=['user_role'])

        # Check if driver profile already exists (e.g. created by post_save signal)
        driver_exists = Driver.objects.filter(id=user.id).exists()

        # Let serializer handle creation/update - don't pre-create Driver
        serializer = DriverRegistrationSerializer(
            data=request.data, context={'request': request}
        )
        serializer.is_valid(raise_exception=True)
        driver = serializer.save()

        status_code = status.HTTP_200_OK if driver_exists else status.HTTP_201_CREATED
        return Response(
            DriverProfileSerializer(driver).data,
            status=status_code
        )

    @action(detail=False, methods=['post'])
    def accredit(self, request):
        """Test-only: accredit the driver (sets accreditation_status to verified).

        Only available in DEBUG mode. Used by E2E tests to accredit drivers
        so they can access endpoints requiring IsAccreditedDriver permission.
        """
        if not settings.DEBUG:
            return Response(
                {'error': 'Endpoint only available in debug mode.'},
                status=status.HTTP_403_FORBIDDEN
            )

        driver = request.user.driver_profile
        driver.accreditation_status = Driver.AccreditationStatus.VERIFIED
        driver.save(update_fields=['accreditation_status', 'updated_at'])

        return Response({
            'success': True,
            'message': 'Driver accredited successfully.',
            'accreditation_status': driver.accreditation_status,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['put', 'patch'])
    def update_profile(self, request):
        """Update driver profile."""
        try:
            driver = request.user.driver_profile
        except Driver.DoesNotExist:
            return Response(
                {'success': False, 'error': 'Driver profile not found.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        serializer = DriverProfileSerializer(driver, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def go_online(self, request):
        """Set driver as online."""
        try:
            driver = request.user.driver_profile
        except Driver.DoesNotExist:
            return Response(
                {'success': False, 'error': 'Driver profile not found. Please complete your driver registration.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            driver.go_online()
            return Response({'success': True, 'message': 'You are now online'})
        except ValueError as e:
            return Response(
                {'success': False, 'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=False, methods=['post'])
    def go_offline(self, request):
        """Set driver as offline."""
        try:
            driver = request.user.driver_profile
        except Driver.DoesNotExist:
            return Response(
                {'success': False, 'error': 'Driver profile not found.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        driver.go_offline()
        return Response({'success': True, 'message': 'You are now offline'})

    @action(detail=False, methods=['post'])
    def update_location(self, request):
        """Update driver's current location."""
        latitude = request.data.get('latitude')
        longitude = request.data.get('longitude')

        if latitude is None or longitude is None:
            return Response(
                {'success': False, 'error': 'Latitude and longitude are required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            latitude = float(latitude)
            longitude = float(longitude)
        except (ValueError, TypeError):
            return Response(
                {'success': False, 'error': 'Invalid coordinates'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            driver = request.user.driver_profile
        except Driver.DoesNotExist:
            return Response(
                {'success': False, 'error': 'Driver profile not found.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        driver.update_location(latitude, longitude)

        return Response({
            'success': True,
            'message': 'Location updated',
            'location': {'latitude': latitude, 'longitude': longitude}
        })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def user_dashboard(request):
    """Get user dashboard data based on role."""
    user = request.user

    if user.is_passenger:
        passenger = getattr(user, 'passenger_profile', None)
        return Response({
            'user_type': 'passenger',
            'profile': PassengerProfileSerializer(passenger).data if passenger else None,
        })
    elif user.is_driver:
        driver = getattr(user, 'driver_profile', None)
        return Response({
            'user_type': 'driver',
            'profile': DriverProfileSerializer(driver).data if driver else None,
        })
    else:
        return Response({
            'user_type': 'admin',
            'profile': UserSerializer(user).data,
        })