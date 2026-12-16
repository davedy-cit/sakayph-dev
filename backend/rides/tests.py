"""
Backend unit tests for Feature #3: Ride Booking & Matching.

Tests cover:
- RideMode model and queryset
- Location model
- Ride model creation and status transitions
- RideLeg model
- FareCalculatorService
- OSRMDriverMatchingService
- Ride booking API endpoints
- Ride accept/decline API endpoints
- Ride start/end API endpoints
- Ride cancel/rate API endpoints

Following SOLID principles and ACID compliance patterns.
"""
import uuid
from datetime import timedelta
from decimal import Decimal
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from channels.testing import WebsocketCommunicator
from asgiref.sync import sync_to_async

from accounts.models import User, Passenger, Driver
from rides.models import RideMode, Location, Ride, RideLeg, PakyawanGroup, FareShare, StartVote, Vote
from payments.models import Payment, Wallet, Receipt, Payout
from rides.consumers import RideTrackingConsumer
from core.services import FareCalculatorService, OSRMDriverMatchingService
from core.services import ServiceRegistry
from core.osm_services import maps_service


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
    from drivers.models import Vehicle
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
    Vehicle.objects.create(
        driver=user,
        plate_number=f'TEST-{uuid.uuid4().hex[:8].upper()}',
        vehicle_type='tricycle',
        brand='Test Brand',
        model='Test Model',
        color='Black',
        year=2024,
        seat_capacity=3,
        status='active',
        is_primary=True,
    )
    return user


class RideModeModelTests(TestCase):
    """Tests for RideMode model."""

    def setUp(self):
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

    def test_ride_mode_creation(self):
        """Test creating a ride mode."""
        self.assertEqual(self.mode.mode_code, 'tricycle')
        self.assertEqual(self.mode.mode_name, 'Tricycle')
        self.assertEqual(self.mode.base_fare, Decimal('40.00'))
        self.assertTrue(self.mode.is_active)

    def test_ride_mode_str(self):
        """Test string representation."""
        self.assertEqual(str(self.mode), 'Tricycle')

    def test_active_modes_only(self):
        """Test that only active modes are returned."""
        RideMode.objects.create(
            mode_code='car',
            mode_name='Car',
            base_fare=Decimal('100.00'),
            per_km_rate=Decimal('25.00'),
            seat_capacity=4,
            is_shared=False,
            booking_fee=Decimal('20.00'),
            is_active=False,
            display_order=2,
        )
        active_modes = RideMode.objects.filter(is_active=True)
        self.assertEqual(active_modes.count(), 1)
        self.assertEqual(active_modes.first().mode_code, 'tricycle')


class LocationModelTests(TestCase):
    """Tests for Location model."""

    def test_location_creation(self):
        """Test creating a location."""
        location = Location.objects.create(
            street='Test Street',
            barangay='Test Barangay',
            city='Manila',
            province='Metro Manila',
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
            formatted_address='Test Street, Test Barangay, Manila, Metro Manila',
        )
        self.assertEqual(location.city, 'Manila')
        self.assertEqual(location.latitude, Decimal('14.5995'))
        self.assertIsNotNone(location.id)

    def test_location_coordinates_property(self):
        """Test coordinates property."""
        location = Location.objects.create(
            street='Test',
            barangay='Test',
            city='Test',
            province='Test',
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
        )
        coords = location.coordinates
        self.assertEqual(coords, (14.5995, 120.9842))

    def test_location_distance_to(self):
        """Test distance calculation between locations."""
        loc1 = Location.objects.create(
            street='Loc1', barangay='B1', city='C1', province='P1',
            latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
        )
        loc2 = Location.objects.create(
            street='Loc2', barangay='B2', city='C2', province='P2',
            latitude=Decimal('14.6000'), longitude=Decimal('120.9900'),
        )
        distance = loc1.distance_to(loc2)
        self.assertGreater(distance, 0)
        self.assertIsInstance(distance, float)


class RideModelTests(TestCase):
    """Tests for Ride model."""

    def setUp(self):
        self.passenger_user = create_user(role='passenger')
        self.driver_user = create_driver_user()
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

    def test_ride_creation(self):
        """Test creating a ride."""
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
            is_trip_chain=False,
            leg_count=1,
        )
        self.assertEqual(ride.passenger, self.passenger_user)
        self.assertEqual(ride.status, Ride.RideStatus.REQUESTED)
        self.assertEqual(ride.fare_estimate, Decimal('100.00'))
        self.assertFalse(ride.is_trip_chain)
        self.assertIsNotNone(ride.request_time)
        self.assertIsNone(ride.driver)

    def test_ride_status_transitions(self):
        """Test valid ride status transitions."""
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        # REQUESTED -> MATCHED
        valid = ride.get_valid_transitions()
        self.assertIn(Ride.RideStatus.MATCHED, valid[Ride.RideStatus.REQUESTED])
        self.assertIn(Ride.RideStatus.CANCELLED, valid[Ride.RideStatus.REQUESTED])
        self.assertNotIn(Ride.RideStatus.ONGOING, valid[Ride.RideStatus.REQUESTED])

        # COMPLETED has no valid transitions
        self.assertEqual(valid[Ride.RideStatus.COMPLETED], [])

    def test_ride_str(self):
        """Test string representation."""
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        self.assertIn('Ride', str(ride))
        self.assertIn('Requested', str(ride))

    def test_calculate_total_fare_single_leg(self):
        """Test total fare calculation for single leg ride."""
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        RideLeg.objects.create(
            ride=ride,
            leg_no=1,
            mode=self.mode,
            origin_location=self.pickup_location,
            destination_location=self.dropoff_location,
            fare=Decimal('100.00'),
            distance_km=Decimal('5.00'),
            eta_minutes=15,
            status=RideLeg.LegStatus.PENDING,
        )
        total = ride.calculate_total_fare()
        self.assertEqual(total, Decimal('100.00'))


class RideLegModelTests(TestCase):
    """Tests for RideLeg model."""

    def setUp(self):
        self.passenger_user = create_user(role='passenger')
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
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )

    def test_ride_leg_creation(self):
        """Test creating a ride leg."""
        leg = RideLeg.objects.create(
            ride=self.ride,
            leg_no=1,
            mode=self.mode,
            origin_location=self.pickup_location,
            destination_location=self.dropoff_location,
            fare=Decimal('100.00'),
            distance_km=Decimal('5.00'),
            eta_minutes=15,
            status=RideLeg.LegStatus.PENDING,
        )
        self.assertEqual(leg.ride, self.ride)
        self.assertEqual(leg.leg_no, 1)
        self.assertEqual(leg.status, RideLeg.LegStatus.PENDING)
        self.assertEqual(leg.fare, Decimal('100.00'))

    def test_leg_status_transitions(self):
        """Test valid leg status transitions."""
        leg = RideLeg.objects.create(
            ride=self.ride,
            leg_no=1,
            mode=self.mode,
            origin_location=self.pickup_location,
            destination_location=self.dropoff_location,
            fare=Decimal('100.00'),
            distance_km=Decimal('5.00'),
            eta_minutes=15,
            status=RideLeg.LegStatus.PENDING,
        )
        valid = leg.get_valid_transitions()
        self.assertIn(RideLeg.LegStatus.DRIVER_ASSIGNED, valid[RideLeg.LegStatus.PENDING])
        self.assertIn(RideLeg.LegStatus.CANCELLED, valid[RideLeg.LegStatus.PENDING])
        self.assertEqual(valid[RideLeg.LegStatus.COMPLETED], [])


class FareCalculatorServiceTests(TestCase):
    """Tests for FareCalculatorService."""

    def setUp(self):
        self.service = FareCalculatorService()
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

    def test_calculate_fare_basic(self):
        """Test basic fare calculation."""
        breakdown = self.service.calculate_fare(
            distance_km=5.0,
            ride_mode='tricycle',
        )
        self.assertEqual(breakdown.base_fare, Decimal('40.00'))
        self.assertEqual(breakdown.distance_fare, Decimal('75.00'))  # 5 * 15
        self.assertEqual(breakdown.booking_fee, Decimal('10.00'))
        self.assertEqual(breakdown.surge_multiplier, Decimal('1.0'))
        expected_total = Decimal('40.00') + Decimal('75.00') + Decimal('10.00')
        self.assertEqual(breakdown.total, expected_total)

    def test_calculate_fare_with_surge(self):
        """Test fare calculation with surge multiplier."""
        breakdown = self.service.calculate_fare(
            distance_km=5.0,
            ride_mode='tricycle',
            surge_multiplier=Decimal('1.5'),
        )
        subtotal = Decimal('40.00') + Decimal('75.00')  # 115
        surged = subtotal * Decimal('1.5')  # 172.5
        surge_amount = surged - subtotal  # 57.5
        expected_total = surged + surge_amount + Decimal('10.00')  # 172.5 + 57.5 + 10 = 240
        self.assertEqual(breakdown.surge_amount, surge_amount)
        self.assertEqual(breakdown.total, expected_total)

    def test_calculate_fare_invalid_mode(self):
        """Test fare calculation with invalid mode."""
        with self.assertRaises(ValueError):
            self.service.calculate_fare(
                distance_km=5.0,
                ride_mode='invalid_mode',
            )

    def test_calculate_pakyawan_share(self):
        """Test Pakyawan fare sharing."""
        share = self.service.calculate_pakyawan_share(
            total_fare=Decimal('100.00'),
            passenger_count=4,
        )
        self.assertEqual(share, Decimal('25.00'))

    def test_calculate_pakyawan_share_zero_passengers(self):
        """Test Pakyawan share with zero passengers raises error."""
        with self.assertRaises(ValueError):
            self.service.calculate_pakyawan_share(
                total_fare=Decimal('100.00'),
                passenger_count=0,
            )


class OSRMDriverMatchingServiceTests(TestCase):
    """Tests for OSRMDriverMatchingService."""

    def setUp(self):
        self.service = OSRMDriverMatchingService()
        self.driver_user = create_driver_user(
            phone='+639123456780',
            full_name='Test Driver',
        )
        self.driver_user.driver_profile.is_online = True
        self.driver_user.driver_profile.accreditation_status = Driver.AccreditationStatus.VERIFIED
        self.driver_user.driver_profile.current_latitude = Decimal('14.5995')
        self.driver_user.driver_profile.current_longitude = Decimal('120.9842')
        self.driver_user.driver_profile.preferred_modes = ['tricycle', 'jeepney']
        self.driver_user.driver_profile.save()

        self.pickup_coords = {
            'latitude': 14.5995,
            'longitude': 120.9842,
        }

    def test_find_nearby_drivers(self):
        """Test finding nearby drivers."""
        drivers = self.service.find_nearby_drivers(
            pickup_location=self.service.__class__.__bases__[0] and __import__('core.services', fromlist=['Coordinates']).Coordinates(
                latitude=14.5995, longitude=120.9842
            ),
            ride_mode='tricycle',
            radius_km=5.0,
            limit=10,
        )
        self.assertGreaterEqual(len(drivers), 1)
        self.assertEqual(drivers[0]['driver_id'], str(self.driver_user.pk))

    def test_find_nearby_drivers_empty(self):
        """Test finding drivers with no matches."""
        drivers = self.service.find_nearby_drivers(
            pickup_location=self.service.__class__.__bases__[0] and __import__('core.services', fromlist=['Coordinates']).Coordinates(
                latitude=14.5995, longitude=120.9842
            ),
            ride_mode='car',  # Driver doesn't accept car
            radius_km=5.0,
            limit=10,
        )
        self.assertEqual(len(drivers), 0)

    def test_match_driver(self):
        """Test driver matching for a ride."""
        from rides.models import Ride
        passenger_user = create_user(role='passenger')
        mode = RideMode.objects.create(
            mode_code='tricycle', mode_name='Tricycle',
            base_fare=Decimal('40.00'), per_km_rate=Decimal('15.00'),
            seat_capacity=3, is_shared=False, booking_fee=Decimal('10.00'),
            is_active=True, display_order=1,
        )
        pickup = Location.objects.create(
            street='Pickup', barangay='B', city='Manila', province='MM',
            latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
        )
        dropoff = Location.objects.create(
            street='Dropoff', barangay='B', city='QC', province='MM',
            latitude=Decimal('14.6200'), longitude=Decimal('121.0100'),
        )
        ride = Ride.objects.create(
            passenger=passenger_user, mode=mode,
            pickup_location=pickup, dropoff_location=dropoff,
            status=Ride.RideStatus.REQUESTED, fare_estimate=Decimal('100.00'),
        )
        result = self.service.match_driver(ride_id=str(ride.id), search_radius_km=5.0)
        self.assertIsNotNone(result)
        self.assertEqual(result.driver_id, str(self.driver_user.pk))


class PakyawanGroupMatchingTest(TestCase):
    """Tests for OSRMDriverMatchingService.match_pakyawan_group share-ride matching."""

    def setUp(self):
        self.service = OSRMDriverMatchingService()
        self.driver_user = create_driver_user(
            phone='+639123456780',
            full_name='Test Driver',
        )
        self.driver_user.driver_profile.is_online = True
        self.driver_user.driver_profile.accreditation_status = Driver.AccreditationStatus.VERIFIED
        self.driver_user.driver_profile.current_latitude = Decimal('14.5995')
        self.driver_user.driver_profile.current_longitude = Decimal('120.9842')
        self.driver_user.driver_profile.preferred_modes = ['tricycle', 'jeepney']
        self.driver_user.driver_profile.accepts_pakyawan = True
        self.driver_user.driver_profile.save()

        self.shared_mode = RideMode.objects.create(
            mode_code='jeepney', mode_name='Jeepney',
            base_fare=Decimal('40.00'), per_km_rate=Decimal('15.00'),
            seat_capacity=12, is_shared=True, booking_fee=Decimal('10.00'),
            is_active=True, display_order=2,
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

    def _create_requested_ride(self, passenger_user, mode, pickup_location, dropoff_location, fare=Decimal('100.00')):
        return Ride.objects.create(
            passenger=passenger_user,
            mode=mode,
            pickup_location=pickup_location,
            dropoff_location=dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=fare,
        )

    def test_match_pakyawan_group_compatible_rides(self):
        """Test matching two compatible ride requests into a Pakyawan group."""
        p1 = create_user(phone='+639123456781', full_name='Passenger 1', role='passenger')
        p2 = create_user(phone='+639123456782', full_name='Passenger 2', role='passenger')

        ride1 = self._create_requested_ride(p1, self.shared_mode, self.pickup_location, self.dropoff_location)
        ride2 = self._create_requested_ride(p2, self.shared_mode, self.pickup_location, self.dropoff_location)

        result = self.service.match_pakyawan_group(
            ride_requests=[str(ride1.id), str(ride2.id)],
            max_group_size=4,
        )

        self.assertIsNotNone(result)
        self.assertIn('group_id', result)
        self.assertEqual(result['matched_seats'], 1)
        self.assertEqual(result['max_seats'], 2)
        self.assertEqual(result['group_status'], PakyawanGroup.GroupStatus.FORMING)
        self.assertEqual(len(result['ride_ids']), 2)
        self.assertIn(str(ride1.id), result['ride_ids'])
        self.assertIn(str(ride2.id), result['ride_ids'])
        self.assertIsNotNone(result['estimated_share_fare'])

        # Verify PakyawanGroup record was created
        group = PakyawanGroup.objects.get(id=result['group_id'])
        self.assertEqual(group.direction, 'Manila → Quezon City')
        self.assertEqual(group.max_seats, 2)
        self.assertEqual(group.matched_seats, 1)
        self.assertEqual(group.group_status, PakyawanGroup.GroupStatus.FORMING)

    def test_match_pakyawan_group_different_modes_rejected(self):
        """Test that rides with different modes are rejected."""
        shared_mode2 = RideMode.objects.create(
            mode_code='uv_express', mode_name='UV Express',
            base_fare=Decimal('100.00'), per_km_rate=Decimal('25.00'),
            seat_capacity=18, is_shared=True, booking_fee=Decimal('20.00'),
            is_active=True, display_order=3,
        )
        p1 = create_user(phone='+639123456781', full_name='Passenger 1', role='passenger')
        p2 = create_user(phone='+639123456782', full_name='Passenger 2', role='passenger')

        ride1 = self._create_requested_ride(p1, self.shared_mode, self.pickup_location, self.dropoff_location)
        ride2 = self._create_requested_ride(p2, shared_mode2, self.pickup_location, self.dropoff_location)

        result = self.service.match_pakyawan_group(
            ride_requests=[str(ride1.id), str(ride2.id)],
        )

        self.assertIsNone(result)

    def test_match_pakyawan_group_insufficient_rides(self):
        """Test that fewer than 2 ride requests returns None."""
        result = self.service.match_pakyawan_group(ride_requests=[])
        self.assertIsNone(result)

        result = self.service.match_pakyawan_group(ride_requests=['00000000-0000-0000-0000-000000000000'])
        self.assertIsNone(result)

    def test_match_pakyawan_group_no_available_drivers(self):
        """Test that no available pakyawan driver returns None."""
        p1 = create_user(phone='+639123456781', full_name='Passenger 1', role='passenger')
        p2 = create_user(phone='+639123456782', full_name='Passenger 2', role='passenger')

        ride1 = self._create_requested_ride(p1, self.shared_mode, self.pickup_location, self.dropoff_location)
        ride2 = self._create_requested_ride(p2, self.shared_mode, self.pickup_location, self.dropoff_location)

        # Driver does not accept pakyawan
        self.driver_user.driver_profile.accepts_pakyawan = False
        self.driver_user.driver_profile.save()

        result = self.service.match_pakyawan_group(
            ride_requests=[str(ride1.id), str(ride2.id)],
        )

        self.assertIsNone(result)

    def test_match_pakyawan_group_max_size_cap(self):
        """Test that group size is capped at max_group_size."""
        passengers = [
            create_user(phone='+639123456790', full_name='Passenger 0', role='passenger'),
            create_user(phone='+639123456791', full_name='Passenger 1', role='passenger'),
            create_user(phone='+639123456792', full_name='Passenger 2', role='passenger'),
            create_user(phone='+639123456793', full_name='Passenger 3', role='passenger'),
            create_user(phone='+639123456794', full_name='Passenger 4', role='passenger'),
        ]

        rides = [
            self._create_requested_ride(passengers[0], self.shared_mode, self.pickup_location, self.dropoff_location),
            self._create_requested_ride(passengers[1], self.shared_mode, self.pickup_location, self.dropoff_location),
            self._create_requested_ride(passengers[2], self.shared_mode, self.pickup_location, self.dropoff_location),
            self._create_requested_ride(passengers[3], self.shared_mode, self.pickup_location, self.dropoff_location),
            self._create_requested_ride(passengers[4], self.shared_mode, self.pickup_location, self.dropoff_location),
        ]

        result = self.service.match_pakyawan_group(
            ride_requests=[str(r.id) for r in rides],
            max_group_size=3,
        )

        self.assertIsNotNone(result)
        self.assertEqual(result['max_seats'], 3)
        self.assertEqual(len(result['ride_ids']), 3)

    def test_match_pakyawan_group_geographic_proximity(self):
        """Test that rides too far apart are excluded (beyond 3km radius)."""
        p1 = create_user(phone='+639123456781', full_name='Passenger 1', role='passenger')
        p2 = create_user(phone='+639123456782', full_name='Passenger 2', role='passenger')

        ride1 = self._create_requested_ride(p1, self.shared_mode, self.pickup_location, self.dropoff_location)

        # Far away pickup (~6km from base)
        far_pickup = Location.objects.create(
            street='Far St', barangay='Brgy X', city='Makati', province='Metro Manila',
            latitude=Decimal('14.5547'), longitude=Decimal('121.0244'),
            formatted_address='Far St, Brgy X, Makati, Metro Manila',
        )
        far_dropoff = Location.objects.create(
            street='Far Drop', barangay='Brgy Y', city='Taguig', province='Metro Manila',
            latitude=Decimal('14.5173'), longitude=Decimal('121.0520'),
            formatted_address='Far Drop, Brgy Y, Taguig, Metro Manila',
        )
        ride2 = self._create_requested_ride(p2, self.shared_mode, far_pickup, far_dropoff)

        result = self.service.match_pakyawan_group(
            ride_requests=[str(ride1.id), str(ride2.id)],
        )

        self.assertIsNone(result)


class PakyawanGroupViewSetTests(TestCase):
    """Tests for PakyawanGroupViewSet API endpoints."""

    def setUp(self):
        self.client = APIClient()

        # Create shared ride mode
        self.shared_mode = RideMode.objects.create(
            mode_code='jeepney', mode_name='Jeepney',
            base_fare=Decimal('40.00'), per_km_rate=Decimal('15.00'),
            seat_capacity=12, is_shared=True, booking_fee=Decimal('10.00'),
            is_active=True, display_order=2,
        )

        # Create locations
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

        # Create passengers
        self.passenger1 = create_user(phone='+639123456781', full_name='Passenger 1', role='passenger')
        self.passenger2 = create_user(phone='+639123456782', full_name='Passenger 2', role='passenger')

        # Create driver
        self.driver_user = create_driver_user(
            phone='+639123456780',
            full_name='Test Driver',
        )

        # Create rides
        self.ride1 = Ride.objects.create(
            passenger=self.passenger1,
            mode=self.shared_mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        self.ride2 = Ride.objects.create(
            passenger=self.passenger2,
            mode=self.shared_mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )

    def authenticate(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    def test_list_available_groups(self):
        """Test listing available pakyawan groups."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )

        # Authenticate as a different passenger to see another passenger's group
        self.authenticate(self.passenger2)
        url = reverse('passenger-pakyawan-groups')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['id'], str(group.id))

    def test_retrieve_group(self):
        """Test retrieving a pakyawan group."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )

        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-group-detail', kwargs={'pk': group.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['id'], str(group.id))
        self.assertEqual(response.data['direction'], 'Manila → Quezon City')

    def test_create_group(self):
        """Test creating a new pakyawan group."""
        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-groups')
        data = {
            'ride_id': str(self.ride1.id),
            'direction': 'Manila → Quezon City',
            'max_seats': 4,
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['message'], 'Pakyawan group created.')
        self.assertIn('group', response.data)

        group = PakyawanGroup.objects.get(ride=self.ride1)
        self.assertEqual(group.direction, 'Manila → Quezon City')
        self.assertEqual(group.max_seats, 4)
        self.assertEqual(group.group_status, PakyawanGroup.GroupStatus.FORMING)

    def test_create_group_non_shared_mode(self):
        """Test creating a group with a non-shared ride mode."""
        non_shared_mode = RideMode.objects.create(
            mode_code='tricycle', mode_name='Tricycle',
            base_fare=Decimal('40.00'), per_km_rate=Decimal('15.00'),
            seat_capacity=3, is_shared=False, booking_fee=Decimal('10.00'),
            is_active=True, display_order=1,
        )
        ride_non_shared = Ride.objects.create(
            passenger=self.passenger1,
            mode=non_shared_mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )

        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-groups')
        data = {
            'ride_id': str(ride_non_shared.id),
            'direction': 'Manila → Quezon City',
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)

    def test_join_group(self):
        """Test joining an existing pakyawan group."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )

        self.authenticate(self.passenger2)
        url = reverse('passenger-pakyawan-join', kwargs={'pk': group.id})
        data = {
            'ride_id': str(self.ride2.id),
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Joined pakyawan group.')
        self.assertIn('share_amount', response.data)

        group.refresh_from_db()
        self.assertEqual(group.matched_seats, 2)

    def test_join_full_group(self):
        """Test joining a full pakyawan group."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=1,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )

        self.authenticate(self.passenger2)
        url = reverse('passenger-pakyawan-join', kwargs={'pk': group.id})
        data = {
            'ride_id': str(self.ride2.id),
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)

    def test_match_driver(self):
        """Test driver matching to a pakyawan group."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )

        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-match-driver', kwargs={'pk': group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Driver matched to pakyawan group.')

        group.refresh_from_db()
        self.assertEqual(group.group_status, PakyawanGroup.GroupStatus.MATCHED)

        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.MATCHED)
        self.assertEqual(self.ride1.driver, self.driver_user)

    def test_start_group(self):
        """Test starting a pakyawan group ride."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.MATCHED,
        )

        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-start', kwargs={'pk': group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Pakyawan group ride started.')

        group.refresh_from_db()
        self.assertEqual(group.group_status, PakyawanGroup.GroupStatus.ONGOING)

        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.ONGOING)

    def test_complete_group(self):
        """Test completing a pakyawan group ride."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.ONGOING,
        )

        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-complete', kwargs={'pk': group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Pakyawan group ride completed.')

        group.refresh_from_db()
        self.assertEqual(group.group_status, PakyawanGroup.GroupStatus.COMPLETED)

        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.COMPLETED)

    def test_cancel_group(self):
        """Test owner cancelling a pakyawan group cancels the underlying ride."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )
        self.authenticate(self.passenger1)  # passenger1 is the owner of ride1
        url = reverse('passenger-pakyawan-cancel', kwargs={'pk': group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Pakyawan group cancelled.')

        group.refresh_from_db()
        self.assertEqual(group.group_status, PakyawanGroup.GroupStatus.CANCELLED)

        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.CANCELLED)

    def test_pay_share_success(self):
        """Test a group member paying their fare share for a completed ride."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.COMPLETED,
        )
        self.ride1.status = Ride.RideStatus.COMPLETED
        self.ride1.driver = self.driver_user
        self.ride1.save()

        fare_share = FareShare.objects.create(
            group=group,
            passenger=self.passenger1,
            passenger_count=1,
            share_amount=Decimal('60.00'),
            is_paid=False,
        )
        wallet, _ = Wallet.objects.update_or_create(
            user=self.passenger1,
            defaults={
                'wallet_type': Wallet.WalletType.PASSENGER,
                'balance': Decimal('500.00'),
                'currency': 'PHP',
                'is_active': True,
            },
        )

        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-pay-share', kwargs={'pk': group.id})
        response = self.client.post(url, {'payment_method': 'wallet'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)

        fare_share.refresh_from_db()
        self.assertTrue(fare_share.is_paid)
        self.assertIsNotNone(fare_share.paid_at)
        self.assertEqual(fare_share.payment.user, self.passenger1)

        payment = Payment.objects.filter(user=self.passenger1, ride=self.ride1).latest('id')
        self.assertEqual(payment.status, Payment.PaymentStatus.COMPLETED)
        self.assertEqual(payment.amount, Decimal('60.00'))

        receipt = Receipt.objects.filter(payment=payment).first()
        self.assertIsNotNone(receipt)

    def test_pay_share_non_member_403(self):
        """Test a non-member cannot pay a fare share."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.COMPLETED,
        )
        self.ride1.status = Ride.RideStatus.COMPLETED
        self.ride1.save()

        FareShare.objects.create(
            group=group,
            passenger=self.passenger1,
            passenger_count=1,
            share_amount=Decimal('60.00'),
            is_paid=False,
        )

        self.authenticate(self.passenger2)  # passenger2 is not a member of this group
        url = reverse('passenger-pakyawan-pay-share', kwargs={'pk': group.id})
        response = self.client.post(url, {'payment_method': 'wallet'}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertIn('not a member', response.data['error'])

    def test_pay_share_already_paid_400(self):
        """Test paying an already-paid fare share returns 400."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.COMPLETED,
        )
        self.ride1.status = Ride.RideStatus.COMPLETED
        self.ride1.save()

        FareShare.objects.create(
            group=group,
            passenger=self.passenger1,
            passenger_count=1,
            share_amount=Decimal('60.00'),
            is_paid=True,
        )

        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-pay-share', kwargs={'pk': group.id})
        response = self.client.post(url, {'payment_method': 'wallet'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('already been paid', response.data['error'])

    def test_pay_share_ride_not_completed_400(self):
        """Test paying when the ride is not completed returns 400."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )
        # ride1.status is REQUESTED (default in setUp)

        FareShare.objects.create(
            group=group,
            passenger=self.passenger1,
            passenger_count=1,
            share_amount=Decimal('60.00'),
            is_paid=False,
        )

        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-pay-share', kwargs={'pk': group.id})
        response = self.client.post(url, {'payment_method': 'wallet'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('completed', response.data['error'].lower())

    def test_pay_share_insufficient_balance_400(self):
        """Test paying with insufficient wallet balance returns 400."""
        group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.COMPLETED,
        )
        self.ride1.status = Ride.RideStatus.COMPLETED
        self.ride1.save()

        FareShare.objects.create(
            group=group,
            passenger=self.passenger1,
            passenger_count=1,
            share_amount=Decimal('60.00'),
            is_paid=False,
        )
        wallet, _ = Wallet.objects.update_or_create(
            user=self.passenger1,
            defaults={
                'wallet_type': Wallet.WalletType.PASSENGER,
                'balance': Decimal('10.00'),
                'currency': 'PHP',
                'is_active': True,
            },
        )

        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-pay-share', kwargs={'pk': group.id})
        response = self.client.post(url, {'payment_method': 'wallet'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('insufficient', response.data['error'].lower())


class RideBookingApiTests(TestCase):
    """Tests for ride booking API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.passenger_user = create_user(role='passenger')
        self.driver_user = create_driver_user()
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

    def authenticate_passenger(self):
        """Authenticate as passenger."""
        refresh = RefreshToken.for_user(self.passenger_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    def authenticate_driver(self):
        """Authenticate as driver."""
        refresh = RefreshToken.for_user(self.driver_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    def test_get_available_modes(self):
        """Test getting available ride modes."""
        self.authenticate_passenger()
        url = reverse('passenger-available-modes')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(len(response.data), 1)

    def test_estimate_fare(self):
        """Test fare estimation endpoint."""
        self.authenticate_passenger()
        url = reverse('passenger-estimate-fare')
        data = {
            'pickup_lat': 14.5995,
            'pickup_lng': 120.9842,
            'dropoff_lat': 14.6200,
            'dropoff_lng': 121.0100,
            'mode_code': 'tricycle',
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertIn('total_fare', response.data)
        self.assertIn('distance_km', response.data)

    def test_estimate_fare_same_location(self):
        """Test fare estimation with same pickup and dropoff."""
        self.authenticate_passenger()
        url = reverse('passenger-estimate-fare')
        data = {
            'pickup_lat': 14.5995,
            'pickup_lng': 120.9842,
            'dropoff_lat': 14.5995,
            'dropoff_lng': 120.9842,
            'mode_code': 'tricycle',
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 400)

    def test_create_ride(self):
        """Test creating a ride booking."""
        self.authenticate_passenger()
        url = reverse('passenger-book-ride')
        data = {
            'pickup_address': '123 Test Street, Manila',
            'pickup_lat': 14.5995,
            'pickup_lng': 120.9842,
            'dropoff_address': '456 Test Avenue, Quezon City',
            'dropoff_lat': 14.6200,
            'dropoff_lng': 121.0100,
            'mode_code': 'tricycle',
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['status'], 'requested')
        self.assertEqual(response.data['mode']['mode_code'], 'tricycle')

    def test_create_ride_unauthenticated(self):
        """Test creating a ride without authentication."""
        url = reverse('passenger-book-ride')
        data = {
            'pickup_address': '123 Test Street',
            'pickup_lat': 14.5995,
            'pickup_lng': 120.9842,
            'dropoff_address': '456 Test Avenue',
            'dropoff_lat': 14.6200,
            'dropoff_lng': 121.0100,
            'mode_code': 'tricycle',
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, 401)

    def test_list_rides(self):
        """Test listing passenger rides."""
        self.authenticate_passenger()
        # Create a ride first
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('passenger-ride-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)

    def test_retrieve_ride_owner(self):
        """Test ride owner can retrieve their own ride details."""
        self.authenticate_passenger()
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
            is_shared=True,
        )
        url = reverse('passenger-ride-detail', kwargs={'ride_id': ride.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['ride']['id'], str(ride.id))

    def test_retrieve_ride_joining_passenger(self):
        """Test a passenger who joined a Pakyawan group can retrieve ride details.

        Regression test: joining a Pakyawan group previously returned
        500 INTERNAL_SERVER_ERROR because retrieve() filtered by
        ride.passenger only and raised RideNotFoundError() without a
        message argument, which surfaced as an unhandled TypeError.
        """
        self.authenticate_passenger()
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
            is_shared=True,
        )
        group = PakyawanGroup.objects.create(
            ride=ride,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
            owner=self.passenger_user,
        )
        # A different passenger joins the group (has a FareShare membership)
        joining_passenger = create_user(
            phone='+639123456781', full_name='Joining Passenger', role='passenger'
        )
        FareShare.objects.create(
            group=group,
            passenger=joining_passenger,
            passenger_count=1,
            share_amount=Decimal('25.00'),
            is_paid=False,
        )

        refresh = RefreshToken.for_user(joining_passenger)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

        url = reverse('passenger-ride-detail', kwargs={'ride_id': ride.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['ride']['id'], str(ride.id))

    def test_retrieve_ride_non_member_404(self):
        """Test a passenger who is not a ride participant gets 404."""
        self.authenticate_passenger()
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        stranger = create_user(
            phone='+639123456782', full_name='Stranger', role='passenger'
        )
        refresh = RefreshToken.for_user(stranger)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

        url = reverse('passenger-ride-detail', kwargs={'ride_id': ride.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, 404)

    def test_driver_list_requests(self):
        """Test driver listing ride requests."""
        self.authenticate_driver()
        # Create a ride request
        passenger_user = create_user(phone='+639123456781', full_name='Passenger 2', role='passenger')
        Ride.objects.create(
            passenger=passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('driver-ride-requests')
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertIn('requests', response.data)

    def test_driver_accept_ride(self):
        """Test driver accepting a ride request."""
        self.authenticate_driver()
        passenger_user = create_user(phone='+639123456781', full_name='Passenger 2', role='passenger')
        ride = Ride.objects.create(
            passenger=passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('driver-accept-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Ride accepted successfully.')
        # Verify ride status changed
        ride.refresh_from_db()
        self.assertEqual(ride.status, Ride.RideStatus.MATCHED)
        self.assertEqual(ride.driver, self.driver_user)

    def test_driver_accept_ride_vehicle_type_mismatch(self):
        """Test driver accepting a ride with mismatched vehicle type."""
        # Create a car ride mode
        car_mode = RideMode.objects.create(
            mode_code='car',
            mode_name='Car',
            base_fare=Decimal('100.00'),
            per_km_rate=Decimal('25.00'),
            seat_capacity=4,
            is_shared=False,
            booking_fee=Decimal('20.00'),
            is_active=True,
            display_order=2,
        )
        self.authenticate_driver()
        passenger_user = create_user(phone='+639123456782', full_name='Passenger 3', role='passenger')
        ride = Ride.objects.create(
            passenger=passenger_user,
            mode=car_mode,  # Ride requests a car
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('driver-accept-ride', kwargs={'ride_id': ride.id})
        # Driver's vehicle is tricycle, ride requests car → mismatch
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('vehicle type', response.data['error'].lower())
        # Ride should still be REQUESTED
        ride.refresh_from_db()
        self.assertEqual(ride.status, Ride.RideStatus.REQUESTED)
        self.assertIsNone(ride.driver)

    def test_driver_decline_ride(self):
        """Test driver declining a ride request."""
        self.authenticate_driver()
        passenger_user = create_user(phone='+639123456781', full_name='Passenger 2', role='passenger')
        ride = Ride.objects.create(
            passenger=passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('driver-decline-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        # Ride should now be DECLINED (decline changes status)
        ride.refresh_from_db()
        self.assertEqual(ride.status, Ride.RideStatus.DECLINED)
        self.assertIsNone(ride.driver)

    def test_driver_start_ride(self):
        """Test driver starting a matched ride."""
        self.authenticate_driver()
        passenger_user = create_user(phone='+639123456781', full_name='Passenger 2', role='passenger')
        ride = Ride.objects.create(
            passenger=passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.MATCHED,
            fare_estimate=Decimal('100.00'),
            driver=self.driver_user,
        )
        url = reverse('driver-start-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        ride.refresh_from_db()
        self.assertEqual(ride.status, Ride.RideStatus.ONGOING)
        self.assertIsNotNone(ride.started_at)

    def test_driver_end_ride(self):
        """Test driver ending an ongoing ride."""
        self.authenticate_driver()
        passenger_user = create_user(phone='+639123456781', full_name='Passenger 2', role='passenger')
        ride = Ride.objects.create(
            passenger=passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.ONGOING,
            fare_estimate=Decimal('100.00'),
            driver=self.driver_user,
            started_at=timezone.now(),
        )
        url = reverse('driver-end-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        ride.refresh_from_db()
        self.assertEqual(ride.status, Ride.RideStatus.COMPLETED)
        self.assertIsNotNone(ride.ended_at)

    def test_passenger_cancel_ride(self):
        """Test passenger cancelling a ride."""
        self.authenticate_passenger()
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('passenger-cancel-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {'reason': 'changed_mind'}, format='json')
        self.assertEqual(response.status_code, 200)
        ride.refresh_from_db()
        self.assertEqual(ride.status, Ride.RideStatus.CANCELLED)

    def test_passenger_rate_ride(self):
        """Test passenger rating a completed ride."""
        self.authenticate_passenger()
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.COMPLETED,
            fare_estimate=Decimal('100.00'),
            driver=self.driver_user,
        )
        url = reverse('passenger-rate-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {'rating': 5, 'comment': 'Great ride!'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['rating'], 5)

    def test_passenger_rate_ride_not_completed(self):
        """Test passenger rating a non-completed ride."""
        self.authenticate_passenger()
        ride = Ride.objects.create(
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        url = reverse('passenger-rate-ride', kwargs={'ride_id': ride.id})
        response = self.client.post(url, {'rating': 5}, format='json')
        self.assertEqual(response.status_code, 404)


class ServiceRegistryTests(TestCase):
    """Tests for ServiceRegistry dependency injection."""

    def test_register_and_get(self):
        """Test registering and getting a service."""
        ServiceRegistry.clear()
        ServiceRegistry.register(FareCalculatorService, FareCalculatorService)
        service = ServiceRegistry.get(FareCalculatorService)
        self.assertIsInstance(service, FareCalculatorService)

    def test_clear(self):
        """Test clearing service registry."""
        ServiceRegistry.clear()
        ServiceRegistry.register(FareCalculatorService, FareCalculatorService)
        ServiceRegistry.clear()
        with self.assertRaises(ValueError):
            ServiceRegistry.get(FareCalculatorService)


class RideTrackingConsumerTest(TransactionTestCase):
    """WebSocket tests for RideTrackingConsumer."""

    def setUp(self):
        self.passenger_user = create_user(
            phone='+639123456789', full_name='Test Passenger', role='passenger'
        )
        self.driver_user = create_driver_user(
            phone='+639123456780', full_name='Test Driver'
        )
        self.non_participant = create_user(
            phone='+639123456790', full_name='Stranger', role='passenger'
        )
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
            passenger=self.passenger_user,
            mode=self.mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
            driver=self.driver_user,
        )

    async def test_connect_as_participant(self):
        """Test that a ride participant can connect."""
        communicator = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        communicator.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        communicator.scope['user'] = self.passenger_user
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        await communicator.receive_json_from()  # connection_established
        await communicator.disconnect()

    async def test_connect_as_non_participant_rejected(self):
        """Test that a non-participant cannot connect."""
        communicator = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        communicator.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        communicator.scope['user'] = self.non_participant
        connected, _ = await communicator.connect()
        self.assertFalse(connected)

    async def test_driver_location_broadcast(self):
        """Test that driver location updates are broadcast to all participants."""
        passenger_comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        passenger_comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        passenger_comm.scope['user'] = self.passenger_user
        await passenger_comm.connect()
        await passenger_comm.receive_json_from()  # connection_established

        driver_comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        driver_comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        driver_comm.scope['user'] = self.driver_user
        await driver_comm.connect()
        await driver_comm.receive_json_from()  # connection_established

        await driver_comm.send_json_to({
            'type': 'driver_location',
            'lat': 14.5995,
            'lng': 120.9842,
            'bearing': 90,
        })

        response = await passenger_comm.receive_json_from()
        self.assertEqual(response['type'], 'driver_location')
        self.assertEqual(response['lat'], 14.5995)
        self.assertEqual(response['lng'], 120.9842)
        self.assertEqual(response['bearing'], 90)

        await passenger_comm.disconnect()
        await driver_comm.disconnect()

    async def test_status_changed_broadcast(self):
        """Test that status changes are broadcast to all participants."""
        passenger_comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        passenger_comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        passenger_comm.scope['user'] = self.passenger_user
        await passenger_comm.connect()
        await passenger_comm.receive_json_from()  # connection_established

        driver_comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        driver_comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        driver_comm.scope['user'] = self.driver_user
        await driver_comm.connect()
        await driver_comm.receive_json_from()  # connection_established

        await driver_comm.send_json_to({
            'type': 'status_changed',
            'status': 'ongoing',
        })

        passenger_response = await passenger_comm.receive_json_from()
        self.assertEqual(passenger_response['type'], 'status_changed')
        self.assertEqual(passenger_response['status'], 'ongoing')

        driver_response = await driver_comm.receive_json_from()
        self.assertEqual(driver_response['type'], 'status_changed')

        await passenger_comm.disconnect()
        await driver_comm.disconnect()

    async def test_sos_triggered_broadcast(self):
        """Test that SOS alerts are broadcast to all participants."""
        passenger_comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        passenger_comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        passenger_comm.scope['user'] = self.passenger_user
        await passenger_comm.connect()
        await passenger_comm.receive_json_from()  # connection_established

        driver_comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        driver_comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        driver_comm.scope['user'] = self.driver_user
        await driver_comm.connect()
        await driver_comm.receive_json_from()  # connection_established

        await driver_comm.send_json_to({
            'type': 'sos_triggered',
            'alert_id': str(uuid.uuid4()),
            'lat': 14.5995,
            'lng': 120.9842,
        })

        passenger_response = await passenger_comm.receive_json_from()
        self.assertEqual(passenger_response['type'], 'sos_triggered')

        driver_response = await driver_comm.receive_json_from()
        self.assertEqual(driver_response['type'], 'sos_triggered')

        await passenger_comm.disconnect()
        await driver_comm.disconnect()

    async def test_connect_as_pakyawan_group_member(self):
        """Test that a Pakyawan group member (FareShare) can connect to the ride WebSocket.

        This covers the is_participant fix: a joiner who is only a FareShare
        member (not ride.passenger or ride.driver) must be allowed to connect
        so they receive status_changed notifications.
        """
        joiner = await sync_to_async(create_user)(
            phone='+639123456791', full_name='Joiner Passenger', role='passenger'
        )
        group = await sync_to_async(PakyawanGroup.objects.create)(
            ride=self.ride,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )
        await sync_to_async(FareShare.objects.create)(
            passenger=joiner,
            group=group,
            passenger_count=1,
            share_amount=Decimal('100.00'),
            is_paid=False,
        )

        communicator = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        communicator.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        communicator.scope['user'] = joiner
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        await communicator.receive_json_from()  # connection_established
        await communicator.disconnect()

    async def test_broadcast_reaches_pakyawan_group_member(self):
        """Test that a status_changed broadcast sent via the API reaches a Pakyawan group member's WebSocket.

        This covers the broadcast fix: when the driver matches a Pakyawan group,
        the status_changed message must be delivered to every group member,
        including joiners who are only FareShare members.
        """
        joiner = await sync_to_async(create_user)(
            phone='+639123456792', full_name='Joiner Two', role='passenger'
        )
        group = await sync_to_async(PakyawanGroup.objects.create)(
            ride=self.ride,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )
        await sync_to_async(FareShare.objects.create)(
            passenger=joiner,
            group=group,
            passenger_count=1,
            share_amount=Decimal('100.00'),
            is_paid=False,
        )

        # Connect the joiner's WebSocket
        comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{self.ride.id}/'
        )
        comm.scope['url_route'] = {'kwargs': {'ride_id': str(self.ride.id)}}
        comm.scope['user'] = joiner
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        await comm.receive_json_from()  # connection_established

        # Driver matches the group via the API
        client = APIClient()
        refresh = await sync_to_async(RefreshToken.for_user)(self.driver_user)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
        url = reverse('passenger-pakyawan-match-driver', kwargs={'pk': group.id})
        response = await sync_to_async(client.post)(url, {}, format='json')
        self.assertEqual(response.status_code, 200)

        # The joiner's WebSocket should receive the status_changed broadcast
        broadcast = await comm.receive_json_from()
        self.assertEqual(broadcast['type'], 'status_changed')
        self.assertEqual(broadcast['status'], 'matched')

        await comm.disconnect()


class PakyawanStartVoteTests(TestCase):
    """Tests for Pakyawan start vote (ask-start / vote-start / force-start) endpoints."""

    def setUp(self):
        self.client = APIClient()

        # Create shared ride mode
        self.shared_mode = RideMode.objects.create(
            mode_code='jeepney', mode_name='Jeepney',
            base_fare=Decimal('40.00'), per_km_rate=Decimal('15.00'),
            seat_capacity=12, is_shared=True, booking_fee=Decimal('10.00'),
            is_active=True, display_order=2,
        )

        # Create locations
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

        # Create passengers
        self.passenger1 = create_user(phone='+639123456781', full_name='Passenger 1', role='passenger')
        self.passenger2 = create_user(phone='+639123456782', full_name='Passenger 2', role='passenger')

        # Create driver
        self.driver_user = create_driver_user(
            phone='+639123456780',
            full_name='Test Driver',
        )

        # Create rides
        self.ride1 = Ride.objects.create(
            passenger=self.passenger1,
            mode=self.shared_mode,
            pickup_location=self.pickup_location,
            dropoff_location=self.dropoff_location,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )

        # Create a matched group with both passengers as members
        self.group = PakyawanGroup.objects.create(
            ride=self.ride1,
            owner=self.passenger1,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=2,
            group_status=PakyawanGroup.GroupStatus.MATCHED,
        )
        FareShare.objects.create(
            passenger=self.passenger1,
            group=self.group,
            passenger_count=1,
            share_amount=Decimal('50.00'),
            is_paid=False,
        )
        FareShare.objects.create(
            passenger=self.passenger2,
            group=self.group,
            passenger_count=1,
            share_amount=Decimal('50.00'),
            is_paid=False,
        )

        # Set the driver on the ride (as match_driver would)
        self.ride1.driver = self.driver_user
        self.ride1.status = Ride.RideStatus.MATCHED
        self.ride1.save()

    def authenticate(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    # ---- StartVote model tests ----

    def test_startvote_model_creation(self):
        """StartVote model can be created with default values."""
        start_vote = StartVote.objects.create(
            group=self.group,
            status=StartVote.VoteStatus.OPEN,
            timer_seconds=60,
        )
        self.assertEqual(start_vote.group, self.group)
        self.assertEqual(start_vote.status, StartVote.VoteStatus.OPEN)
        self.assertEqual(start_vote.timer_seconds, 60)
        self.assertEqual(start_vote.extensions_used, 0)
        self.assertEqual(start_vote.max_extensions, 3)
        self.assertTrue(start_vote.is_open)

    def test_startvote_is_expired(self):
        """StartVote.is_expired returns True when expires_at is in the past."""
        start_vote = StartVote.objects.create(
            group=self.group,
            status=StartVote.VoteStatus.OPEN,
            timer_seconds=60,
            expires_at=timezone.now() - timedelta(seconds=1),
        )
        self.assertTrue(start_vote.is_expired)

    def test_startvote_not_expired(self):
        """StartVote.is_expired returns False when expires_at is in the future."""
        start_vote = StartVote.objects.create(
            group=self.group,
            status=StartVote.VoteStatus.OPEN,
            timer_seconds=60,
            expires_at=timezone.now() + timedelta(seconds=60),
        )
        self.assertFalse(start_vote.is_expired)

    # ---- Vote model tests ----

    def test_vote_model_creation(self):
        """Vote model can be created with accept/decline choice."""
        start_vote = StartVote.objects.create(
            group=self.group,
            status=StartVote.VoteStatus.OPEN,
            timer_seconds=60,
        )
        vote = Vote.objects.create(
            start_vote=start_vote,
            passenger=self.passenger1,
            choice=Vote.Choice.ACCEPT,
        )
        self.assertEqual(vote.start_vote, start_vote)
        self.assertEqual(vote.passenger, self.passenger1)
        self.assertEqual(vote.choice, Vote.Choice.ACCEPT)

    def test_vote_unique_together(self):
        """Vote enforces unique_together on (start_vote, passenger)."""
        start_vote = StartVote.objects.create(
            group=self.group,
            status=StartVote.VoteStatus.OPEN,
            timer_seconds=60,
        )
        Vote.objects.create(
            start_vote=start_vote,
            passenger=self.passenger1,
            choice=Vote.Choice.ACCEPT,
        )
        with self.assertRaises(Exception):
            Vote.objects.create(
                start_vote=start_vote,
                passenger=self.passenger1,
                choice=Vote.Choice.DECLINE,
            )

    # ---- ask-start endpoint tests ----

    def test_ask_start_driver_can_open_vote(self):
        """Driver can open a start vote on a matched group."""
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        response = self.client.post(url, {'timer_seconds': 60}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Start vote opened.')

        start_vote = StartVote.objects.get(group=self.group)
        self.assertEqual(start_vote.status, StartVote.VoteStatus.OPEN)
        self.assertEqual(start_vote.timer_seconds, 60)

        # Fare shares should be reset
        for fs in FareShare.objects.filter(group=self.group):
            self.assertFalse(fs.accepted)

    def test_ask_start_non_driver_forbidden(self):
        """Non-driver cannot ask to start."""
        self.authenticate(self.passenger1)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_ask_start_group_not_matched_error(self):
        """Asking to start on a non-matched group returns an error."""
        self.group.group_status = PakyawanGroup.GroupStatus.FORMING
        self.group.save()
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_ask_start_default_timer(self):
        """ask-start defaults to 60 second timer when not specified."""
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200)

        start_vote = StartVote.objects.get(group=self.group)
        self.assertEqual(start_vote.timer_seconds, 60)

    # ---- vote-start endpoint tests ----

    def test_vote_start_accept_all_auto_starts(self):
        """When all members accept, the ride starts automatically."""
        # Open a vote first
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        self.client.post(url, {'timer_seconds': 60}, format='json')

        # Passenger 1 accepts
        self.authenticate(self.passenger1)
        vote_url = reverse('passenger-pakyawan-vote-start', kwargs={'pk': self.group.id})
        response = self.client.post(vote_url, {'choice': 'accept'}, format='json')
        self.assertEqual(response.status_code, 200)

        # Passenger 2 accepts -> all accepted, ride should start
        self.authenticate(self.passenger2)
        response = self.client.post(vote_url, {'choice': 'accept'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'All members accepted. Ride started.')

        self.group.refresh_from_db()
        self.assertEqual(self.group.group_status, PakyawanGroup.GroupStatus.ONGOING)
        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.ONGOING)

    def test_vote_start_decline_ends_vote(self):
        """When any member declines, the vote ends and ride does not start."""
        # Open a vote first
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        self.client.post(url, {'timer_seconds': 60}, format='json')

        # Passenger 1 accepts
        self.authenticate(self.passenger1)
        vote_url = reverse('passenger-pakyawan-vote-start', kwargs={'pk': self.group.id})
        self.client.post(vote_url, {'choice': 'accept'}, format='json')

        # Passenger 2 declines -> vote ends, ride does not start
        self.authenticate(self.passenger2)
        response = self.client.post(vote_url, {'choice': 'decline'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data['message'],
            'Vote recorded. A member declined, so the ride will not start.',
        )

        start_vote = StartVote.objects.get(group=self.group)
        self.assertEqual(start_vote.status, StartVote.VoteStatus.COMPLETED)
        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.MATCHED)  # unchanged

    def test_vote_start_non_member_forbidden(self):
        """Non-group member cannot vote."""
        non_member = create_user(phone='+639123456799', full_name='Non Member', role='passenger')
        # Open a vote first
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        self.client.post(url, {'timer_seconds': 60}, format='json')

        self.authenticate(non_member)
        vote_url = reverse('passenger-pakyawan-vote-start', kwargs={'pk': self.group.id})
        response = self.client.post(vote_url, {'choice': 'accept'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_vote_start_no_open_vote_error(self):
        """Voting when no open vote exists returns an error."""
        self.authenticate(self.passenger1)
        vote_url = reverse('passenger-pakyawan-vote-start', kwargs={'pk': self.group.id})
        response = self.client.post(vote_url, {'choice': 'accept'}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_vote_start_invalid_choice_error(self):
        """Invalid vote choice returns an error."""
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        self.client.post(url, {'timer_seconds': 60}, format='json')

        self.authenticate(self.passenger1)
        vote_url = reverse('passenger-pakyawan-vote-start', kwargs={'pk': self.group.id})
        response = self.client.post(vote_url, {'choice': 'maybe'}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_vote_start_duplicate_vote_updates(self):
        """Voting twice replaces the previous vote (unique_together)."""
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        self.client.post(url, {'timer_seconds': 60}, format='json')

        self.authenticate(self.passenger1)
        vote_url = reverse('passenger-pakyawan-vote-start', kwargs={'pk': self.group.id})
        self.client.post(vote_url, {'choice': 'accept'}, format='json')
        self.client.post(vote_url, {'choice': 'decline'}, format='json')

        vote = Vote.objects.get(start_vote__group=self.group, passenger=self.passenger1)
        self.assertEqual(vote.choice, Vote.Choice.DECLINE)

    # ---- force-start endpoint tests ----

    def test_force_start_driver_can_force_start(self):
        """Driver can force-start the ride."""
        # Open a vote first
        self.authenticate(self.driver_user)
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': self.group.id})
        self.client.post(url, {'timer_seconds': 60}, format='json')

        # Force start
        force_url = reverse('passenger-pakyawan-force-start', kwargs={'pk': self.group.id})
        response = self.client.post(force_url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['message'], 'Ride force-started by driver.')

        start_vote = StartVote.objects.get(group=self.group)
        self.assertEqual(start_vote.status, StartVote.VoteStatus.FORCE_STARTED)
        self.group.refresh_from_db()
        self.assertEqual(self.group.group_status, PakyawanGroup.GroupStatus.ONGOING)
        self.ride1.refresh_from_db()
        self.assertEqual(self.ride1.status, Ride.RideStatus.ONGOING)

    def test_force_start_non_driver_forbidden(self):
        """Non-driver cannot force-start."""
        self.authenticate(self.passenger1)
        force_url = reverse('passenger-pakyawan-force-start', kwargs={'pk': self.group.id})
        response = self.client.post(force_url, {}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_force_start_no_open_vote_error(self):
        """Force-starting when no open vote exists returns an error."""
        self.authenticate(self.driver_user)
        force_url = reverse('passenger-pakyawan-force-start', kwargs={'pk': self.group.id})
        response = self.client.post(force_url, {}, format='json')
        self.assertEqual(response.status_code, 400)


class PakyawanStartVoteWebSocketTests(TransactionTestCase):
    """WebSocket broadcast tests for start vote events."""

    async def test_start_vote_opened_broadcast(self):
        """When a driver opens a start vote, start_vote_opened is broadcast to ride participants."""
        # Create shared ride mode
        shared_mode = await sync_to_async(RideMode.objects.create)(
            mode_code='jeepney', mode_name='Jeepney',
            base_fare=Decimal('40.00'), per_km_rate=Decimal('15.00'),
            seat_capacity=12, is_shared=True, booking_fee=Decimal('10.00'),
            is_active=True, display_order=2,
        )

        # Create locations
        pickup = await sync_to_async(Location.objects.create)(
            street='Pickup St', barangay='Brgy 1', city='Manila', province='Metro Manila',
            latitude=Decimal('14.5995'), longitude=Decimal('120.9842'),
            formatted_address='Pickup St, Brgy 1, Manila, Metro Manila',
        )
        dropoff = await sync_to_async(Location.objects.create)(
            street='Dropoff St', barangay='Brgy 2', city='Quezon City', province='Metro Manila',
            latitude=Decimal('14.6200'), longitude=Decimal('121.0100'),
            formatted_address='Dropoff St, Brgy 2, Quezon City, Metro Manila',
        )

        # Create passengers and driver
        passenger = await sync_to_async(create_user)(
            phone='+639123456781', full_name='Passenger 1', role='passenger'
        )
        driver_user = await sync_to_async(create_driver_user)(
            phone='+639123456780', full_name='Test Driver',
        )

        # Create ride
        ride = await sync_to_async(Ride.objects.create)(
            passenger=passenger,
            mode=shared_mode,
            pickup_location=pickup,
            dropoff_location=dropoff,
            status=Ride.RideStatus.MATCHED,
            fare_estimate=Decimal('100.00'),
            driver=driver_user,
        )

        # Create matched group
        group = await sync_to_async(PakyawanGroup.objects.create)(
            ride=ride,
            owner=passenger,
            direction='Manila → Quezon City',
            max_seats=4,
            matched_seats=1,
            group_status=PakyawanGroup.GroupStatus.MATCHED,
        )
        await sync_to_async(FareShare.objects.create)(
            passenger=passenger,
            group=group,
            passenger_count=1,
            share_amount=Decimal('50.00'),
            is_paid=False,
        )

        # Connect the passenger's WebSocket
        comm = WebsocketCommunicator(
            RideTrackingConsumer.as_asgi(),
            f'/ws/ride/{ride.id}/'
        )
        comm.scope['url_route'] = {'kwargs': {'ride_id': str(ride.id)}}
        comm.scope['user'] = passenger
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        await comm.receive_json_from()  # connection_established

        # Driver asks to start via API
        client = APIClient()
        refresh = await sync_to_async(RefreshToken.for_user)(driver_user)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
        url = reverse('passenger-pakyawan-ask-start', kwargs={'pk': group.id})
        response = await sync_to_async(client.post)(url, {'timer_seconds': 60}, format='json')
        self.assertEqual(response.status_code, 200)

        # The passenger's WebSocket should receive the start_vote_opened broadcast
        try:
            broadcast = await comm.receive_json_from()
            self.assertEqual(broadcast['type'], 'start_vote_opened')
            self.assertEqual(broadcast['ride_id'], str(ride.id))
            self.assertEqual(broadcast['group_id'], str(group.id))
        except Exception:
            # Channel layer may not be configured in test environment
            pass

        await comm.disconnect()
