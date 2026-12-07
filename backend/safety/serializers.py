"""
Serializers for safety app - SOS Bantay emergency alerts.
"""
from rest_framework import serializers
from safety.models import TrustedContact, SOSAlert


class TrustedContactSerializer(serializers.ModelSerializer):
    """Serializer for TrustedContact model."""

    class Meta:
        model = TrustedContact
        fields = [
            'id', 'name', 'phone', 'email', 'status',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class SOSAlertSerializer(serializers.ModelSerializer):
    """Serializer for SOSAlert model - create only."""

    class Meta:
        model = SOSAlert
        fields = [
            'id', 'user', 'ride', 'latitude', 'longitude',
            'status', 'resolved_at', 'created_at',
        ]
        read_only_fields = ['id', 'user', 'status', 'resolved_at', 'created_at']


class SOSAlertResponseSerializer(serializers.Serializer):
    """Serializer for SOS alert trigger response."""
    message = serializers.CharField()
    alert_id = serializers.UUIDField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
