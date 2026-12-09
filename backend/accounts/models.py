"""
User models for Sakay.ph - Custom User with Passenger/Driver subtypes.

Following the EER diagram:
- USER (supertype) with PASSENGER and DRIVER as subtypes
- Disjoint and total specialization (every user is exactly one)
- Discriminated by user_role field
"""
import uuid
from django.db import models
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from phonenumber_field.modelfields import PhoneNumberField
from core.models import TimeStampedUUIDModel, TimeStampedModel, SoftDeleteModel


class UserManager(BaseUserManager):
    """Custom manager for User model."""

    def create_user(self, phone: str, password: str = None, **extra_fields):
        """Create and return a regular user."""
        if not phone:
            raise ValueError('Phone number is required')

        phone = self.normalize_phone(phone)
        user = self.model(phone=phone, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, phone: str, password: str = None, **extra_fields):
        """Create and return a superuser."""
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        extra_fields.setdefault('user_role', 'admin')
        extra_fields.setdefault('account_status', 'active')

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self.create_user(phone, password, **extra_fields)

    @staticmethod
    def normalize_phone(phone: str) -> str:
        """Normalize phone number to E.164 format."""
        import phonenumbers
        # PhoneNumberField may pass a PhoneNumber object, convert to string first
        if hasattr(phone, '__class__') and phone.__class__.__name__ == 'PhoneNumber':
            phone = str(phone)
        try:
            parsed = phonenumbers.parse(phone, 'PH')
            return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
        except phonenumbers.NumberParseException:
            return phone


class User(TimeStampedUUIDModel, SoftDeleteModel, AbstractBaseUser, PermissionsMixin):
    """
    Custom User model - Supertype for Passenger and Driver.

    Uses UUID as primary key (user_id in EER diagram).
    Subtypes (Passenger, Driver) have user_id as PK and FK to User.
    """

    class UserRole(models.TextChoices):
        PASSENGER = 'passenger', _('Passenger')
        DRIVER = 'driver', _('Driver')
        LGU_OFFICER = 'lgu_officer', _('LGU Officer')
        ADMIN = 'admin', _('Admin')

    class AccountStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        INACTIVE = 'inactive', _('Inactive')
        SUSPENDED = 'suspended', _('Suspended')
        PENDING_VERIFICATION = 'pending_verification', _('Pending Verification')
        BANNED = 'banned', _('Banned')

    # Primary key is 'id' (UUID) from TimeStampedUUIDModel
    # This maps to user_id in the EER diagram

    full_name = models.CharField(_('full name'), max_length=120)
    phone = PhoneNumberField(_('phone number'), unique=True, region='PH')
    email = models.EmailField(_('email'), blank=True, null=True, unique=True)
    password_hash = models.CharField(_('password'), max_length=255)  # Handled by AbstractBaseUser

    registration_date = models.DateField(_('registration date'), default=timezone.now)
    user_role = models.CharField(
        _('user role'),
        max_length=12,
        choices=UserRole.choices,
        default=UserRole.PASSENGER,
        db_index=True
    )
    account_status = models.CharField(
        _('account status'),
        max_length=20,
        choices=AccountStatus.choices,
        default=AccountStatus.PENDING_VERIFICATION,
        db_index=True
    )
    last_login = models.DateTimeField(_('last login'), blank=True, null=True)

    is_staff = models.BooleanField(_('staff status'), default=False)
    is_superuser = models.BooleanField(_('superuser status'), default=False)
    is_active = models.BooleanField(_('active'), default=True)

    # OTP fields
    otp_code = models.CharField(_('OTP code'), max_length=6, blank=True, null=True)
    otp_created_at = models.DateTimeField(_('OTP created at'), blank=True, null=True)
    otp_attempts = models.PositiveSmallIntegerField(_('OTP attempts'), default=0)

    # Profile fields
    profile_image = models.ImageField(_('profile image'), upload_to='profiles/', blank=True, null=True)
    date_of_birth = models.DateField(_('date of birth'), blank=True, null=True)
    gender = models.CharField(_('gender'), max_length=20, blank=True, null=True, choices=[
        ('male', 'Male'),
        ('female', 'Female'),
        ('other', 'Other'),
        ('prefer_not_to_say', 'Prefer not to say'),
    ])

    # Device/notification tokens
    fcm_token = models.CharField(_('FCM token'), max_length=255, blank=True, null=True)
    device_id = models.CharField(_('device ID'), max_length=100, blank=True, null=True)

    # TODO: Feature #3 - Payment Integration
    # Add fields for payment preferences, saved payment methods
    # preferred_payment_method = models.CharField(...)
    # saved_cards = models.JSONField(default=list)

    # TODO: Feature #5 - Safety/SOS Bantay
    # Add trusted_contacts, sos_settings, emergency_alert_preferences
    # trusted_contacts = models.JSONField(default=list)
    # sos_enabled = models.BooleanField(default=True)

    USERNAME_FIELD = 'phone'
    REQUIRED_FIELDS = ['full_name']

    objects = UserManager()
    all_objects = UserManager()  # For accessing soft-deleted users

    class Meta:
        db_table = 'users'
        verbose_name = _('user')
        verbose_name_plural = _('users')
        indexes = [
            models.Index(fields=['user_role', 'account_status']),
            models.Index(fields=['phone', 'account_status']),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.phone})"

    @property
    def user_id(self):
        """Alias for id to match EER diagram."""
        return self.id

    @property
    def is_passenger(self) -> bool:
        return self.user_role == self.UserRole.PASSENGER

    @property
    def is_driver(self) -> bool:
        return self.user_role == self.UserRole.DRIVER

    @property
    def is_lgu_officer(self) -> bool:
        return self.user_role == self.UserRole.LGU_OFFICER

    @property
    def is_admin_user(self) -> bool:
        return self.user_role == self.UserRole.ADMIN or self.is_staff or self.is_superuser

    @property
    def is_verified(self) -> bool:
        return self.account_status == self.AccountStatus.ACTIVE

    def get_subtype_profile(self):
        """Get the subtype profile (Passenger or Driver)."""
        if self.is_passenger:
            return getattr(self, 'passenger_profile', None)
        elif self.is_driver:
            return getattr(self, 'driver_profile', None)
        return None

    def set_otp(self, code: str):
        """Set OTP code with timestamp."""
        self.otp_code = code
        self.otp_created_at = timezone.now()
        self.otp_attempts = 0
        self.save(update_fields=['otp_code', 'otp_created_at', 'otp_attempts'])

    def verify_otp(self, code: str, max_attempts: int = 3, ttl_minutes: int = 5) -> bool:
        """Verify OTP code with attempt limiting and TTL."""
        if not self.otp_code or not self.otp_created_at:
            return False

        # Check attempts
        if self.otp_attempts >= max_attempts:
            return False

        # Check TTL
        from django.conf import settings
        ttl = getattr(settings, 'OTP_TTL_MINUTES', ttl_minutes)
        if timezone.now() > self.otp_created_at + timezone.timedelta(minutes=ttl):
            return False

        # Increment attempts
        self.otp_attempts += 1
        self.save(update_fields=['otp_attempts'])

        # Verify code
        if self.otp_code == code:
            self.otp_code = None
            self.otp_created_at = None
            self.otp_attempts = 0
            self.save(update_fields=['otp_code', 'otp_created_at', 'otp_attempts'])
            return True

        return False

    def activate_account(self):
        """Activate account after verification."""
        self.account_status = self.AccountStatus.ACTIVE
        self.is_active = True
        self.save(update_fields=['account_status', 'is_active'])


class Passenger(TimeStampedModel, SoftDeleteModel):
    """
    Passenger subtype - One-to-One with User.

    PK (passenger_id) is also FK to User (user_id).
    This implements the disjoint total specialization from the EER diagram.
    """

    id = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name='passenger_profile',
        verbose_name=_('passenger')
    )

    home_address = models.TextField(_('home address'), blank=True)
    gcash_number = PhoneNumberField(_('GCash number'), blank=True, null=True, region='PH')
    verified_at = models.DateTimeField(_('verified at'), blank=True, null=True)
    rating_avg = models.DecimalField(_('average rating'), max_digits=2, decimal_places=1, default=5.0)

    # Preferences
    preferred_payment_method = models.CharField(
        _('preferred payment method'),
        max_length=12,
        choices=[
            ('gcash', 'GCash'),
            ('maya', 'Maya'),
            ('cash', 'Cash'),
        ],
        default='gcash'
    )
    notify_ride_updates = models.BooleanField(_('notify ride updates'), default=True)
    notify_promotions = models.BooleanField(_('notify promotions'), default=True)
    notify_safety = models.BooleanField(_('notify safety alerts'), default=True)

    # Emergency contacts (stored as JSON for flexibility)
    emergency_contacts = models.JSONField(_('emergency contacts'), default=list, blank=True)

    class Meta:
        db_table = 'passengers'
        verbose_name = _('passenger')
        verbose_name_plural = _('passengers')

    def __str__(self):
        return f"Passenger: {self.id.full_name}"

    @property
    def passenger_id(self):
        return self.id


class Driver(TimeStampedModel, SoftDeleteModel):
    """
    Driver subtype - One-to-One with User.

    PK (driver_id) is also FK to User (user_id).
    """

    class AccreditationStatus(models.TextChoices):
        PENDING = 'pending', _('Pending')
        VERIFIED = 'verified', _('Verified')
        EXPIRED = 'expired', _('Expired')
        SUSPENDED = 'suspended', _('Suspended')
        REJECTED = 'rejected', _('Rejected')

    id = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name='driver_profile',
        verbose_name=_('driver')
    )

    license_number = models.CharField(_('license number'), max_length=30, unique=True, blank=True, null=True)
    accreditation_status = models.CharField(
        _('accreditation status'),
        max_length=12,
        choices=AccreditationStatus.choices,
        default=AccreditationStatus.PENDING,
        db_index=True
    )
    is_online = models.BooleanField(_('is online'), default=False, db_index=True)
    rating = models.DecimalField(_('rating'), max_digits=2, decimal_places=1, default=5.0)
    total_trips = models.PositiveIntegerField(_('total trips'), default=0)

    # Current location (for matching)
    current_latitude = models.DecimalField(_('current latitude'), max_digits=9, decimal_places=6, blank=True, null=True)
    current_longitude = models.DecimalField(_('current longitude'), max_digits=9, decimal_places=6, blank=True, null=True)
    location_updated_at = models.DateTimeField(_('location updated at'), blank=True, null=True)

    # Availability
    max_search_radius_km = models.DecimalField(_('max search radius (km)'), max_digits=4, decimal_places=1, default=10.0)
    accepts_pakyawan = models.BooleanField(_('accepts pakyawan'), default=True)
    preferred_modes = models.JSONField(_('preferred modes'), default=list, blank=True)

    # Documents
    license_image = models.ImageField(_('license image'), upload_to='driver_docs/license/', blank=True, null=True)
    id_image = models.ImageField(_('ID image'), upload_to='driver_docs/id/', blank=True, null=True)
    selfie_image = models.ImageField(_('selfie image'), upload_to='driver_docs/selfie/', blank=True, null=True)

    # TODO: Feature #2 - Driver Onboarding & Accreditation (Sertipikadong Manong)
    # Add LGU accreditation fields:
    # lgu_code = models.CharField(max_length=20)  # e.g., 'MM-MNL-001'
    # accreditation_expiry = models.DateField()
    # accreditation_certificate = models.ImageField(...)
    # vehicle_inspection_cert = models.ImageField(...)
    # franchise_number = models.CharField(max_length=50)
    # franchise_expiry = models.DateField()
    # training_certificates = models.JSONField(default=list)  # Defensive driving, etc.

    # Bank/Payout details
    payout_method = models.CharField(
        _('payout method'),
        max_length=12,
        choices=[
            ('gcash', 'GCash'),
            ('maya', 'Maya'),
            ('bank', 'Bank Transfer'),
        ],
        default='gcash'
    )
    payout_account = models.CharField(_('payout account'), max_length=50, blank=True)
    payout_name = models.CharField(_('payout account name'), max_length=120, blank=True)

    class Meta:
        db_table = 'drivers'
        verbose_name = _('driver')
        verbose_name_plural = _('drivers')
        indexes = [
            models.Index(fields=['accreditation_status', 'is_online']),
            models.Index(fields=['current_latitude', 'current_longitude']),
        ]

    def __str__(self):
        return f"Driver: {self.id.full_name} ({self.license_number})"

    @property
    def driver_id(self):
        return self.id

    @property
    def is_accredited(self) -> bool:
        return self.accreditation_status == self.AccreditationStatus.VERIFIED

    @property
    def current_location(self) -> tuple:
        if self.current_latitude and self.current_longitude:
            return (float(self.current_latitude), float(self.current_longitude))
        return None

    def update_location(self, latitude: float, longitude: float):
        """Update driver's current location."""
        from django.utils import timezone
        self.current_latitude = latitude
        self.current_longitude = longitude
        self.location_updated_at = timezone.now()
        self.save(update_fields=['current_latitude', 'current_longitude', 'location_updated_at'])

    def go_online(self):
        """Set driver as online."""
        if not self.is_accredited:
            raise ValueError('Driver must be accredited to go online')
        self.is_online = True
        self.save(update_fields=['is_online'])

    def go_offline(self):
        """Set driver as offline."""
        self.is_online = False
        self.save(update_fields=['is_online'])