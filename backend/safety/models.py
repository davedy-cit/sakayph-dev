"""
Safety models for Sakay.ph - SOS Bantay emergency alerts.
"""
import uuid
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from core.models import TimeStampedUUIDModel, StatusModel


class TrustedContact(TimeStampedUUIDModel, StatusModel):
    """Trusted contact for SOS emergency alerts."""

    class ContactStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        INACTIVE = 'inactive', _('Inactive')

    user = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='trusted_contacts',
        verbose_name=_('user')
    )
    name = models.CharField(_('contact name'), max_length=100)
    phone = models.CharField(_('contact phone'), max_length=20)
    email = models.EmailField(_('contact email'), blank=True)
    status = models.CharField(
        _('status'),
        max_length=16,
        choices=ContactStatus.choices,
        default=ContactStatus.ACTIVE,
    )

    class Meta:
        db_table = 'trusted_contacts'
        verbose_name = _('trusted contact')
        verbose_name_plural = _('trusted contacts')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.phone})"


class SOSAlert(TimeStampedUUIDModel, StatusModel):
    """SOS emergency alert triggered during a ride."""

    class AlertStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        RESOLVED = 'resolved', _('Resolved')
        CANCELLED = 'cancelled', _('Cancelled')

    user = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='sos_alerts',
        verbose_name=_('user')
    )
    ride = models.ForeignKey(
        'rides.Ride',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='sos_alerts',
        verbose_name=_('ride')
    )
    latitude = models.DecimalField(
        _('latitude'),
        max_digits=9,
        decimal_places=6,
    )
    longitude = models.DecimalField(
        _('longitude'),
        max_digits=9,
        decimal_places=6,
    )
    status = models.CharField(
        _('status'),
        max_length=16,
        choices=AlertStatus.choices,
        default=AlertStatus.ACTIVE,
        db_index=True,
    )
    resolved_at = models.DateTimeField(_('resolved at'), null=True, blank=True)

    class Meta:
        db_table = 'sos_alerts'
        verbose_name = _('SOS alert')
        verbose_name_plural = _('SOS alerts')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', 'status']),
            models.Index(fields=['ride', 'status']),
        ]

    def __str__(self):
        return f"SOS Alert {self.id} - {self.status}"

    def resolve(self):
        """Mark the alert as resolved."""
        self.status = self.AlertStatus.RESOLVED
        self.resolved_at = timezone.now()
        self.save(update_fields=['status', 'resolved_at', 'updated_at'])
