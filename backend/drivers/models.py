"""
Driver models for Sakay.ph - Vehicle and Driver onboarding.

TODO: Feature #2 - Driver Onboarding & Accreditation (Sertipikadong Manong)
- Add DriverAccreditation model with LGU workflow
- Add AccreditationDocument model for document management
- Add VehicleInspection model for annual inspection
- Add Franchise model for franchise tracking
- Add DriverTraining model for certifications

TODO: Feature #3 - Payment Integration
- Add PayoutSchedule model for driver earnings
- Add PayoutMethod model for GCash/Maya/Bank
- Add EarningsSummary model for daily/weekly/monthly reports

TODO: Feature #6 - Driver Performance & Analytics
- Add DriverRating model (separate from ride rating)
- Add DriverLeaderboard model
- Add IncentiveProgram model
"""
import uuid
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from core.models import TimeStampedUUIDModel, SoftDeleteModel


class Vehicle(TimeStampedUUIDModel, SoftDeleteModel):
    """Vehicle model for driver onboarding."""

    class VehicleType(models.TextChoices):
        TRICYCLE = 'tricycle', _('Tricycle')
        JEEPNEY = 'jeepney', _('Jeepney')
        UV_EXPRESS = 'uv_express', _('UV Express')
        HABAL_HABAL = 'habal_habal', _('Habal-habal')
        ETRIKE = 'etrike', _('E-Trike')
        CAR = 'car', _('Car')

    class VehicleStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        INACTIVE = 'inactive', _('Inactive')
        MAINTENANCE = 'maintenance', _('Maintenance')
        RETIRED = 'retired', _('Retired')

    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='vehicles',
        verbose_name=_('driver')
    )
    plate_number = models.CharField(_('plate number'), max_length=15, unique=True)
    vehicle_type = models.CharField(
        _('vehicle type'),
        max_length=12,
        choices=VehicleType.choices
    )
    brand = models.CharField(_('brand'), max_length=50)
    model = models.CharField(_('model'), max_length=50)
    color = models.CharField(_('color'), max_length=30)
    year = models.PositiveSmallIntegerField(_('year'))
    seat_capacity = models.PositiveSmallIntegerField(_('seat capacity'))
    status = models.CharField(
        _('status'),
        max_length=12,
        choices=VehicleStatus.choices,
        default=VehicleStatus.ACTIVE
    )
    is_primary = models.BooleanField(_('is primary'), default=False)
    or_number = models.CharField(_('OR number'), max_length=30, blank=True)
    cr_number = models.CharField(_('CR number'), max_length=30, blank=True)
    or_expiry = models.DateField(_('OR expiry'), null=True, blank=True)
    cr_expiry = models.DateField(_('CR expiry'), null=True, blank=True)
    insurance_expiry = models.DateField(_('insurance expiry'), null=True, blank=True)

    # Document images
    or_image = models.ImageField(_('OR image'), upload_to='vehicle_docs/or/', blank=True, null=True)
    cr_image = models.ImageField(_('CR image'), upload_to='vehicle_docs/cr/', blank=True, null=True)
    insurance_image = models.ImageField(_('insurance image'), upload_to='vehicle_docs/insurance/', blank=True, null=True)

    class Meta:
        db_table = 'vehicles'
        verbose_name = _('vehicle')
        verbose_name_plural = _('vehicles')
        indexes = [
            models.Index(fields=['driver', 'status']),
            models.Index(fields=['plate_number']),
        ]

    def __str__(self):
        return f"{self.plate_number} - {self.brand} {self.model}"

    def save(self, *args, **kwargs):
        # Ensure only one primary vehicle per driver
        if self.is_primary:
            Vehicle.objects.filter(driver=self.driver, is_primary=True).update(is_primary=False)
        else:
            # If this is the first vehicle for the driver, make it primary
            if not Vehicle.objects.filter(driver=self.driver).exclude(pk=self.pk).exists():
                self.is_primary = True
        super().save(*args, **kwargs)

    @property
    def is_documents_valid(self) -> bool:
        """Check if all required documents are valid (not expired)."""
        today = timezone.now().date()
        if self.or_expiry and self.or_expiry < today:
            return False
        if self.cr_expiry and self.cr_expiry < today:
            return False
        if self.insurance_expiry and self.insurance_expiry < today:
            return False
        return True


class LGUUnit(TimeStampedUUIDModel):
    """LGU/Barangay unit for accreditation jurisdiction."""

    class LGUType(models.TextChoices):
        CITY = 'city', _('City')
        MUNICIPALITY = 'municipality', _('Municipality')
        BARANGAY = 'barangay', _('Barangay')

    code = models.CharField(_('LGU code'), max_length=20, unique=True)  # e.g., 'MM-MNL-001'
    name = models.CharField(_('name'), max_length=100)
    lgu_type = models.CharField(
        _('type'),
        max_length=12,
        choices=LGUType.choices
    )
    province = models.CharField(_('province'), max_length=60, blank=True)
    region = models.CharField(_('region'), max_length=60, blank=True)
    contact_email = models.EmailField(_('contact email'), blank=True)
    contact_phone = models.CharField(_('contact phone'), max_length=20, blank=True)
    address = models.TextField(_('address'), blank=True)
    is_active = models.BooleanField(_('is active'), default=True)

    class Meta:
        db_table = 'lgu_units'
        verbose_name = _('LGU unit')
        verbose_name_plural = _('LGU units')
        ordering = ['name']

    def __str__(self):
        return f"{self.code} - {self.name}"


class LGUOfficerProfile(TimeStampedUUIDModel, SoftDeleteModel):
    """LGU Officer profile linked to an LGU unit for accreditation review jurisdiction."""

    user = models.OneToOneField(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='lgu_officer_profile',
        verbose_name=_('user')
    )
    lgu_unit = models.ForeignKey(
        LGUUnit,
        on_delete=models.PROTECT,
        related_name='officers',
        verbose_name=_('LGU unit')
    )
    position = models.CharField(_('position'), max_length=100, blank=True)
    is_active = models.BooleanField(_('is active'), default=True)

    class Meta:
        db_table = 'lgu_officer_profiles'
        verbose_name = _('LGU officer profile')
        verbose_name_plural = _('LGU officer profiles')

    def __str__(self):
        return f"{self.user.full_name} - {self.lgu_unit.code}"


class DriverAccreditation(TimeStampedUUIDModel, SoftDeleteModel):
    """LGU Accreditation for drivers (Sertipikadong Manong)."""

    class AccreditationStatus(models.TextChoices):
        PENDING = 'pending', _('Pending')
        DOCUMENT_REVIEW = 'document_review', _('Document Review')
        VERIFIED = 'verified', _('Verified')
        EXPIRED = 'expired', _('Expired')
        SUSPENDED = 'suspended', _('Suspended')
        REJECTED = 'rejected', _('Rejected')

    driver = models.OneToOneField(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='accreditation',
        verbose_name=_('driver')
    )
    lgu_unit = models.ForeignKey(
        LGUUnit,
        on_delete=models.PROTECT,
        related_name='accreditations',
        verbose_name=_('LGU unit'),
        null=True,
        blank=True
    )
    badge_number = models.CharField(_('badge number'), max_length=30, null=True, blank=True, db_index=True)
    accreditation_status = models.CharField(
        _('accreditation status'),
        max_length=16,
        choices=AccreditationStatus.choices,
        default=AccreditationStatus.PENDING,
        db_index=True
    )
    issued_at = models.DateTimeField(_('issued at'), null=True, blank=True)
    expires_at = models.DateTimeField(_('expires at'), null=True, blank=True)
    verified_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_accreditations',
        verbose_name=_('verified by')
    )
    verified_at = models.DateTimeField(_('verified at'), null=True, blank=True)
    rejection_reason = models.TextField(_('rejection reason'), blank=True)

    # Certificate and QR code
    certificate_image = models.ImageField(_('certificate image'), upload_to='accreditation/certificates/', blank=True, null=True)
    qr_code_image = models.ImageField(_('QR code image'), upload_to='accreditation/qr_codes/', blank=True, null=True)

    # LGU officer notes
    lgu_officer_notes = models.TextField(_('LGU officer notes'), blank=True)

    class Meta:
        db_table = 'driver_accreditations'
        verbose_name = _('driver accreditation')
        verbose_name_plural = _('driver accreditations')
        indexes = [
            models.Index(fields=['accreditation_status', 'expires_at']),
            models.Index(fields=['lgu_unit', 'accreditation_status']),
        ]

    def __str__(self):
        return f"Accreditation {self.badge_number} - {self.driver.full_name}"

    @property
    def is_verified(self) -> bool:
        return self.accreditation_status == self.AccreditationStatus.VERIFIED

    @property
    def is_expired(self) -> bool:
        if self.expires_at:
            return timezone.now() > self.expires_at
        return False

    @property
    def days_until_expiry(self) -> int:
        if self.expires_at:
            delta = self.expires_at - timezone.now()
            return max(0, delta.days)
        return 0

    def generate_badge_number(self):
        """Generate unique badge number: LGU_CODE-YEAR-SEQUENCE

        Ensures global uniqueness across all accreditations.
        """
        from django.db.models import Max
        year = timezone.now().year
        prefix = f"{self.lgu_unit.code}-{year}-"

        # Find the highest sequence for this LGU + year prefix
        last_badge = DriverAccreditation.objects.filter(
            badge_number__startswith=prefix
        ).aggregate(max_seq=Max('badge_number'))['max_seq']

        if last_badge:
            try:
                last_seq = int(last_badge.split('-')[-1])
                new_seq = last_seq + 1
            except (ValueError, IndexError):
                new_seq = 1
        else:
            new_seq = 1

        # Ensure global uniqueness - keep incrementing if collision
        new_badge = f"{prefix}{new_seq:05d}"
        while DriverAccreditation.objects.filter(badge_number=new_badge).exists():
            new_seq += 1
            new_badge = f"{prefix}{new_seq:05d}"

        return new_badge

    def save(self, *args, **kwargs):
        if not self.badge_number and self.accreditation_status == self.AccreditationStatus.VERIFIED:
            self.badge_number = self.generate_badge_number()
        super().save(*args, **kwargs)


class DriverDocument(TimeStampedUUIDModel, SoftDeleteModel):
    """Driver document management."""

    class DocumentType(models.TextChoices):
        LICENSE = 'license', _('Driver License')
        ACCREDITATION = 'accreditation', _('Accreditation Certificate')
        VEHICLE_INSPECTION = 'vehicle_inspection', _('Vehicle Inspection')
        FRANCHISE = 'franchise', _('Franchise/Permit')
        TRAINING = 'training', _('Training Certificate')
        MEDICAL = 'medical', _('Medical Certificate')
        POLICE_CLEARANCE = 'police_clearance', _('Police Clearance')
        OTHER = 'other', _('Other')

    class DocumentStatus(models.TextChoices):
        PENDING = 'pending', _('Pending Review')
        APPROVED = 'approved', _('Approved')
        REJECTED = 'rejected', _('Rejected')
        EXPIRED = 'expired', _('Expired')

    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='documents',
        verbose_name=_('driver')
    )
    document_type = models.CharField(
        _('document type'),
        max_length=20,
        choices=DocumentType.choices,
        db_index=True
    )
    file = models.FileField(_('file'), upload_to='driver_docs/%Y/%m/')
    file_name = models.CharField(_('file name'), max_length=255)
    file_size = models.PositiveIntegerField(_('file size (bytes)'))
    mime_type = models.CharField(_('MIME type'), max_length=100)
    status = models.CharField(
        _('status'),
        max_length=12,
        choices=DocumentStatus.choices,
        default=DocumentStatus.PENDING,
        db_index=True
    )
    expiry_date = models.DateField(_('expiry date'), null=True, blank=True)
    reviewed_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_documents',
        verbose_name=_('reviewed by')
    )
    reviewed_at = models.DateTimeField(_('reviewed at'), null=True, blank=True)
    notes = models.TextField(_('notes'), blank=True)
    resubmission_count = models.PositiveIntegerField(
        _('resubmission count'),
        default=0,
        help_text=_('Number of times this document has been resubmitted after rejection')
    )

    class Meta:
        db_table = 'driver_documents'
        verbose_name = _('driver document')
        verbose_name_plural = _('driver documents')
        indexes = [
            models.Index(fields=['driver', 'document_type']),
            models.Index(fields=['status']),
        ]

    def __str__(self):
        return f"{self.get_document_type_display()} - {self.driver.full_name}"

    def save(self, *args, **kwargs):
        if not self.file_name and self.file:
            self.file_name = self.file.name
        if not self.file_size and self.file:
            self.file_size = self.file.size
        super().save(*args, **kwargs)


class VehicleInspection(TimeStampedUUIDModel, SoftDeleteModel):
    """Annual vehicle inspection record."""

    class InspectionResult(models.TextChoices):
        PASSED = 'passed', _('Passed')
        FAILED = 'failed', _('Failed')
        CONDITIONAL = 'conditional', _('Conditional Pass')

    vehicle = models.ForeignKey(
        Vehicle,
        on_delete=models.CASCADE,
        related_name='inspections',
        verbose_name=_('vehicle')
    )
    inspection_date = models.DateField(_('inspection date'), db_index=True)
    next_inspection_due = models.DateField(_('next inspection due'), db_index=True)
    inspection_center = models.CharField(_('inspection center'), max_length=120)
    inspector_name = models.CharField(_('inspector name'), max_length=120)
    result = models.CharField(
        _('result'),
        max_length=12,
        choices=InspectionResult.choices,
        default=InspectionResult.PASSED
    )
    certificate_image = models.ImageField(_('certificate image'), upload_to='vehicle_docs/inspections/', blank=True, null=True)
    notes = models.TextField(_('notes'), blank=True)

    class Meta:
        db_table = 'vehicle_inspections'
        verbose_name = _('vehicle inspection')
        verbose_name_plural = _('vehicle inspections')
        ordering = ['-inspection_date']
        indexes = [
            models.Index(fields=['vehicle', 'inspection_date']),
            models.Index(fields=['next_inspection_due']),
        ]

    def __str__(self):
        return f"Inspection {self.vehicle.plate_number} - {self.inspection_date}"

    def save(self, *args, **kwargs):
        # Auto-calculate next inspection due (1 year from inspection date)
        if self.inspection_date and not self.next_inspection_due:
            from dateutil.relativedelta import relativedelta
            self.next_inspection_due = self.inspection_date + relativedelta(years=1)
        super().save(*args, **kwargs)

    @property
    def is_due_soon(self) -> bool:
        """Check if inspection is due within 30 days."""
        if self.next_inspection_due:
            delta = self.next_inspection_due - timezone.now().date()
            return 0 <= delta.days <= 30
        return False

    @property
    def is_overdue(self) -> bool:
        """Check if inspection is overdue."""
        if self.next_inspection_due:
            return timezone.now().date() > self.next_inspection_due
        return False


class Franchise(TimeStampedUUIDModel, SoftDeleteModel):
    """Franchise/permit for public utility vehicle."""

    class FranchiseStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        EXPIRED = 'expired', _('Expired')
        SUSPENDED = 'suspended', _('Suspended')
        REVOKED = 'revoked', _('Revoked')

    vehicle = models.ForeignKey(
        Vehicle,
        on_delete=models.CASCADE,
        related_name='franchises',
        verbose_name=_('vehicle')
    )
    lgu_unit = models.ForeignKey(
        LGUUnit,
        on_delete=models.PROTECT,
        related_name='franchises',
        verbose_name=_('LGU unit')
    )
    franchise_number = models.CharField(_('franchise number'), max_length=50, unique=True)
    issued_at = models.DateField(_('issued at'), db_index=True)
    expires_at = models.DateField(_('expires at'), db_index=True)
    status = models.CharField(
        _('status'),
        max_length=12,
        choices=FranchiseStatus.choices,
        default=FranchiseStatus.ACTIVE,
        db_index=True
    )
    route_covered = models.TextField(_('route covered'), blank=True)
    franchise_image = models.ImageField(_('franchise image'), upload_to='vehicle_docs/franchises/', blank=True, null=True)
    notes = models.TextField(_('notes'), blank=True)

    class Meta:
        db_table = 'franchises'
        verbose_name = _('franchise')
        verbose_name_plural = _('franchises')
        indexes = [
            models.Index(fields=['vehicle', 'status']),
            models.Index(fields=['lgu_unit', 'status']),
            models.Index(fields=['expires_at']),
        ]

    def __str__(self):
        return f"Franchise {self.franchise_number} - {self.vehicle.plate_number}"

    @property
    def is_active(self) -> bool:
        return (
            self.status == self.FranchiseStatus.ACTIVE
            and self.expires_at >= timezone.now().date()
        )

    @property
    def is_expired(self) -> bool:
        return self.expires_at < timezone.now().date()

    @property
    def days_until_expiry(self) -> int:
        delta = self.expires_at - timezone.now().date()
        return max(0, delta.days)


class DriverTraining(TimeStampedUUIDModel, SoftDeleteModel):
    """Driver training certificates."""

    class TrainingType(models.TextChoices):
        DEFENSIVE_DRIVING = 'defensive_driving', _('Defensive Driving')
        FIRST_AID = 'first_aid', _('First Aid')
        CUSTOMER_SERVICE = 'customer_service', _('Customer Service')
        EV_DRIVING = 'ev_driving', _('EV Driving')
        MOTORCYCLE_SAFETY = 'motorcycle_safety', _('Motorcycle Safety')
        PASSENGER_SAFETY = 'passenger_safety', _('Passenger Safety')
        TRAFFIC_RULES = 'traffic_rules', _('Traffic Rules & Regulations')
        OTHER = 'other', _('Other')

    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='trainings',
        verbose_name=_('driver')
    )
    training_type = models.CharField(
        _('training type'),
        max_length=20,
        choices=TrainingType.choices,
        db_index=True
    )
    provider = models.CharField(_('provider'), max_length=120)
    certificate_number = models.CharField(_('certificate number'), max_length=50, unique=True)
    issued_at = models.DateField(_('issued at'))
    expires_at = models.DateField(_('expires at'), null=True, blank=True)
    certificate_image = models.ImageField(_('certificate image'), upload_to='driver_docs/trainings/', blank=True, null=True)
    is_verified = models.BooleanField(_('is verified'), default=False)
    verified_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_trainings',
        verbose_name=_('verified by')
    )
    verified_at = models.DateTimeField(_('verified at'), null=True, blank=True)
    notes = models.TextField(_('notes'), blank=True)

    class Meta:
        db_table = 'driver_trainings'
        verbose_name = _('driver training')
        verbose_name_plural = _('driver trainings')
        indexes = [
            models.Index(fields=['driver', 'training_type']),
            models.Index(fields=['is_verified']),
        ]

    def __str__(self):
        return f"{self.get_training_type_display()} - {self.driver.full_name}"

    @property
    def is_valid(self) -> bool:
        if self.expires_at:
            return timezone.now().date() <= self.expires_at
        return True