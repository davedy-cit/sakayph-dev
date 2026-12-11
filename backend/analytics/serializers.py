"""
Serializers for analytics app - Surge Period, Ratings, Admin Dashboard.
"""
from rest_framework import serializers
from decimal import Decimal

from analytics.models import SurgePeriod, Rating, DriverEarnings, PassengerSpending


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