"""
Serializers for analytics app - Surge Period, Ratings, Admin Dashboard.
"""
from rest_framework import serializers
from decimal import Decimal

from analytics.models import SurgePeriod, Rating, DriverEarnings, PassengerSpending, WeatherAlert, AutoSurgeTrigger, SurgeNotification


# ==================== Surge Period Serializer ====================

class SurgePeriodSerializer(serializers.ModelSerializer):
    """Serializer for SurgePeriod model."""

    is_currently_active = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(
        source='created_by.full_name', read_only=True, default=None
    )

    class Meta:
        model = SurgePeriod
        fields = [
            'id',
            'name',
            'surge_type',
            'multiplier',
            'area_geojson',
            'start_time',
            'end_time',
            'is_active',
            'is_currently_active',
            'created_by',
            'created_by_name',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at', 'updated_at']

    def get_is_currently_active(self, obj):
        return obj.is_currently_active()

    def validate_multiplier(self, value):
        if value < Decimal('1.0'):
            raise serializers.ValidationError(
                'Surge multiplier must be at least 1.0.'
            )
        return value

    def validate(self, data):
        start_time = data.get('start_time')
        end_time = data.get('end_time')
        if start_time and end_time and start_time >= end_time:
            raise serializers.ValidationError({
                'end_time': 'End time must be after start time.'
            })
        return data


# ==================== Rating Serializer ====================

class RatingSerializer(serializers.ModelSerializer):
    """Serializer for Rating model."""

    rater_name = serializers.CharField(source='rater.full_name', read_only=True)
    ratee_name = serializers.CharField(source='ratee.full_name', read_only=True)
    ride_id = serializers.CharField(source='ride.id', read_only=True)

    class Meta:
        model = Rating
        fields = [
            'id',
            'ride',
            'ride_id',
            'rater',
            'rater_name',
            'ratee',
            'ratee_name',
            'rating_type',
            'score',
            'comment',
            'tags',
            'created_at',
        ]
        read_only_fields = ['id', 'rater', 'created_at']


# ==================== Admin Dashboard Serializers ====================

class SystemMetricsSerializer(serializers.Serializer):
    """Serializer for system health metrics."""

    total_users = serializers.IntegerField()
    total_drivers = serializers.IntegerField()
    total_passengers = serializers.IntegerField()
    total_rides = serializers.IntegerField()
    completed_rides = serializers.IntegerField()
    cancelled_rides = serializers.IntegerField()
    active_surge_periods = serializers.IntegerField()
    total_revenue = serializers.DecimalField(max_digits=12, decimal_places=2)
    platform_fee_revenue = serializers.DecimalField(max_digits=12, decimal_places=2)


class DriverPerformanceSerializer(serializers.Serializer):
    """Serializer for driver performance metrics."""

    driver_id = serializers.UUIDField()
    driver_name = serializers.CharField()
    total_trips = serializers.IntegerField()
    average_rating = serializers.DecimalField(max_digits=3, decimal_places=2)
    total_earnings = serializers.DecimalField(max_digits=12, decimal_places=2)
    online_hours = serializers.DecimalField(max_digits=5, decimal_places=2)
    accreditation_status = serializers.CharField()


class SurgePeriodSummarySerializer(serializers.Serializer):
    """Serializer for surge period summary."""

    surge_type = serializers.CharField()
    active_count = serializers.IntegerField()
    average_multiplier = serializers.DecimalField(max_digits=3, decimal_places=1)
    total_affected_rides = serializers.IntegerField()


# ==================== Weather Alert Serializer ====================

class WeatherAlertSerializer(serializers.ModelSerializer):
    """Serializer for WeatherAlert model."""

    is_currently_active = serializers.SerializerMethodField()

    class Meta:
        model = WeatherAlert
        fields = [
            'id',
            'alert_id',
            'alert_type',
            'severity',
            'title',
            'description',
            'area_geojson',
            'issued_at',
            'expires_at',
            'is_active',
            'is_currently_active',
            'source',
            'raw_data',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_is_currently_active(self, obj):
        return obj.is_currently_active()


# ==================== AutoSurgeTrigger Serializer ====================

class AutoSurgeTriggerSerializer(serializers.ModelSerializer):
    """Serializer for AutoSurgeTrigger model."""

    created_by_name = serializers.CharField(
        source='created_by.full_name', read_only=True, default=None
    )

    class Meta:
        model = AutoSurgeTrigger
        fields = [
            'id',
            'name',
            'alert_type',
            'min_severity',
            'surge_multiplier',
            'duration_hours',
            'area_geojson',
            'is_active',
            'created_by',
            'created_by_name',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at', 'updated_at']

    def validate_surge_multiplier(self, value):
        if value < Decimal('1.0'):
            raise serializers.ValidationError('Surge multiplier must be at least 1.0.')
        return value


# ==================== SurgeNotification Serializer ====================

class SurgeNotificationSerializer(serializers.ModelSerializer):
    """Serializer for SurgeNotification model."""

    surge_period_name = serializers.CharField(source='surge_period.name', read_only=True)
    surge_period_multiplier = serializers.CharField(
        source='surge_period.multiplier', read_only=True
    )

    class Meta:
        model = SurgeNotification
        fields = [
            'id',
            'surge_period',
            'surge_period_name',
            'surge_period_multiplier',
            'notification_type',
            'recipient_type',
            'title',
            'message',
            'sent_at',
            'read_count',
        ]
        read_only_fields = ['id', 'sent_at', 'read_count']


# ==================== Driver Earnings Serializers ====================

class DriverEarningsSerializer(serializers.ModelSerializer):
    """Serializer for DriverEarnings model (daily history)."""

    class Meta:
        model = DriverEarnings
        fields = [
            'id',
            'driver',
            'date',
            'gross_earnings',
            'platform_fee',
            'net_earnings',
            'total_trips',
            'total_distance_km',
            'online_hours',
            'surge_earnings',
            'tips',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'driver', 'created_at', 'updated_at']


class DriverEarningsSummarySerializer(serializers.Serializer):
    """Serializer for driver earnings summary (aggregated)."""

    total_trips = serializers.IntegerField()
    completed_trips = serializers.IntegerField()
    cancelled_trips = serializers.IntegerField()
    gross_earnings = serializers.DecimalField(max_digits=12, decimal_places=2)
    platform_fee = serializers.DecimalField(max_digits=12, decimal_places=2)
    net_earnings = serializers.DecimalField(max_digits=12, decimal_places=2)
    average_fare = serializers.DecimalField(max_digits=12, decimal_places=2)
    average_rating = serializers.DecimalField(max_digits=3, decimal_places=2)
    surge_earnings = serializers.DecimalField(max_digits=12, decimal_places=2)
    tips = serializers.DecimalField(max_digits=12, decimal_places=2)
    online_hours = serializers.DecimalField(max_digits=5, decimal_places=2)


class DriverEarningsHistorySerializer(serializers.ModelSerializer):
    """Serializer for driver earnings history entries."""

    class Meta:
        model = DriverEarnings
        fields = [
            'date',
            'gross_earnings',
            'net_earnings',
            'total_trips',
            'total_distance_km',
            'surge_earnings',
            'tips',
        ]


# ==================== Passenger Reports Serializers ====================

class RatingBreakdownSerializer(serializers.Serializer):
    """Serializer for rating distribution breakdown."""

    score = serializers.IntegerField()
    count = serializers.IntegerField()
    label = serializers.CharField()


class PassengerReportSummarySerializer(serializers.Serializer):
    """Serializer for passenger report summary."""

    total_rides = serializers.IntegerField()
    completed_rides = serializers.IntegerField()
    cancelled_rides = serializers.IntegerField()
    total_spent = serializers.DecimalField(max_digits=12, decimal_places=2)
    average_fare = serializers.DecimalField(max_digits=12, decimal_places=2)
    active_ride = serializers.BooleanField()
    pending_payments = serializers.IntegerField()
    rides_by_status = serializers.ListField(child=serializers.DictField())
    rides_by_mode = serializers.ListField(child=serializers.DictField())
    ratings_given = serializers.ListField(child=RatingBreakdownSerializer())
    ratings_received = serializers.ListField(child=RatingBreakdownSerializer())


class PassengerSpendingSerializer(serializers.ModelSerializer):
    """Serializer for PassengerSpending model (daily history)."""

    class Meta:
        model = PassengerSpending
        fields = [
            'id',
            'passenger',
            'date',
            'total_spent',
            'total_trips',
            'total_distance_km',
            'wallet_topups',
            'cash_payments',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'passenger', 'created_at', 'updated_at']