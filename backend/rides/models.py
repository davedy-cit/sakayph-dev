"""
Ride models for Sakay.ph - Core ride booking and tracking.

Following the EER diagram:
- RIDE (with multi-leg support via RIDE_LEG weak entity)
- LOCATION
- RIDE_MODE (lookup)
- PAKYAWAN_GROUP, FARE_SHARE (share-ride)

TODO: Feature #4 - Isang Biyahe (Multi-leg Trips)
- Add leg_chain_order for sequential leg processing
- Add leg_transfer_points for connecting rides
- Add passenger_transfer_confirmation workflow

TODO: Feature #5 - Safety/SOS Bantay
- Add SOSAlert model linked to Ride
- Add TripSharing model for real-time tracking by contacts
- Add SafetyCheck model for periodic check-ins

TODO: Feature #7 - Bagyo Mode (Weather Surge)
- Add weather_condition field to Ride/RideLeg
- Add automatic surge trigger based on weather API
"""
import uuid
from decimal import Decimal
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from core.models import TimeStampedUUIDModel, SoftDeleteModel, StatusModel


class RideMode(models.Model):
    """Ride mode lookup table (tricycle, jeepney, UV Express, etc.)."""

    class ModeCode(models.TextChoices):
        TRICYCLE = 'tricycle', _('Tricycle')
        JEEPNEY = 'jeepney', _('Jeepney')
        UV_EXPRESS = 'uv_express', _('UV Express')
        HABAL_HABAL = 'habal_habal', _('Habal-habal')
        ETRIKE = 'etrike', _('E-Trike')
        CAR = 'car', _('Car')

    mode_code = models.CharField(
        _('mode code'),
        max_length=12,
        primary_key=True,
        choices=ModeCode.choices
    )
    mode_name = models.CharField(_('mode name'), max_length=30)
    base_fare = models.DecimalField(_('base fare'), max_digits=8, decimal_places=2)
    per_km_rate = models.DecimalField(_('per km rate'), max_digits=8, decimal_places=2)
    seat_capacity = models.PositiveSmallIntegerField(_('seat capacity'))
    is_shared = models.BooleanField(_('is shared'), default=False)
    category = models.CharField(
        _('category'),
        max_length=10,
        choices=[('public', 'Public'), ('private', 'Private')],
        default='private',
        help_text=_('Public = PUV/franchise required; Private = ride-hailing, no franchise required'),
    )
    booking_fee = models.DecimalField(_('booking fee'), max_digits=8, decimal_places=2, default=0)
    is_active = models.BooleanField(_('is active'), default=True)
    display_order = models.PositiveSmallIntegerField(_('display order'), default=0)

    class Meta:
        db_table = 'ride_modes'
        verbose_name = _('ride mode')
        verbose_name_plural = _('ride modes')
        ordering = ['display_order', 'mode_name']

    def __str__(self):
        return self.mode_name


class Location(TimeStampedUUIDModel, SoftDeleteModel):
    """Location with address components and coordinates."""

    street = models.CharField(_('street'), max_length=255)
    barangay = models.CharField(_('barangay'), max_length=60)
    city = models.CharField(_('city'), max_length=60)
    province = models.CharField(_('province'), max_length=60)
    landmark = models.CharField(_('landmark'), max_length=120, blank=True)
    latitude = models.DecimalField(_('latitude'), max_digits=9, decimal_places=6)
    longitude = models.DecimalField(_('longitude'), max_digits=9, decimal_places=6)
    formatted_address = models.CharField(_('formatted address'), max_length=255, blank=True)
    place_id = models.CharField(_('Google Place ID'), max_length=100, blank=True, null=True, unique=True)

    class Meta:
        db_table = 'locations'
        verbose_name = _('location')
        verbose_name_plural = _('locations')
        indexes = [
            models.Index(fields=['latitude', 'longitude']),
            models.Index(fields=['city', 'province']),
        ]

    def __str__(self):
        return self.formatted_address or f"{self.street}, {self.barangay}, {self.city}"

    @property
    def coordinates(self):
        return (float(self.latitude), float(self.longitude))

    def distance_to(self, other: 'Location') -> float:
        """Calculate distance to another location in kilometers (Haversine formula)."""
        from math import radians, sin, cos, sqrt, atan2

        R = 6371  # Earth radius in km
        lat1, lon1 = radians(float(self.latitude)), radians(float(self.longitude))
        lat2, lon2 = radians(float(other.latitude)), radians(float(other.longitude))

        dlat = lat2 - lat1
        dlon = lon2 - lon1

        a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
        c = 2 * atan2(sqrt(a), sqrt(1-a))

        return R * c

    def save(self, *args, **kwargs):
        if not self.formatted_address:
            parts = [self.street, self.barangay, self.city, self.province]
            if self.landmark:
                parts.insert(0, self.landmark)
            self.formatted_address = ', '.join(filter(None, parts))
        super().save(*args, **kwargs)


class Ride(TimeStampedUUIDModel, SoftDeleteModel, StatusModel):
    """
    Main ride entity - can be single-leg or multi-leg (Isang Biyahe).
    """

    class RideStatus(models.TextChoices):
        REQUESTED = 'requested', _('Requested')
        DECLINED = 'declined', _('Declined')
        MATCHED = 'matched', _('Matched')
        DRIVER_EN_ROUTE = 'driver_en_route', _('Driver En Route')
        ONGOING = 'ongoing', _('Ongoing')
        COMPLETED = 'completed', _('Completed')
        CANCELLED = 'cancelled', _('Cancelled')

    # StatusModel uses 'status' field - we'll override choices
    status = models.CharField(
        _('status'),
        max_length=16,
        choices=RideStatus.choices,
        default=RideStatus.REQUESTED,
        db_index=True
    )

    # Relationships
    passenger = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='rides_as_passenger',
        verbose_name=_('passenger')
    )
    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rides_as_driver',
        verbose_name=_('driver')
    )
    vehicle = models.ForeignKey(
        'drivers.Vehicle',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rides',
        verbose_name=_('vehicle'),
        # TODO: Will be implemented in Feature #2 (Driver Onboarding)
    )
    mode = models.ForeignKey(
        RideMode,
        on_delete=models.PROTECT,
        related_name='rides',
        verbose_name=_('ride mode')
    )
    pickup_location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        related_name='pickup_rides',
        verbose_name=_('pickup location')
    )
    dropoff_location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        related_name='dropoff_rides',
        verbose_name=_('dropoff location')
    )

    # Trip chain (Isang Biyahe)
    is_trip_chain = models.BooleanField(_('is trip chain'), default=False)
    # Share-ride (Pakyawan) flag
    is_shared = models.BooleanField(_('is shared ride'), default=False)
    leg_count = models.PositiveSmallIntegerField(_('leg count'), default=1)

    # Fare
    fare_estimate = models.DecimalField(_('fare estimate'), max_digits=10, decimal_places=2, default=0)
    final_fare = models.DecimalField(_('final fare'), max_digits=10, decimal_places=2, null=True, blank=True)

    # Timestamps
    request_time = models.DateTimeField(_('request time'), default=timezone.now, db_index=True)
    matched_at = models.DateTimeField(_('matched at'), null=True, blank=True)
    started_at = models.DateTimeField(_('started at'), null=True, blank=True)
    ended_at = models.DateTimeField(_('ended at'), null=True, blank=True)

    # Cancellation
    cancellation_reason = models.CharField(_('cancellation reason'), max_length=20, blank=True)
    cancellation_fee = models.DecimalField(_('cancellation fee'), max_digits=10, decimal_places=2, default=0)
    refund_amount = models.DecimalField(_('refund amount'), max_digits=10, decimal_places=2, default=0)
    cancelled_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='cancelled_rides',
        verbose_name=_('cancelled by')
    )
    cancelled_at = models.DateTimeField(_('cancelled at'), null=True, blank=True)

    # Notes
    passenger_notes = models.TextField(_('passenger notes'), blank=True)
    driver_notes = models.TextField(_('driver notes'), blank=True)

    class Meta:
        db_table = 'rides'
        verbose_name = _('ride')
        verbose_name_plural = _('rides')
        ordering = ['-request_time']
        indexes = [
            models.Index(fields=['status', 'request_time']),
            models.Index(fields=['passenger', 'status']),
            models.Index(fields=['driver', 'status']),
        ]

    def __str__(self):
        return f"Ride {self.id} - {self.get_status_display()}"

    @property
    def ride_id(self):
        return self.id

    def get_valid_transitions(self):
        return {
            self.RideStatus.REQUESTED: [self.RideStatus.MATCHED, self.RideStatus.CANCELLED],
            self.RideStatus.MATCHED: [self.RideStatus.DRIVER_EN_ROUTE, self.RideStatus.CANCELLED],
            self.RideStatus.DRIVER_EN_ROUTE: [self.RideStatus.ONGOING, self.RideStatus.CANCELLED],
            self.RideStatus.ONGOING: [self.RideStatus.COMPLETED, self.RideStatus.CANCELLED],
            self.RideStatus.COMPLETED: [],
            self.RideStatus.CANCELLED: [],
        }

    def calculate_total_fare(self):
        """Calculate total fare from all legs."""
        if self.is_trip_chain:
            total = self.legs.aggregate(total=models.Sum('fare'))['total']
            return total or Decimal('0')
        else:
            # Single leg - use the first leg's fare
            first_leg = self.legs.first()
            return first_leg.fare if first_leg else Decimal('0')

    def get_current_leg(self):
        """Get the current active leg for trip chains."""
        if self.is_trip_chain:
            return self.legs.filter(status__in=[RideStatus.REQUESTED, RideStatus.MATCHED, RideStatus.DRIVER_EN_ROUTE, RideStatus.ONGOING]).order_by('leg_no').first()
        return self.legs.first()


class RideLeg(TimeStampedUUIDModel, SoftDeleteModel, StatusModel):
    """
    Weak entity - part of a ride (for Isang Biyahe multi-leg trips).
    PK = (ride_id, leg_no)
    """

    class LegStatus(models.TextChoices):
        PENDING = 'pending', _('Pending')
        DRIVER_ASSIGNED = 'driver_assigned', _('Driver Assigned')
        DRIVER_EN_ROUTE = 'driver_en_route', _('Driver En Route')
        ONGOING = 'ongoing', _('Ongoing')
        COMPLETED = 'completed', _('Completed')
        CANCELLED = 'cancelled', _('Cancelled')

    status = models.CharField(
        _('status'),
        max_length=16,
        choices=LegStatus.choices,
        default=LegStatus.PENDING,
        db_index=True
    )

    ride = models.ForeignKey(
        Ride,
        on_delete=models.CASCADE,
        related_name='legs',
        verbose_name=_('ride')
    )
    leg_no = models.PositiveSmallIntegerField(_('leg number'))

    # Can have different mode per leg (for trip chains)
    mode = models.ForeignKey(
        RideMode,
        on_delete=models.PROTECT,
        related_name='ride_legs',
        verbose_name=_('ride mode')
    )
    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ride_legs',
        verbose_name=_('driver')
    )

    origin_location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        related_name='leg_origins',
        verbose_name=_('origin location')
    )
    destination_location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        related_name='leg_destinations',
        verbose_name=_('destination location')
    )

    fare = models.DecimalField(_('fare'), max_digits=10, decimal_places=2)
    distance_km = models.DecimalField(_('distance (km)'), max_digits=6, decimal_places=2, default=0)
    eta_minutes = models.PositiveSmallIntegerField(_('ETA (minutes)'), default=0)

    # Surge pricing
    surge = models.ForeignKey(
        'analytics.SurgePeriod',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ride_legs',
        verbose_name=_('surge period'),
        # TODO: Will be implemented in Feature #7 (Surge/Bagyo Mode)
    )

    # Timestamps
    started_at = models.DateTimeField(_('started at'), null=True, blank=True)
    completed_at = models.DateTimeField(_('completed at'), null=True, blank=True)

    class Meta:
        db_table = 'ride_legs'
        verbose_name = _('ride leg')
        verbose_name_plural = _('ride legs')
        unique_together = ['ride', 'leg_no']
        ordering = ['ride', 'leg_no']
        indexes = [
            models.Index(fields=['ride', 'status']),
        ]

    def __str__(self):
        return f"Leg {self.leg_no} of Ride {self.ride_id}"

    def get_valid_transitions(self):
        return {
            self.LegStatus.PENDING: [self.LegStatus.DRIVER_ASSIGNED, self.LegStatus.CANCELLED],
            self.LegStatus.DRIVER_ASSIGNED: [self.LegStatus.DRIVER_EN_ROUTE, self.LegStatus.CANCELLED],
            self.LegStatus.DRIVER_EN_ROUTE: [self.LegStatus.ONGOING, self.LegStatus.CANCELLED],
            self.LegStatus.ONGOING: [self.LegStatus.COMPLETED, self.LegStatus.CANCELLED],
            self.LegStatus.COMPLETED: [],
            self.LegStatus.CANCELLED: [],
        }


class PakyawanGroup(TimeStampedUUIDModel, SoftDeleteModel):
    """Share-ride group (Pakyawan)."""

    class GroupStatus(models.TextChoices):
        FORMING = 'forming', _('Forming')
        MATCHED = 'matched', _('Matched')
        ONGOING = 'ongoing', _('Ongoing')
        COMPLETED = 'completed', _('Completed')
        CANCELLED = 'cancelled', _('Cancelled')

    ride = models.OneToOneField(
        Ride,
        on_delete=models.CASCADE,
        related_name='pakyawan_group',
        verbose_name=_('ride')
    )
    owner = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='owned_pakyawan_groups',
        verbose_name=_('group owner'),
        help_text=_('Passenger who owns/manages this group. Defaults to the ride passenger; can be transferred.'),
    )
    direction = models.CharField(_('direction'), max_length=500)
    max_seats = models.PositiveSmallIntegerField(_('max seats'))
    matched_seats = models.PositiveSmallIntegerField(_('matched seats'), default=0)
    group_status = models.CharField(
        _('group status'),
        max_length=12,
        choices=GroupStatus.choices,
        default=GroupStatus.FORMING,
        db_index=True
    )
    is_seeded = models.BooleanField(_('is seeded'), default=False, db_index=True)

    class Meta:
        db_table = 'pakyawan_groups'
        verbose_name = _('Pakyawan group')
        verbose_name_plural = _('Pakyawan groups')

    def __str__(self):
        return f"Pakyawan Group {self.id} - {self.direction}"

    def add_passenger(self, passenger) -> bool:
        """Add passenger to group if space available and not already a member."""
        # Reject duplicate joins: passenger already has a fare share in this group
        if self.fare_shares.filter(passenger=passenger).exists():
            return False
        if self.matched_seats < self.max_seats:
            self.matched_seats += 1
            self.save(update_fields=['matched_seats'])
            return True
        return False

    def split_fare(self, total_fare: Decimal) -> Decimal:
        """Calculate per-passenger share (simple equal division)."""
        if self.matched_seats > 0:
            return total_fare / self.matched_seats
        return Decimal('0')

    def split_fare_breakdown(self, total_fare: Decimal) -> dict:
        """
        Calculate per-passenger fare breakdown including base fare, distance fare,
        booking fee, and surge components.

        Returns a dict with keys:
          - share_amount: total per-passenger share
          - base_fare_share: base fare component per passenger
          - distance_fare_share: distance fare component per passenger
          - booking_fee_amount: booking fee component per passenger
          - surge_amount: surge component per passenger
        """
        if self.matched_seats <= 0:
            return {
                'share_amount': Decimal('0'),
                'base_fare_share': Decimal('0'),
                'distance_fare_share': Decimal('0'),
                'booking_fee_amount': Decimal('0'),
                'surge_amount': Decimal('0'),
            }

        # total_fare is expected to already include base + distance + booking_fee + surge
        # We allocate proportionally: each component divided by matched_seats
        # If we only have total_fare, fall back to simple equal division of share_amount
        # and leave component fields as 0 (caller should pass component totals if known)
        share_amount = total_fare / self.matched_seats

        return {
            'share_amount': share_amount,
            'base_fare_share': Decimal('0'),
            'distance_fare_share': Decimal('0'),
            'booking_fee_amount': Decimal('0'),
            'surge_amount': Decimal('0'),
        }


class FareShare(TimeStampedUUIDModel, SoftDeleteModel):
    """Fare share for Pakyawan passengers (associative entity)."""

    payment = models.ForeignKey(
        'payments.Payment',
        on_delete=models.CASCADE,
        related_name='fare_shares',
        verbose_name=_('payment'),
        # TODO: Will be implemented in Feature #3 (Payments)
        null=True,
        blank=True
    )
    passenger = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='fare_shares',
        verbose_name=_('passenger')
    )
    group = models.ForeignKey(
        PakyawanGroup,
        on_delete=models.CASCADE,
        related_name='fare_shares',
        verbose_name=_('group')
    )
    passenger_count = models.PositiveSmallIntegerField(_('passenger count'))
    share_amount = models.DecimalField(_('share amount'), max_digits=10, decimal_places=2)
    # Fare breakdown components (sum of these equals share_amount)
    base_fare_share = models.DecimalField(_('base fare share'), max_digits=10, decimal_places=2, default=Decimal('0'))
    distance_fare_share = models.DecimalField(_('distance fare share'), max_digits=10, decimal_places=2, default=Decimal('0'))
    booking_fee_amount = models.DecimalField(_('booking fee amount'), max_digits=10, decimal_places=2, default=Decimal('0'))
    surge_amount = models.DecimalField(_('surge amount'), max_digits=10, decimal_places=2, default=Decimal('0'))
    is_paid = models.BooleanField(_('is paid'), default=False)
    paid_at = models.DateTimeField(_('paid at'), null=True, blank=True)
    accepted = models.BooleanField(_('accepted start vote'), default=False)
    # Tracks whether this passenger has accepted the current start vote.
    # Reset to False when a new StartVote is opened for the group.

    class Meta:
        db_table = 'fare_shares'
        verbose_name = _('fare share')
        verbose_name_plural = _('fare shares')
        unique_together = ['payment', 'passenger']
        indexes = [
            models.Index(fields=['group', 'is_paid']),
        ]

    def __str__(self):
        return f"Share {self.share_amount} for {self.passenger}"


class StartVote(TimeStampedUUIDModel, SoftDeleteModel):
    """Timer-based start confirmation vote for a Pakyawan group.

    When a driver asks passengers to start the ride, a StartVote is opened.
    Each group member votes accept/decline. The vote can be extended up to
    max_extensions times. If all members accept before expiry, the ride starts.
    If any member declines, the vote ends without starting. The driver may
    also force-start at any time.
    """

    class VoteStatus(models.TextChoices):
        OPEN = 'open', _('Open')
        EXTENDED = 'extended', _('Extended')
        COMPLETED = 'completed', _('Completed')
        FORCE_STARTED = 'force_started', _('Force Started')
        EXPIRED = 'expired', _('Expired')

    group = models.ForeignKey(
        PakyawanGroup,
        on_delete=models.CASCADE,
        related_name='start_votes',
        verbose_name=_('pakyawan group'),
    )
    status = models.CharField(
        _('vote status'),
        max_length=16,
        choices=VoteStatus.choices,
        default=VoteStatus.OPEN,
        db_index=True,
    )
    timer_seconds = models.PositiveIntegerField(
        _('timer seconds'),
        default=60,
        help_text=_('Seconds remaining for the vote.'),
    )
    extensions_used = models.PositiveSmallIntegerField(
        _('extensions used'),
        default=0,
    )
    max_extensions = models.PositiveSmallIntegerField(
        _('max extensions'),
        default=3,
    )
    expires_at = models.DateTimeField(_('expires at'), null=True, blank=True)

    class Meta:
        db_table = 'start_votes'
        verbose_name = _('start vote')
        verbose_name_plural = _('start votes')
        indexes = [
            models.Index(fields=['group', 'status']),
        ]

    def __str__(self):
        return f"StartVote {self.id} for group {self.group_id} ({self.status})"

    @property
    def is_open(self) -> bool:
        return self.status == self.VoteStatus.OPEN

    @property
    def is_expired(self) -> bool:
        if self.expires_at and timezone.now() > self.expires_at:
            return True
        return False


class Vote(TimeStampedUUIDModel, SoftDeleteModel):
    """A single passenger's accept/decline vote on a StartVote."""

    class Choice(models.TextChoices):
        ACCEPT = 'accept', _('Accept')
        DECLINE = 'decline', _('Decline')

    start_vote = models.ForeignKey(
        StartVote,
        on_delete=models.CASCADE,
        related_name='votes',
        verbose_name=_('start vote'),
    )
    passenger = models.ForeignKey(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='start_votes_cast',
        verbose_name=_('passenger'),
    )
    choice = models.CharField(
        _('vote choice'),
        max_length=8,
        choices=Choice.choices,
    )

    class Meta:
        db_table = 'start_votes_votes'
        verbose_name = _('vote')
        verbose_name_plural = _('votes')
        unique_together = ['start_vote', 'passenger']
        indexes = [
            models.Index(fields=['start_vote', 'passenger']),
        ]

    def __str__(self):
        return f"Vote {self.passenger} -> {self.choice} on {self.start_vote_id}"