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