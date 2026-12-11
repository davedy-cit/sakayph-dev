"""
Analytics models for Sakay.ph - Surge pricing, ratings, reports.

TODO: Feature #5 - Safety/SOS Bantay
- Add SafetyIncident model for SOS alerts
- Add EmergencyContact model for trusted contacts
- Add TripShare model for real-time trip sharing
- Add SafetyCheck model for periodic check-ins

TODO: Feature #7 - Bagyo Mode (Weather Surge) - Extend SurgePeriod
- Add WeatherAlert model (integrate with PAGASA API)
- Add AutoSurgeTrigger model for automated surge activation
- Add SurgeNotification model for driver/passenger alerts

TODO: Feature #6 - Analytics & Reporting
- Add RideAnalytics model for operational metrics
- Add DriverPerformance model for detailed driver metrics
- Add PassengerRetention model for cohort analysis
- Add RevenueReport model for financial reporting
- Add HeatmapData model for demand visualization

TODO: Feature #8 - Admin Dashboard
- Add SystemMetrics model for platform health
- Add FraudDetection model for suspicious activity
- Add AuditLog model for compliance
"""
import uuid
from decimal import Decimal
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from core.models import TimeStampedUUIDModel, SoftDeleteModel


class SurgePeriod(TimeStampedUUIDModel, SoftDeleteModel):
    """Surge pricing period (Bagyo Mode)."""

    class SurgeType(models.TextChoices):
        WEATHER = 'weather', _('Weather (Bagyo Mode)')
        DEMAND = 'demand', _('High Demand')
        EVENT = 'event', _('Special Event')
        HOLIDAY = 'holiday', _('Holiday')

    name = models.CharField(_('name'), max_length=100)
    surge_type = models.CharField(
        _('surge type'),
        max_length=10,
        choices=SurgeType.choices,
        default=SurgeType.DEMAND
    )
    multiplier = models.DecimalField(
        _('multiplier'),
        max_digits=3,
        decimal_places=1,
        default=Decimal('1.0')
    )
    area_geojson = models.JSONField(_('area (GeoJSON)'), default=dict, blank=True)
    start_time = models.DateTimeField(_('start time'), db_index=True)
    end_time = models.DateTimeField(_('end time'), db_index=True)
    is_active = models.BooleanField(_('is active'), default=True)
    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_surge_periods',
        verbose_name=_('created by')
    )

    class Meta:
        db_table = 'surge_periods'
        verbose_name = _('surge period')
        verbose_name_plural = _('surge periods')
        ordering = ['-start_time']
        indexes = [
            models.Index(fields=['is_active', 'start_time', 'end_time']),
            models.Index(fields=['surge_type']),
        ]

    def __str__(self):
        return f"{self.name} ({self.multiplier}x)"

    def is_currently_active(self) -> bool:
        """Check if surge period is currently active."""
        now = timezone.now()
        return self.is_active and self.start_time <= now <= self.end_time


class Rating(TimeStampedUUIDModel):
    """Rating for rides, drivers, passengers."""

    class RatingType(models.TextChoices):
        DRIVER = 'driver', _('Driver Rating')
        PASSENGER = 'passenger', _('Passenger Rating')
        RIDE = 'ride', _('Ride Experience')

    ride = models.ForeignKey(
        'rides.Ride',
        on_delete=models.CASCADE,
        related_name='ratings',
        verbose_name=_('ride')
    )
    rater = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='given_ratings',
        verbose_name=_('rater')
    )
    ratee = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='received_ratings',
        verbose_name=_('ratee')
    )
    rating_type = models.CharField(
        _('rating type'),
        max_length=10,
        choices=RatingType.choices
    )
    score = models.PositiveSmallIntegerField(_('score'))  # 1-5
    comment = models.TextField(_('comment'), blank=True)
    tags = models.JSONField(_('tags'), default=list, blank=True)  # e.g., ['safe_driving', 'clean_vehicle']

    class Meta:
        db_table = 'ratings'
        verbose_name = _('rating')
        verbose_name_plural = _('ratings')
        unique_together = ['ride', 'rater', 'rating_type']
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['ratee', 'rating_type']),
            models.Index(fields=['ride']),
        ]

    def __str__(self):
        return f"{self.rating_type}: {self.score}/5 for {self.ratee}"


class DriverEarnings(TimeStampedUUIDModel):
    """Daily driver earnings summary."""

    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='earnings',
        verbose_name=_('driver')
    )
    date = models.DateField(_('date'), db_index=True)
    gross_earnings = models.DecimalField(_('gross earnings'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    platform_fee = models.DecimalField(_('platform fee'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    net_earnings = models.DecimalField(_('net earnings'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_trips = models.PositiveIntegerField(_('total trips'), default=0)
    total_distance_km = models.DecimalField(_('total distance (km)'), max_digits=8, decimal_places=2, default=Decimal('0.00'))
    online_hours = models.DecimalField(_('online hours'), max_digits=5, decimal_places=2, default=Decimal('0.00'))
    surge_earnings = models.DecimalField(_('surge earnings'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    tips = models.DecimalField(_('tips'), max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'driver_earnings'
        verbose_name = _('driver earnings')
        verbose_name_plural = _('driver earnings')
        unique_together = ['driver', 'date']
        ordering = ['-date']
        indexes = [
            models.Index(fields=['driver', 'date']),
        ]

    def __str__(self):
        return f"Earnings {self.driver} - {self.date}: {self.net_earnings}"


class PassengerSpending(TimeStampedUUIDModel):
    """Daily passenger spending summary."""

    passenger = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='spending',
        verbose_name=_('passenger')
    )
    date = models.DateField(_('date'), db_index=True)
    total_spent = models.DecimalField(_('total spent'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_trips = models.PositiveIntegerField(_('total trips'), default=0)
    total_distance_km = models.DecimalField(_('total distance (km)'), max_digits=8, decimal_places=2, default=Decimal('0.00'))
    wallet_topups = models.DecimalField(_('wallet top-ups'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    cash_payments = models.DecimalField(_('cash payments'), max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'passenger_spending'
        verbose_name = _('passenger spending')
        verbose_name_plural = _('passenger spending')
        unique_together = ['passenger', 'date']
        ordering = ['-date']
        indexes = [
            models.Index(fields=['passenger', 'date']),
        ]

    def __str__(self):
        return f"Spending {self.passenger} - {self.date}: {self.total_spent}"


# ==================== Feature #8 Sub-item: LGU/PAGASA Advisory Integration ====================

class WeatherAlert(TimeStampedUUIDModel, SoftDeleteModel):
    """
    Weather alert from PAGASA (Philippine Atmospheric, Geophysical and Astronomical Services Administration).

    Stores official weather advisories (typhoon, heavy rain, flood, etc.) that can trigger
    automatic surge pricing via AutoSurgeTrigger rules.
    """

    class AlertType(models.TextChoices):
        TYPHOON = 'typhoon', _('Typhoon')
        HEAVY_RAIN = 'heavy_rain', _('Heavy Rain')
        FLOOD = 'flood', _('Flood')
        STORM_SURGE = 'storm_surge', _('Storm Surge')
        THUNDERSTORM = 'thunderstorm', _('Thunderstorm')
        GENERAL = 'general', _('General Weather Advisory')

    class Severity(models.TextChoices):
        INFO = 'info', _('Info')
        WATCH = 'watch', _('Watch')
        WARNING = 'warning', _('Warning')
        CRITICAL = 'critical', _('Critical')

    alert_id = models.CharField(_('alert ID'), max_length=100, unique=True, db_index=True)
    alert_type = models.CharField(_('alert type'), max_length=20, choices=AlertType.choices)
    severity = models.CharField(_('severity'), max_length=10, choices=Severity.choices, default=Severity.INFO)
    title = models.CharField(_('title'), max_length=200)
    description = models.TextField(_('description'), blank=True)
    area_geojson = models.JSONField(_('affected area (GeoJSON)'), default=dict, blank=True)
    issued_at = models.DateTimeField(_('issued at'), db_index=True)
    expires_at = models.DateTimeField(_('expires at'), null=True, blank=True, db_index=True)
    is_active = models.BooleanField(_('is active'), default=True, db_index=True)
    source = models.CharField(_('source'), max_length=50, default='PAGASA')
    raw_data = models.JSONField(_('raw PAGASA API response'), default=dict, blank=True)

    class Meta:
        db_table = 'weather_alerts'
        verbose_name = _('weather alert')
        verbose_name_plural = _('weather alerts')
        ordering = ['-issued_at']
        indexes = [
            models.Index(fields=['is_active', 'issued_at', 'expires_at']),
            models.Index(fields=['alert_type', 'severity']),
        ]

    def __str__(self):
        return f"{self.alert_type} - {self.severity} - {self.title}"

    def is_currently_active(self) -> bool:
        """Check if weather alert is currently active."""
        from django.utils import timezone
        now = timezone.now()
        if not self.is_active:
            return False
        if self.expires_at and now > self.expires_at:
            return False
        return True


class AutoSurgeTrigger(TimeStampedUUIDModel, SoftDeleteModel):
    """
    Auto-surge trigger rules that automatically create SurgePeriod records
    when matching PAGASA weather alerts are active.
    """

    class TriggerStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        INACTIVE = 'inactive', _('Inactive')

    name = models.CharField(_('trigger name'), max_length=100)
    alert_type = models.CharField(
        _('matching alert type'),
        max_length=20,
        choices=WeatherAlert.AlertType.choices,
        help_text=_('PAGASA alert type that triggers this surge rule')
    )
    min_severity = models.CharField(
        _('minimum severity'),
        max_length=10,
        choices=WeatherAlert.Severity.choices,
        default=WeatherAlert.Severity.WARNING,
        help_text=_('Minimum alert severity to trigger surge')
    )
    surge_multiplier = models.DecimalField(
        _('surge multiplier'),
        max_digits=3,
        decimal_places=1,
        default=Decimal('1.5'),
        help_text=_('Multiplier applied when trigger fires')
    )
    duration_hours = models.PositiveIntegerField(
        _('duration (hours)'),
        default=6,
        help_text=_('How long the auto-created surge period lasts')
    )
    area_geojson = models.JSONField(_('affected area (GeoJSON)'), default=dict, blank=True)
    is_active = models.BooleanField(_('is active'), default=True, db_index=True)
    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='auto_surge_triggers',
        verbose_name=_('created by')
    )

    class Meta:
        db_table = 'auto_surge_triggers'
        verbose_name = _('auto surge trigger')
        verbose_name_plural = _('auto surge triggers')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['is_active', 'alert_type']),
        ]

    def __str__(self):
        return f"{self.name} ({self.alert_type} >= {self.min_severity}) -> {self.surge_multiplier}x"

    SEVERITY_ORDER = {
        'info': 0,
        'watch': 1,
        'warning': 2,
        'critical': 3,
    }

    def matches_alert(self, alert: WeatherAlert) -> bool:
        """Check if this trigger matches a given weather alert."""
        if not self.is_active or not alert.is_currently_active():
            return False
        if self.alert_type != alert.alert_type:
            return False
        alert_severity_order = self.SEVERITY_ORDER.get(alert.severity, 0)
        min_severity_order = self.SEVERITY_ORDER.get(self.min_severity, 0)
        return alert_severity_order >= min_severity_order


class SurgeNotification(TimeStampedUUIDModel):
    """
    Notification sent to drivers/passengers about surge periods,
    especially weather-triggered (Bagyo Mode) surges.
    """

    class NotificationType(models.TextChoices):
        WEATHER_SURGE = 'weather_surge', _('Weather Surge Activated')
        SURGE_ENDED = 'surge_ended', _('Surge Ended')
        SURGE_UPDATED = 'surge_updated', _('Surge Updated')

    class RecipientType(models.TextChoices):
        DRIVER = 'driver', _('Drivers')
        PASSENGER = 'passenger', _('Passengers')
        ALL = 'all', _('All Users')

    surge_period = models.ForeignKey(
        SurgePeriod,
        on_delete=models.CASCADE,
        related_name='notifications',
        verbose_name=_('surge period')
    )
    notification_type = models.CharField(
        _('notification type'),
        max_length=20,
        choices=NotificationType.choices
    )
    recipient_type = models.CharField(
        _('recipient type'),
        max_length=10,
        choices=RecipientType.choices,
        default=RecipientType.ALL
    )
    title = models.CharField(_('title'), max_length=200)
    message = models.TextField(_('message'))
    sent_at = models.DateTimeField(_('sent at'), auto_now_add=True, db_index=True)
    read_count = models.PositiveIntegerField(_('read count'), default=0)

    class Meta:
        db_table = 'surge_notifications'
        verbose_name = _('surge notification')
        verbose_name_plural = _('surge notifications')
        ordering = ['-sent_at']
        indexes = [
            models.Index(fields=['surge_period', 'sent_at']),
            models.Index(fields=['notification_type']),
        ]

    def __str__(self):
        return f"{self.notification_type} - {self.surge_period.name} ({self.sent_at})"