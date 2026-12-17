"""
WebSocket consumers for real-time ride tracking.
"""
import json
import logging
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.utils import timezone
from rides.models import Ride, PakyawanGroup

logger = logging.getLogger('rides.websocket')


class RideTrackingConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for real-time ride tracking.

    Connects to ws://localhost:8000/ws/ride/{ride_id}/

    Events:
    - driver_location: Driver sends GPS location updates
    - status_changed: Ride status changes broadcast to all participants
    - sos_triggered: SOS emergency alert broadcast
    - start_vote_opened: Driver opens a start vote broadcast
    - start_vote_updated: Passenger vote on start vote broadcast
    """

    async def connect(self):
        self.ride_id = self.scope['url_route']['kwargs']['ride_id']
        self.ride_group_name = f'ride_{self.ride_id}'

        # Verify user is participant of this ride
        ride = await self.get_ride()
        if not ride:
            logger.warning(f"WebSocket connect: ride {self.ride_id} not found")
            await self.close(code=4004)
            return

        if not await self.is_participant(ride):
            logger.warning(f"WebSocket connect: user not participant of ride {self.ride_id}")
            await self.close(code=4003)
            return

        await self.channel_layer.group_add(self.ride_group_name, self.channel_name)
        await self.accept()

        # Send connection confirmation
        await self.send(text_data=json.dumps({
            'type': 'connection_established',
            'ride_id': self.ride_id,
            'timestamp': timezone.now().isoformat(),
        }))

        logger.info(f"WebSocket connected: ride {self.ride_id}, user {self.scope['user'].id}")

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.ride_group_name, self.channel_name)
        logger.info(f"WebSocket disconnected: ride {self.ride_id}, code {close_code}")

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
        except json.JSONDecodeError:
            logger.warning(f"WebSocket receive: invalid JSON from ride {self.ride_id}")
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': 'Invalid JSON',
            }))
            return

        event_type = data.get('type')

        if event_type == 'driver_location':
            await self.handle_driver_location(data)
        elif event_type == 'status_changed':
            await self.handle_status_changed(data)
        elif event_type == 'sos_triggered':
            await self.handle_sos_triggered(data)
        elif event_type == 'ride.declined':
            await self.handle_ride_declined(data)
        else:
            logger.warning(f"WebSocket receive: unknown event type '{event_type}' from ride {self.ride_id}")
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': f'Unknown event type: {event_type}',
            }))

    async def handle_driver_location(self, data):
        """Handle driver location update and broadcast to group."""
        lat = data.get('lat')
        lng = data.get('lng')
        bearing = data.get('bearing', 0)

        if lat is None or lng is None:
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': 'Missing lat or lng',
            }))
            return

        await self.channel_layer.group_send(
            self.ride_group_name,
            {
                'type': 'ride.driver_location',
                'lat': lat,
                'lng': lng,
                'bearing': bearing,
                'timestamp': timezone.now().isoformat(),
            }
        )

    async def handle_status_changed(self, data):
        """Handle ride status change broadcast."""
        status = data.get('status')

        if not status:
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': 'Missing status',
            }))
            return

        await self.channel_layer.group_send(
            self.ride_group_name,
            {
                'type': 'ride.status_changed',
                'ride_id': self.ride_id,
                'status': status,
                'timestamp': timezone.now().isoformat(),
            }
        )

    async def handle_sos_triggered(self, data):
        """Handle SOS emergency alert broadcast."""
        alert_id = data.get('alert_id')
        lat = data.get('lat')
        lng = data.get('lng')

        await self.channel_layer.group_send(
            self.ride_group_name,
            {
                'type': 'sos.triggered',
                'alert_id': alert_id,
                'lat': lat,
                'lng': lng,
                'timestamp': timezone.now().isoformat(),
            }
        )

    async def handle_ride_declined(self, data):
        """Handle driver decline broadcast for Pakyawan groups."""
        group_id = data.get('group_id')
        driver_id = data.get('driver_id')
        driver_name = data.get('driver_name')

        if not group_id:
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': 'Missing group_id',
            }))
            return

        await self.channel_layer.group_send(
            self.ride_group_name,
            {
                'type': 'ride.declined',
                'ride_id': self.ride_id,
                'group_id': group_id,
                'driver_id': driver_id,
                'driver_name': driver_name,
                'timestamp': timezone.now().isoformat(),
            }
        )

    # Group message handlers (receive from channel layer)

    async def ride_driver_location(self, event):
        """Send driver location update to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'driver_location',
            'lat': event['lat'],
            'lng': event['lng'],
            'bearing': event.get('bearing', 0),
            'timestamp': event.get('timestamp'),
        }))

    async def ride_status_changed(self, event):
        """Send ride status change to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'status_changed',
            'ride_id': event['ride_id'],
            'status': event['status'],
            'timestamp': event.get('timestamp'),
        }))

    async def sos_triggered(self, event):
        """Send SOS emergency alert to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'sos_triggered',
            'alert_id': event.get('alert_id'),
            'lat': event.get('lat'),
            'lng': event.get('lng'),
            'timestamp': event.get('timestamp'),
        }))

    async def ride_declined(self, event):
        """Send ride declined event to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'ride_declined',
            'ride_id': event['ride_id'],
            'group_id': event['group_id'],
            'driver_id': event.get('driver_id'),
            'driver_name': event.get('driver_name'),
            'timestamp': event.get('timestamp'),
        }))

    async def pakyawan_passenger_joined(self, event):
        """Send pakyawan passenger joined event to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'pakyawan.passenger_joined',
            'ride_id': event['ride_id'],
            'group_id': event['group_id'],
            'passenger_id': event['passenger_id'],
            'passenger_name': event['passenger_name'],
            'matched_seats': event['matched_seats'],
            'share_amount': event['share_amount'],
            'timestamp': event['timestamp'],
        }))

    async def start_vote_opened(self, event):
        """Send start vote opened event to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'start_vote_opened',
            'ride_id': event['ride_id'],
            'group_id': event['group_id'],
            'start_vote_id': event['start_vote_id'],
            'timer_seconds': event['timer_seconds'],
            'expires_at': event['expires_at'],
            'timestamp': event['timestamp'],
        }))

    async def start_vote_updated(self, event):
        """Send start vote updated event to WebSocket client."""
        await self.send(text_data=json.dumps({
            'type': 'start_vote_updated',
            'ride_id': event['ride_id'],
            'group_id': event['group_id'],
            'start_vote_id': event['start_vote_id'],
            'passenger_id': event['passenger_id'],
            'passenger_name': event['passenger_name'],
            'choice': event['choice'],
            'timestamp': event['timestamp'],
        }))

    # Database helpers

    @database_sync_to_async
    def get_ride(self):
        try:
            return Ride.objects.get(id=self.ride_id)
        except Ride.DoesNotExist:
            return None

    @database_sync_to_async
    def is_participant(self, ride):
        user = self.scope['user']
        if not user.is_authenticated:
            return False
        # Ride owner (passenger) and assigned driver are participants
        if user == ride.passenger or user == ride.driver:
            return True
        # Pakyawan share-ride group members are also ride participants
        try:
            return ride.pakyawan_group.fare_shares.filter(passenger=user).exists()
        except PakyawanGroup.DoesNotExist:
            return False
