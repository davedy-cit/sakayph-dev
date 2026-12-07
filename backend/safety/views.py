"""
Views for safety app - SOS Bantay emergency alerts.

Single Responsibility: Each viewset handles one safety concern.
SOSAlertViewSet: trigger, list, resolve SOS alerts.
TrustedContactViewSet: manage trusted contacts for SOS notifications.
"""
import logging
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync

from safety.models import TrustedContact, SOSAlert
from safety.serializers import (
    TrustedContactSerializer,
    SOSAlertSerializer,
    SOSAlertResponseSerializer,
)

logger = logging.getLogger('safety.views')


class TrustedContactViewSet(viewsets.GenericViewSet):
    """Trusted contact management for SOS emergency notifications."""
    permission_classes = [IsAuthenticated]
    serializer_class = TrustedContactSerializer

    def list(self, request):
        """List user's active trusted contacts."""
        contacts = TrustedContact.objects.filter(
            user=request.user, status=TrustedContact.ContactStatus.ACTIVE
        )
        serializer = self.get_serializer(contacts, many=True)
        return Response({'trusted_contacts': serializer.data})

    def create(self, request):
        """Add a new trusted contact."""
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class SOSAlertViewSet(viewsets.GenericViewSet):
    """SOS emergency alert endpoints."""
    permission_classes = [IsAuthenticated]
    serializer_class = SOSAlertSerializer

    def list(self, request):
        """List user's SOS alerts."""
        alerts = SOSAlert.objects.filter(user=request.user).order_by('-created_at')
        serializer = self.get_serializer(alerts, many=True)
        return Response({'alerts': serializer.data})

    def create(self, request):
        """Trigger SOS emergency alert."""
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        ride = data.get('ride')

        alert = SOSAlert.objects.create(
            user=request.user,
            ride=ride,
            latitude=data['latitude'],
            longitude=data['longitude'],
        )

        # Broadcast via WebSocket to ride group or general SOS group
        channel_layer = get_channel_layer()
        group_name = f'ride_{ride.id}' if ride else 'sos_alerts'
        async_to_sync(channel_layer.group_send)(
            group_name,
            {
                'type': 'sos.triggered',
                'alert_id': str(alert.id),
                'lat': str(data['latitude']),
                'lng': str(data['longitude']),
                'timestamp': timezone.now().isoformat(),
            }
        )

        logger.info(f"SOS alert triggered: {alert.id} by user {request.user.id}")

        response_serializer = SOSAlertResponseSerializer({
            'message': 'SOS alert triggered.',
            'alert_id': alert.id,
            'status': alert.status,
            'created_at': alert.created_at,
        })
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)

    def resolve(self, request, pk=None):
        """Resolve an SOS alert."""
        try:
            alert = SOSAlert.objects.get(id=pk, user=request.user)
        except SOSAlert.DoesNotExist:
            return Response(
                {'error': 'Alert not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        alert.resolve()
        return Response({
            'message': 'SOS alert resolved.',
            'alert_id': str(alert.id),
            'status': alert.status,
        }, status=status.HTTP_200_OK)
