"""
Serializers for accounts app - User authentication and profiles.
"""
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from django.contrib.auth import get_user_model
from phonenumber_field.serializerfields import PhoneNumberField
from .models import User, Passenger, Driver
from core.exceptions import OTPError, OTPExpiredError, OTPInvalidError, OTPMaxAttemptsError, UserNotVerifiedError

User = get_user_model()


class UserRegistrationSerializer(serializers.ModelSerializer):
    """Serializer for user registration."""

    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True)
    user_role = serializers.ChoiceField(choices=User.UserRole.choices, default=User.UserRole.PASSENGER)
    lgu_unit = serializers.UUIDField(required=False, write_only=True)

    class Meta:
        model = User
        fields = [
            'phone', 'full_name', 'email', 'password', 'password_confirm',
            'user_role', 'date_of_birth', 'gender', 'lgu_unit'
        ]
        extra_kwargs = {
            'email': {'required': False},
        }

    def validate(self, attrs):
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError({'password_confirm': 'Passwords do not match'})

        user_role = attrs.get('user_role', User.UserRole.PASSENGER)
        lgu_unit = attrs.get('lgu_unit')

        if user_role == User.UserRole.LGU_OFFICER and not lgu_unit:
            raise serializers.ValidationError({
                'lgu_unit': 'LGU unit is required for LGU officer registration.'
            })

        return attrs

    def validate_phone(self, value):
        # Check if phone already exists
        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError('A user with this phone number already exists')
        return value

    def create(self, validated_data):
        validated_data.pop('password_confirm')
        user_role = validated_data.pop('user_role', User.UserRole.PASSENGER)
        lgu_unit_id = validated_data.pop('lgu_unit', None)

        user = User.objects.create_user(
            phone=validated_data['phone'],
            password=validated_data['password'],
            full_name=validated_data['full_name'],
            email=validated_data.get('email'),
            user_role=user_role,
            date_of_birth=validated_data.get('date_of_birth'),
            gender=validated_data.get('gender'),
        )

        # Passenger/Driver profile is created automatically via post_save signal
        # (see accounts/signals.py create_user_profile)

        # Create LGUOfficerProfile for LGU officers with their selected LGU unit
        if user_role == User.UserRole.LGU_OFFICER and lgu_unit_id:
            from drivers.models import LGUOfficerProfile, LGUUnit
            try:
                lgu_unit = LGUUnit.objects.get(id=lgu_unit_id)
                LGUOfficerProfile.objects.create(
                    user=user,
                    lgu_unit=lgu_unit,
                    position='LGU Officer',
                    is_active=True,
                )
            except LGUUnit.DoesNotExist:
                # LGU unit not found — profile creation skipped; admin can assign later
                pass

        return user


class UserLoginSerializer(serializers.Serializer):
    """Serializer for user login (phone + password)."""

    phone = PhoneNumberField(region='PH')
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        phone = attrs['phone']
        password = attrs['password']

        try:
            user = User.objects.get(phone=phone)
        except User.DoesNotExist:
            raise serializers.ValidationError('Invalid credentials')

        if not user.check_password(password):
            raise serializers.ValidationError('Invalid credentials')

        if not user.is_active:
            raise UserNotVerifiedError('Account is not active')

        if user.account_status == User.AccountStatus.SUSPENDED:
            raise UserNotVerifiedError('Account is suspended')

        if user.account_status == User.AccountStatus.BANNED:
            raise UserNotVerifiedError('Account is banned')

        attrs['user'] = user
        return attrs


class OTPRequestSerializer(serializers.Serializer):
    """Serializer for OTP request."""

    phone = PhoneNumberField(region='PH')
    purpose = serializers.ChoiceField(
        choices=[
            ('registration', 'Registration'),
            ('login', 'Login'),
            ('password_reset', 'Password Reset'),
            ('phone_change', 'Phone Change'),
        ],
        default='registration'
    )


class OTPVerifySerializer(serializers.Serializer):
    """Serializer for OTP verification."""

    phone = PhoneNumberField(region='PH')
    code = serializers.CharField(min_length=6, max_length=6)
    purpose = serializers.ChoiceField(
        choices=[
            ('registration', 'Registration'),
            ('login', 'Login'),
            ('password_reset', 'Password Reset'),
            ('phone_change', 'Phone Change'),
        ],
        default='registration'
    )


class UserSerializer(serializers.ModelSerializer):
    """Serializer for user profile."""

    user_role_display = serializers.CharField(source='get_user_role_display', read_only=True)
    account_status_display = serializers.CharField(source='get_account_status_display', read_only=True)
    is_passenger = serializers.BooleanField(read_only=True)
    is_driver = serializers.BooleanField(read_only=True)
    subtype_profile = serializers.SerializerMethodField()
    lgu_unit_id = serializers.SerializerMethodField()
    lgu_unit_name = serializers.SerializerMethodField()
    lgu_unit_code = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'full_name', 'phone', 'email', 'date_of_birth', 'gender',
            'user_role', 'user_role_display', 'account_status', 'account_status_display',
            'registration_date', 'last_login', 'is_passenger', 'is_driver',
            'profile_image', 'subtype_profile', 'is_staff', 'is_superuser',
            'lgu_unit_id', 'lgu_unit_name', 'lgu_unit_code',
        ]
        read_only_fields = [
            'id', 'phone', 'registration_date', 'last_login',
            'user_role', 'account_status', 'is_staff', 'is_superuser',
        ]

    def get_subtype_profile(self, obj):
        if obj.is_passenger and hasattr(obj, 'passenger_profile'):
            return PassengerProfileSerializer(obj.passenger_profile).data
        elif obj.is_driver and hasattr(obj, 'driver_profile'):
            return DriverProfileSerializer(obj.driver_profile).data
        return None

    def get_lgu_unit_id(self, obj):
        """Get LGU unit ID for LGU officers."""
        if obj.user_role == User.UserRole.LGU_OFFICER and hasattr(obj, 'lgu_officer_profile'):
            profile = obj.lgu_officer_profile
            if profile and profile.lgu_unit:
                return str(profile.lgu_unit.id)
        return None

    def get_lgu_unit_name(self, obj):
        """Get LGU unit name for LGU officers."""
        if obj.user_role == User.UserRole.LGU_OFFICER and hasattr(obj, 'lgu_officer_profile'):
            profile = obj.lgu_officer_profile
            if profile and profile.lgu_unit:
                return profile.lgu_unit.name
        return None

    def get_lgu_unit_code(self, obj):
        """Get LGU unit code for LGU officers."""
        if obj.user_role == User.UserRole.LGU_OFFICER and hasattr(obj, 'lgu_officer_profile'):
            profile = obj.lgu_officer_profile
            if profile and profile.lgu_unit:
                return profile.lgu_unit.code
        return None


class PassengerProfileSerializer(serializers.ModelSerializer):
    """Serializer for passenger profile."""

    passenger_id = serializers.UUIDField(source='id', read_only=True)
    user_name = serializers.CharField(source='id.full_name', read_only=True)
    user_phone = PhoneNumberField(source='id.phone', read_only=True)
    rating_avg_display = serializers.DecimalField(source='rating_avg', max_digits=2, decimal_places=1, read_only=True)

    class Meta:
        model = Passenger
        fields = [
            'passenger_id', 'user_name', 'user_phone', 'home_address',
            'gcash_number', 'verified_at', 'rating_avg', 'rating_avg_display',
            'preferred_payment_method', 'notify_ride_updates', 'notify_promotions',
            'notify_safety', 'emergency_contacts',
        ]
        read_only_fields = ['passenger_id', 'verified_at', 'rating_avg']


class DriverProfileSerializer(serializers.ModelSerializer):
    """Serializer for driver profile."""

    driver_id = serializers.UUIDField(source='id', read_only=True)
    user_name = serializers.CharField(source='id.full_name', read_only=True)
    user_phone = PhoneNumberField(source='id.phone', read_only=True)
    accreditation_status_display = serializers.CharField(source='get_accreditation_status_display', read_only=True)
    rating_display = serializers.DecimalField(source='rating', max_digits=2, decimal_places=1, read_only=True)
    current_location = serializers.SerializerMethodField()

    class Meta:
        model = Driver
        fields = [
            'driver_id', 'user_name', 'user_phone', 'license_number',
            'accreditation_status', 'accreditation_status_display',
            'is_online', 'rating', 'rating_display', 'total_trips',
            'current_location', 'max_search_radius_km', 'accepts_pakyawan',
            'preferred_modes', 'license_image', 'id_image', 'selfie_image',
            'payout_method', 'payout_account', 'payout_name',
        ]
        read_only_fields = [
            'driver_id', 'accreditation_status', 'rating', 'total_trips',
            'license_image', 'id_image', 'selfie_image',
        ]

    def get_current_location(self, obj):
        loc = obj.current_location
        if loc:
            return {'latitude': loc[0], 'longitude': loc[1]}
        return None


class DriverRegistrationSerializer(serializers.ModelSerializer):
    """Serializer for driver registration (additional fields)."""

    license_number = serializers.CharField(max_length=30)
    license_image = serializers.ImageField(required=False)
    id_image = serializers.ImageField(required=False)
    selfie_image = serializers.ImageField(required=False)

    class Meta:
        model = Driver
        fields = [
            'license_number', 'license_image', 'id_image', 'selfie_image',
            'max_search_radius_km', 'accepts_pakyawan', 'preferred_modes',
            'payout_method', 'payout_account', 'payout_name',
        ]

    def validate_license_number(self, value):
        if Driver.objects.filter(license_number=value).exists():
            raise serializers.ValidationError('This license number is already registered')
        return value

    def create(self, validated_data):
        user = self.context['request'].user
        # Update user role to driver if not already
        if user.user_role != User.UserRole.DRIVER:
            user.user_role = User.UserRole.DRIVER
            user.save(update_fields=['user_role'])

        driver, created = Driver.objects.update_or_create(
            id=user,
            defaults=validated_data
        )
        return driver


class UserUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating user profile."""

    class Meta:
        model = User
        fields = [
            'full_name', 'email', 'date_of_birth', 'gender',
            'profile_image', 'home_address', 'gcash_number',
            'preferred_payment_method', 'notify_ride_updates',
            'notify_promotions', 'notify_safety', 'emergency_contacts',
        ]

    def update(self, instance, validated_data):
        # Handle passenger-specific fields
        passenger_fields = [
            'home_address', 'gcash_number', 'preferred_payment_method',
            'notify_ride_updates', 'notify_promotions', 'notify_safety',
            'emergency_contacts'
        ]
        passenger_data = {}
        for field in passenger_fields:
            if field in validated_data:
                passenger_data[field] = validated_data.pop(field)

        # Update user
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Update passenger profile if exists
        if passenger_data and instance.is_passenger and hasattr(instance, 'passenger_profile'):
            passenger = instance.passenger_profile
            for attr, value in passenger_data.items():
                setattr(passenger, attr, value)
            passenger.save()

        return instance


class PasswordChangeSerializer(serializers.Serializer):
    """Serializer for password change."""

    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError({'new_password_confirm': 'Passwords do not match'})

        user = self.context['request'].user
        if not user.check_password(attrs['old_password']):
            raise serializers.ValidationError({'old_password': 'Current password is incorrect'})

        return attrs

    def save(self):
        user = self.context['request'].user
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password'])
        return user


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Custom JWT token serializer with user info."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['user_id'] = str(user.id)
        token['user_role'] = user.user_role
        token['full_name'] = user.full_name
        token['phone'] = str(user.phone)
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data['user'] = UserSerializer(self.user).data
        return data


class CustomTokenRefreshSerializer(TokenRefreshSerializer):
    """Custom token refresh serializer."""
    pass