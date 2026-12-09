"""
Backend unit tests for Feature #4: Safety (SOS Bantay emergency alerts).

Tests cover:
- SOSAlert model creation, default status, and resolve()
- TrustedContact model
- SOS alert trigger API endpoint (POST /api/v1/safety/alerts/)
- SOS alert list API endpoint (GET /api/v1/safety/alerts/)
- SOS alert resolve API endpoint (POST /api/v1/safety/alerts/<pk>/resolve/)
- Trusted contacts list/create API endpoints
- Authentication enforcement on all safety endpoints

Following SOLID principles and ACID compliance patterns.
"""
import uuid
from decimal import Decimal
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User, Driver
from rides.models import RideMode, Location, Ride
from safety.models import SOSAlert, TrustedContact


def create_user(phone='+639123456789', full_name='Test User', role='passenger', password='testpass123'):
    """Helper to create a test user."""
    user = User.objects.create_user(
        phone=phone,
        full_name=full_name,
        password=password,
        user_role=role,
        account_status=User.AccountStatus.ACTIVE,
    )
    return user


def create_driver_user(phone='+639123456780', full_name='Test Driver', password='testpass123'):
    """Helper to create a test driver user."""
    user = create_user(phone=phone, full_name=full_name, role='driver', password=password)
    Driver.objects.update_or_create(
        id=user,
        defaults={
            'license_number': f'LIC-{uuid.uuid4().hex[:8].upper()}',
            'accreditation_status': Driver.AccreditationStatus.VERIFIED,
            'is_online': True,
            'current_latitude': Decimal('14.5995'),
            'current_longitude': Decimal('120.9842'),
            'rating': Decimal('4.5'),
            'total_trips': 10,
            'preferred_modes': ['tricycle', 'jeepney'],
            'accepts_pakyawan': True,
        }
    )
    return user


class SOSAlertModelTests(TestCase):
    """Tests for SOSAlert model."""

    def setUp(self):
        self.user = create_user(role='passenger')

    def test_sos_alert_creation(self):
        """Test creating an SOS alert."""
        alert = SOSAlert.objects.create(
            user=self.user,
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
        )
        self.assertEqual(alert.user, self.user)
        self.assertEqual(alert.latitude, Decimal('14.5995'))
        self.assertEqual(alert.longitude, Decimal('120.9842'))
        self.assertEqual(alert.status, SOSAlert.AlertStatus.ACTIVE)
        self.assertIsNone(alert.resolved_at)
        self.assertIsNotNone(alert.id)
        self.assertIsNotNone(alert.created_at)

    def test_sos_alert_default_status_active(self):
        """Test that new SOS alerts default to ACTIVE status."""
        alert = SOSAlert.objects.create(
            user=self.user,
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
        )
        self.assertEqual(alert.status, SOSAlert.AlertStatus.ACTIVE)

    def test_sos_alert_str(self):
        """Test string representation."""
        alert = SOSAlert.objects.create(
            user=self.user,
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
        )
        self.assertIn('SOS Alert', str(alert))
        self.assertIn('active', str(alert))

    def test_resolve_alert(self):
        """Test resolving an SOS alert."""
        alert = SOSAlert.objects.create(
            user=self.user,
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
        )
        alert.resolve()
        alert.refresh_from_db()
        self.assertEqual(alert.status, SOSAlert.AlertStatus.RESOLVED)
        self.assertIsNotNone(alert.resolved_at)


class TrustedContactModelTests(TestCase):
    """Tests for TrustedContact model."""

    def setUp(self):
        self.user = create_user(role='passenger')

    def test_trusted_contact_creation(self):
        """Test creating a trusted contact."""
        contact = TrustedContact.objects.create(
            user=self.user,
            name='Ina Maria',
            phone='+639123456789',
            email='ina@example.com',
        )
        self.assertEqual(contact.user, self.user)
        self.assertEqual(contact.name, 'Ina Maria')
        self.assertEqual(contact.status, TrustedContact.ContactStatus.ACTIVE)
        self.assertIsNotNone(contact.id)

    def test_trusted_contact_str(self):
        """Test string representation."""
        contact = TrustedContact.objects.create(
            user=self.user,
            name='Ina Maria',
            phone='+639123456789',
        )
        self.assertEqual(str(contact), 'Ina Maria (+639123456789)')


class SOSAlertAPITests(TestCase):
    """Tests for SOS alert API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.user = create_user(phone='+639123456789', full_name='Test Passenger', role='passenger')
        self.other_user = create_user(phone='+639123456788', full_name='Other User', role='passenger')
        self.driver_user = create_driver_user(phone='+639123456780', full_name='Test Driver')
        self.mode = RideMode.objects.create(
            mode_code='tricycle',
            mode_name='Tricycle',
            base_fare=Decimal('40.00'),
            per_km_rate=Decimal('15.00'),
            seat_capacity=3,
            is_shared=False,
            booking_fee=Decimal('10.00'),
            is_active=True,
            display_order=1,
        )
        self.pickup_location = Location.objects.create(
            street='Pickup St', barangay='Brgy 1', city='Manila', province='Metro Manila',
            latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
            formatted_address='Pickup St, Brgy 1, Manila, Metro Manila',
        )
        self.dropoff_location = Location.objects.create(
            street='Dropoff St', barangay='Brgy 2', city='Quezon City', province='Metro Manila',
            latitude=Decimal('14.6200'), longitude=Decimal('121.0100'),
            formatted_address='Dropoff St, Brgy 2, Quezon City, Metro Manila',
        )
        self.ride = Ride.objects.create(
            passenger=self.user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
            driver=self.driver_user,
        )
        self.refresh = RefreshToken.for_user(self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.refresh.access_token}')

    def authenticate(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    def test_trigger_sos_alert(self):
        """Test triggering an SOS alert without a ride."""
        url = reverse('safety-sos-alerts')
        data = {
            'latitude': 14.5995,
            'longitude': 120.9842,
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['message'], 'SOS alert triggered.')
        self.assertEqual(response.data['status'], 'active')
        self.assertIn('alert_id', response.data)
        self.assertIn('created_at', response.data)

        alert = SOSAlert.objects.get(id=response.data['alert_id'])
        self.assertEqual(alert.user, self.user)
        self.assertIsNone(alert.ride)
        self.assertEqual(alert.status, SOSAlert.AlertStatus.ACTIVE)

    def test_trigger_sos_alert_with_ride(self):
        """Test triggering an SOS alert linked to a ride."""
        url = reverse('safety-sos-alerts')
        data = {
            'ride': str(self.ride.id),
            'latitude': 14.6200,
            'longitude': 121.0100,
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 201)

        alert = SOSAlert.objects.get(id=response.data['alert_id'])
        self.assertEqual(alert.user, self.user)
        self.assertEqual(alert.ride, self.ride)
        self.assertEqual(alert.latitude, Decimal('14.6200'))
        self.assertEqual(alert.longitude, Decimal('121.0100'))

    def test_trigger_sos_alert_unauthenticated(self):
        """Test triggering an SOS alert without authentication."""
        self.client.credentials()
        url = reverse('safety-sos-alerts')
        data = {'latitude': 14.5995, 'longitude': 120.9842}
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 401)

    def test_trigger_sos_alert_missing_coordinates(self):
        """Test triggering an SOS alert with missing coordinates returns 400."""
        url = reverse('safety-sos-alerts')
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(SOSAlert.objects.count(), 0)

    def test_sos_alert_list(self):
        """Test listing the authenticated user's SOS alerts."""
        SOSAlert.objects.create(
            user=self.user, latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
            status=SOSAlert.AlertStatus.ACTIVE,
        )
        resolved = SOSAlert.objects.create(
            user=self.user, latitude=Decimal('14.6000'), longitude=Decimal('120.9900'),
            status=SOSAlert.AlertStatus.RESOLVED,
        )
        # Other user's alert should not appear
        SOSAlert.objects.create(
            user=self.other_user, latitude=Decimal('14.6100'), longitude=Decimal('121.0000'),
            status=SOSAlert.AlertStatus.ACTIVE,
        )

        url = reverse('safety-sos-alerts')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['alerts']), 2)
        # Ordered by -created_at: resolved (created second) comes first
        alert_ids = [a['id'] for a in response.data['alerts']]
        self.assertEqual(alert_ids[0], str(resolved.id))
        self.assertEqual(alert_ids[1], str(SOSAlert.objects.get(user=self.user, status=SOSAlert.AlertStatus.ACTIVE).id))

    def test_sos_alert_list_unauthenticated(self):
        """Test listing SOS alerts without authentication returns 401."""
        self.client.credentials()
        url = reverse('safety-sos-alerts')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 401)

    def test_resolve_sos_alert(self):
        """Test resolving an SOS alert via the API."""
        alert = SOSAlert.objects.create(
            user=self.user, latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
        )
        url = reverse('safety-sos-resolve', kwargs={'pk': alert.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'SOS alert resolved.')
        self.assertEqual(response.data['status'], 'resolved')

        alert.refresh_from_db()
        self.assertEqual(alert.status, SOSAlert.AlertStatus.RESOLVED)
        self.assertIsNotNone(alert.resolved_at)

    def test_resolve_sos_alert_not_owner(self):
        """Test resolving another user's SOS alert returns 404."""
        alert = SOSAlert.objects.create(
            user=self.other_user, latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
        )
        url = reverse('safety-sos-resolve', kwargs={'pk': alert.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 404)

    def test_resolve_sos_alert_not_found(self):
        """Test resolving a non-existent SOS alert returns 404."""
        url = reverse('safety-sos-resolve', kwargs={'pk': uuid.uuid4()})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 404)


class TrustedContactAPITests(TestCase):
    """Tests for trusted contacts API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.user = create_user(role='passenger')
        self.other_user = create_user(phone='+639123456788', full_name='Other User', role='passenger')
        self.refresh = RefreshToken.for_user(self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.refresh.access_token}')

    def test_list_trusted_contacts(self):
        """Test listing the authenticated user's active trusted contacts."""
        TrustedContact.objects.create(
            user=self.user, name='Ina Maria', phone='+639123456789',
            status=TrustedContact.ContactStatus.ACTIVE,
        )
        TrustedContact.objects.create(
            user=self.user, name='Tito Jose', phone='+639123456788',
            status=TrustedContact.ContactStatus.INACTIVE,
        )
        # Other user's contact should not appear
        TrustedContact.objects.create(
            user=self.other_user, name='Stranger', phone='+639123456777',
            status=TrustedContact.ContactStatus.ACTIVE,
        )

        url = reverse('safety-trusted-contacts')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['trusted_contacts']), 1)
        self.assertEqual(response.data['trusted_contacts'][0]['name'], 'Ina Maria')

    def test_create_trusted_contact(self):
        """Test creating a trusted contact."""
        url = reverse('safety-trusted-contacts')
        data = {
            'name': 'Ina Maria',
            'phone': '+639123456789',
            'email': 'ina@example.com',
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['name'], 'Ina Maria')
        self.assertEqual(response.data['phone'], '+639123456789')

        contact = TrustedContact.objects.get(id=response.data['id'])
        self.assertEqual(contact.user, self.user)
        self.assertEqual(contact.status, TrustedContact.ContactStatus.ACTIVE)

    def test_create_trusted_contact_unauthenticated(self):
        """Test creating a trusted contact without authentication returns 401."""
        self.client.credentials()
        url = reverse('safety-trusted-contacts')
        response = self.client.post(url, {'name': 'X', 'phone': '+639123456789'}, format='json')
        self.assertEqual(response.status_code, 401)
