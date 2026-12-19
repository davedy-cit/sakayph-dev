"""
Serializers for rides app - Ride Booking & Matching (Feature #3).

Following SOLID principles:
- SRP: Each serializer handles one model/domain concern
- OCP: Extensible via new serializer classes
- ISP: Separate serializers for read vs create operations
"""

from rest_framework import serializers
from decimal import Decimal
from django.db.models import Count

from .models import RideMode, Location, Ride, RideLeg, PakyawanGroup, FareShare, StartVote, Vote
from accounts.models import User, Driver


# ==================== Ride Mode Serializer ====================

class RideModeSerializer(serializers.ModelSerializer):
    """Serializer for ride modes (tricycle, jeepney, UV Express, etc.)."""

    class Meta:
        model = RideMode
        fields = [
            'mode_code',
            'mode_name',
            'base_fare',
            'per_km_rate',
            'seat_capacity',
            'is_shared',
            'category',
            'booking_fee',
            'is_active',
            'display_order',
        ]
        read_only_fields = ['mode_code']


# ==================== Location Serializer ====================

class LocationSerializer(serializers.ModelSerializer):
    """Serializer for pickup/dropoff locations."""

    class Meta:
        model = Location
        fields = [
            'id',
            'street',
            'barangay',
            'city',
            'province',
            'landmark',
            'latitude',
            'longitude',
            'formatted_address',
            'place_id',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, data):
        """Validate location data."""
        latitude = data.get('latitude')
        longitude = data.get('longitude')

        if latitude is not None and (latitude < -90 or latitude > 90):
            raise serializers.ValidationError({
                'latitude': 'Latitude must be between -90 and 90.'
            })

        if longitude is not None and (longitude < -180 or longitude > 180):
            raise serializers.ValidationError({
                'longitude': 'Longitude must be between -180 and 180.'
            })

        return data


# ==================== Ride Leg Serializer ====================

class RideLegSerializer(serializers.ModelSerializer):
    """Serializer for individual ride legs (multi-leg trip support)."""

    mode = RideModeSerializer(read_only=True)
    mode_code = serializers.SlugRelatedField(
        slug_field='mode_code',
        queryset=RideMode.objects.filter(is_active=True),
        write_only=True,
        source='mode'
    )
    origin_location = LocationSerializer(read_only=True)
    destination_location = LocationSerializer(read_only=True)

    class Meta:
        model = RideLeg
        fields = [
            'id',
            'ride',
            'leg_no',
            'mode',
            'mode_code',
            'driver',
            'origin_location',
            'destination_location',
            'fare',
            'distance_km',
            'eta_minutes',
            'status',
            'started_at',
            'completed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'ride', 'created_at', 'updated_at']


# ==================== Fare Estimate Serializer ====================

class FareEstimateSerializer(serializers.Serializer):
    """Serializer for fare estimation request/response."""

    # Request fields
    pickup_lat = serializers.FloatField(required=True, min_value=-90, max_value=90)
    pickup_lng = serializers.FloatField(required=True, min_value=-180, max_value=180)
    dropoff_lat = serializers.FloatField(required=True, min_value=-90, max_value=90)
    dropoff_lng = serializers.FloatField(required=True, min_value=-180, max_value=180)
    mode_code = serializers.SlugRelatedField(
        slug_field='mode_code',
        queryset=RideMode.objects.filter(is_active=True),
        required=True
    )

    # Response fields (computed)
    distance_km = serializers.FloatField(read_only=True)
    duration_min = serializers.IntegerField(read_only=True)
    base_fare = serializers.DecimalField(max_digits=8, decimal_places=2, read_only=True)
    distance_fare = serializers.DecimalField(max_digits=8, decimal_places=2, read_only=True)
    booking_fee = serializers.DecimalField(max_digits=8, decimal_places=2, read_only=True)
    surge_multiplier = serializers.DecimalField(max_digits=4, decimal_places=2, read_only=True, default=1.0)
    surge_amount = serializers.DecimalField(max_digits=8, decimal_places=2, read_only=True, default=0)
    total_fare = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    currency = serializers.CharField(read_only=True, default='PHP')

    def validate(self, data):
        """Validate that pickup and dropoff are different."""
        pickup_lat = data.get('pickup_lat')
        pickup_lng = data.get('pickup_lng')
        dropoff_lat = data.get('dropoff_lat')
        dropoff_lng = data.get('dropoff_lng')

        if (pickup_lat == dropoff_lat and pickup_lng == dropoff_lng):
            raise serializers.ValidationError({
                'dropoff_lat': 'Pickup and dropoff locations must be different.'
            })

        return data


# ==================== Ride Create Serializer ====================

class RideCreateSerializer(serializers.Serializer):
    """Serializer for creating a new ride booking."""

    pickup_address = serializers.CharField(max_length=255, required=True)
    pickup_lat = serializers.FloatField(required=True, min_value=-90, max_value=90)
    pickup_lng = serializers.FloatField(required=True, min_value=-180, max_value=180)
    dropoff_address = serializers.CharField(max_length=255, required=True)
    dropoff_lat = serializers.FloatField(required=True, min_value=-90, max_value=90)
    dropoff_lng = serializers.FloatField(required=True, min_value=-180, max_value=180)
    mode_code = serializers.SlugRelatedField(
        slug_field='mode_code',
        queryset=RideMode.objects.filter(is_active=True),
        required=True
    )
    passenger_notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')
    is_trip_chain = serializers.BooleanField(required=False, default=False)
    is_shared = serializers.BooleanField(required=False, default=False)

    def validate(self, data):
        """Validate booking request."""
        pickup_lat = data.get('pickup_lat')
        pickup_lng = data.get('pickup_lng')
        dropoff_lat = data.get('dropoff_lat')
        dropoff_lng = data.get('dropoff_lng')

        if pickup_lat == dropoff_lat and pickup_lng == dropoff_lng:
            raise serializers.ValidationError({
                'dropoff_lat': 'Pickup and dropoff locations must be different.'
            })

        # A shared ride can only be booked on a shared ride mode
        mode = data.get('mode_code')
        is_shared = data.get('is_shared', False)
        if is_shared and mode is not None and not mode.is_shared:
            raise serializers.ValidationError({
                'is_shared': 'This ride mode does not support shared rides.'
            })

        return data


# ==================== Ride Serializer ====================

class RideSerializer(serializers.ModelSerializer):
    """Serializer for ride details (read)."""

    passenger_name = serializers.CharField(source='passenger.full_name', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True, default=None)
    driver_phone = serializers.CharField(source='driver.phone', read_only=True, default=None)
    driver_license_number = serializers.SerializerMethodField(read_only=True, default=None)
    driver_badge_number = serializers.SerializerMethodField(read_only=True, default=None)
    driver_franchise_number = serializers.SerializerMethodField(read_only=True, default=None)
    cancelled_by_name = serializers.CharField(source='cancelled_by.full_name', read_only=True, default=None)
    mode = RideModeSerializer(read_only=True)
    pickup_location = LocationSerializer(read_only=True)
    dropoff_location = LocationSerializer(read_only=True)
    legs = RideLegSerializer(many=True, read_only=True)
    total_fare = serializers.SerializerMethodField()
    is_shared = serializers.BooleanField(read_only=True)
    pakyawan_group_id = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Ride
        fields = [
            'id',
            'passenger',
            'passenger_name',
            'driver',
            'driver_name',
            'driver_phone',
            'driver_license_number',
            'driver_badge_number',
            'driver_franchise_number',
            'cancelled_by_name',
            'vehicle',
            'mode',
            'pickup_location',
            'dropoff_location',
            'status',
            'is_shared',
            'pakyawan_group_id',
            'is_trip_chain',
            'leg_count',
            'fare_estimate',
            'final_fare',
            'total_fare',
            'request_time',
            'matched_at',
            'started_at',
            'ended_at',
            'cancellation_reason',
            'cancellation_fee',
            'refund_amount',
            'passenger_notes',
            'driver_notes',
            'legs',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'passenger', 'driver', 'status', 'fare_estimate',
            'final_fare', 'matched_at', 'started_at', 'ended_at',
            'cancellation_reason', 'cancellation_fee', 'refund_amount',
            'created_at', 'updated_at'
        ]

    def get_total_fare(self, obj):
        """Calculate total fare from legs or final fare."""
        if obj.final_fare:
            return obj.final_fare
        return obj.calculate_total_fare()

    def get_pakyawan_group_id(self, obj):
        """Return the Pakyawan group ID if this ride belongs to one."""
        try:
            return str(obj.pakyawan_group.id)
        except PakyawanGroup.DoesNotExist:
            return None

    def get_driver_license_number(self, obj) -> str | None:
        """Return the driver's license number from the driver profile."""
        if not obj.driver:
            return None
        try:
            return obj.driver.driver_profile.license_number or None
        except Driver.DoesNotExist:
            return None

    def get_driver_badge_number(self, obj) -> str | None:
        """Return the driver's accreditation badge number."""
        if not obj.driver:
            return None
        try:
            accreditation = obj.driver.accreditation
            return accreditation.badge_number or None
        except Exception:
            return None

    def get_driver_franchise_number(self, obj) -> str | None:
        """Return the driver's active franchise number from their primary vehicle."""
        if not obj.driver:
            return None
        try:
            vehicle = obj.driver.vehicles.filter(status='active').first()
            if not vehicle:
                return None
            franchise = vehicle.franchises.filter(status='active').first()
            return franchise.franchise_number if franchise else None
        except Exception:
            return None


# ==================== Ride List Serializer ====================

class RideListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for ride lists."""

    mode_name = serializers.CharField(source='mode.mode_name', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True, default=None)
    pickup_city = serializers.CharField(source='pickup_location.city', read_only=True)
    dropoff_city = serializers.CharField(source='dropoff_location.city', read_only=True)

    class Meta:
        model = Ride
        fields = [
            'id',
            'mode_name',
            'driver_name',
            'pickup_city',
            'dropoff_city',
            'status',
            'fare_estimate',
            'final_fare',
            'request_time',
            'started_at',
            'ended_at',
        ]
        read_only_fields = fields


# ==================== Pakyawan Group Serializer ====================

class PakyawanGroupSerializer(serializers.ModelSerializer):
    """Serializer for Pakyawan share-ride groups."""

    group_status_display = serializers.CharField(source='get_group_status_display', read_only=True)
    is_owner = serializers.SerializerMethodField(read_only=True)
    owner = serializers.SerializerMethodField(read_only=True)
    start_vote = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = PakyawanGroup
        fields = [
            'id',
            'ride',
            'owner',
            'direction',
            'max_seats',
            'matched_seats',
            'group_status',
            'group_status_display',
            'is_seeded',
            'is_owner',
            'start_vote',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'owner', 'matched_seats', 'is_seeded', 'created_at', 'updated_at']

    def get_is_owner(self, obj) -> bool:
        """Check if the requesting user is the group owner."""
        request = self.context.get('request')
        if request and hasattr(request, 'user'):
            return obj.owner_id == request.user.id
        return False

    def get_owner(self, obj) -> dict | None:
        """Return basic info about the group owner."""
        if not obj.owner_id:
            return None
        return {
            'id': str(obj.owner_id),
            'full_name': getattr(obj.owner, 'full_name', ''),
            'phone': str(getattr(obj.owner, 'phone', '')),
        }

    def get_start_vote(self, obj) -> dict | None:
        """Return the latest start vote for this group, if any."""
        latest = obj.start_votes.order_by('-created_at').first()
        if latest:
            return StartVoteSerializer(latest, context=self.context).data
        return None


# ==================== Fare Share Serializer ====================

class FareShareSerializer(serializers.ModelSerializer):
    """Serializer for fare shares in Pakyawan groups."""

    passenger_name = serializers.CharField(source='passenger.full_name', read_only=True)

    class Meta:
        model = FareShare
        fields = [
            'id',
            'payment',
            'passenger',
            'passenger_name',
            'group',
            'passenger_count',
            'share_amount',
            'base_fare_share',
            'distance_fare_share',
            'booking_fee_amount',
            'surge_amount',
            'is_paid',
            'accepted',
            'paid_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'paid_at', 'created_at', 'updated_at']


# ==================== Ride Action Serializers ====================

class RideAcceptSerializer(serializers.Serializer):
    """Serializer for driver accepting a ride request."""

    driver_id = serializers.UUIDField(required=False)
    vehicle_id = serializers.UUIDField(required=False)


class RideCancelSerializer(serializers.Serializer):
    """Serializer for cancelling a ride."""

    reason = serializers.ChoiceField(
        choices=['changed_mind', 'driver_cancelled', 'driver_not_found', 'emergency', 'weather', 'other'],
        required=False,
        default='other'
    )
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')


class RideRateSerializer(serializers.Serializer):
    """Serializer for rating a completed ride."""

    ride_id = serializers.UUIDField(required=False)
    rating = serializers.IntegerField(min_value=1, max_value=5, required=True)
    comment = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')
    rating_type = serializers.ChoiceField(
        choices=['driver', 'passenger', 'ride'],
        default='driver',
        required=False,
    )


# ==================== Start Vote Serializers ====================

class StartVoteSerializer(serializers.ModelSerializer):
    """Serializer for StartVote model."""

    status_display = serializers.CharField(source='get_status_display', read_only=True)
    accept_count = serializers.SerializerMethodField(read_only=True)
    decline_count = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = StartVote
        fields = [
            'id',
            'group',
            'status',
            'status_display',
            'timer_seconds',
            'extensions_used',
            'max_extensions',
            'expires_at',
            'accept_count',
            'decline_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'status', 'extensions_used', 'created_at', 'updated_at']

    def get_accept_count(self, obj) -> int:
        return obj.votes.filter(choice=Vote.Choice.ACCEPT).count()

    def get_decline_count(self, obj) -> int:
        return obj.votes.filter(choice=Vote.Choice.DECLINE).count()


class VoteSerializer(serializers.ModelSerializer):
    """Serializer for a single Vote."""

    class Meta:
        model = Vote
        fields = [
            'id',
            'start_vote',
            'passenger',
            'choice',
            'created_at',
        ]
        read_only_fields = ['id', 'passenger', 'created_at']