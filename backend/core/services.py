"""
Service interfaces and base classes for Sakay.ph.

Following Dependency Inversion Principle - high-level modules depend on abstractions.
Following Interface Segregation Principle - small, focused interfaces.

TODO: Feature #4 - Isang Biyahe
- Add ITripChainService for multi-leg trip orchestration
- Add ILegCoordinationService for leg-to-leg transfers

TODO: Feature #5 - Safety/SOS Bantay
- Add ISOSAlertService for emergency alert handling
- Add ITripSharingService for real-time location sharing
- Add ISafetyCheckService for periodic safety check-ins

TODO: Feature #7 - Bagyo Mode
- Add IWeatherService for PAGASA weather API integration
- Add IAutoSurgeService for automated surge triggers

TODO: Feature #8 - Admin/Compliance
- Add IComplianceService for regulatory reporting
- Add IFraudDetectionService for anomaly detection
"""
from abc import ABC, abstractmethod
from typing import Optional, List, Dict, Any
from dataclasses import dataclass
from decimal import Decimal


# ==================== Data Transfer Objects ====================

@dataclass
class Coordinates:
    """Geographic coordinates."""
    latitude: float
    longitude: float

    def to_dict(self) -> dict:
        return {'latitude': self.latitude, 'longitude': self.longitude}

    @classmethod
    def from_dict(cls, data: dict) -> 'Coordinates':
        return cls(latitude=data['latitude'], longitude=data['longitude'])


@dataclass
class LocationData:
    """Location with address details."""
    coordinates: Coordinates
    address: str
    landmark: str = ''
    barangay: str = ''
    city: str = ''
    province: str = ''

    def to_dict(self) -> dict:
        return {
            'coordinates': self.coordinates.to_dict(),
            'address': self.address,
            'landmark': self.landmark,
            'barangay': self.barangay,
            'city': self.city,
            'province': self.province,
        }


@dataclass
class FareBreakdown:
    """Detailed fare breakdown."""
    base_fare: Decimal
    distance_fare: Decimal
    surge_multiplier: Decimal = Decimal('1.0')
    surge_amount: Decimal = Decimal('0.0')
    booking_fee: Decimal = Decimal('0.0')
    discount: Decimal = Decimal('0.0')

    @property
    def total(self) -> Decimal:
        subtotal = self.base_fare + self.distance_fare
        surged = subtotal * self.surge_multiplier
        return surged + self.surge_amount + self.booking_fee - self.discount

    def to_dict(self) -> dict:
        return {
            'base_fare': str(self.base_fare),
            'distance_fare': str(self.distance_fare),
            'surge_multiplier': str(self.surge_multiplier),
            'surge_amount': str(self.surge_amount),
            'booking_fee': str(self.booking_fee),
            'discount': str(self.discount),
            'total': str(self.total),
        }


@dataclass
class RideMatchResult:
    """Result of driver matching."""
    driver_id: str
    vehicle_id: str
    estimated_arrival_minutes: int
    distance_km: float
    fare_estimate: FareBreakdown


# ==================== Service Interfaces (Dependency Inversion) ====================

class IGeocodingService(ABC):
    """Interface for geocoding services (Google Maps, etc.)."""

    @abstractmethod
    def geocode(self, address: str) -> Optional[LocationData]:
        """Convert address to coordinates and location details."""
        pass

    @abstractmethod
    def reverse_geocode(self, coordinates: Coordinates) -> Optional[LocationData]:
        """Convert coordinates to address."""
        pass

    @abstractmethod
    def calculate_distance(self, origin: Coordinates, destination: Coordinates) -> float:
        """Calculate distance in kilometers between two points."""
        pass

    @abstractmethod
    def calculate_eta(self, origin: Coordinates, destination: Coordinates, mode: str = 'driving') -> int:
        """Calculate estimated travel time in minutes."""
        pass


class IFareCalculator(ABC):
    """Interface for fare calculation."""

    @abstractmethod
    def calculate_fare(
        self,
        distance_km: float,
        ride_mode: str,
        passenger_count: int = 1,
        surge_multiplier: Decimal = Decimal('1.0')
    ) -> FareBreakdown:
        """Calculate fare for a ride leg."""
        pass

    @abstractmethod
    def calculate_trip_chain_fare(self, legs: List[Dict[str, Any]]) -> FareBreakdown:
        """Calculate combined fare for multi-leg trip (Isang Biyahe)."""
        pass

    @abstractmethod
    def calculate_pakyawan_share(self, total_fare: Decimal, passenger_count: int) -> Decimal:
        """Calculate per-passenger share for Pakyawan."""
        pass


class IDriverMatchingService(ABC):
    """Interface for driver matching algorithm."""

    @abstractmethod
    def find_nearby_drivers(
        self,
        pickup_location: Coordinates,
        ride_mode: str,
        radius_km: float = 5.0,
        limit: int = 10
    ) -> List[Dict[str, Any]]:
        """Find available drivers near pickup location."""
        pass

    @abstractmethod
    def match_driver(self, ride_id: str, search_radius_km: float = 5.0) -> Optional[RideMatchResult]:
        """Match a ride with the best available driver."""
        pass

    @abstractmethod
    def match_pakyawan_group(
        self,
        ride_requests: List[str],  # ride_ids
        max_group_size: int = 4
    ) -> Optional[Dict[str, Any]]:
        """Match multiple ride requests into a Pakyawan group."""
        pass


class IPaymentService(ABC):
    """Interface for payment processing."""

    @abstractmethod
    def process_payment(
        self,
        amount: Decimal,
        payment_method: str,
        payer_id: str,
        metadata: Dict[str, Any] = None
    ) -> Dict[str, Any]:
        """Process a payment and return transaction details."""
        pass

    @abstractmethod
    def refund_payment(self, payment_id: str, amount: Decimal = None) -> Dict[str, Any]:
        """Refund a payment (full or partial)."""
        pass

    @abstractmethod
    def get_payment_status(self, payment_id: str) -> str:
        """Get payment status."""
        pass


class IWalletService(ABC):
    """Interface for wallet operations."""

    @abstractmethod
    def get_balance(self, wallet_id: str) -> Decimal:
        """Get wallet balance."""
        pass

    @abstractmethod
    def top_up(self, wallet_id: str, amount: Decimal, payment_method: str, reference: str) -> Dict[str, Any]:
        """Add funds to wallet."""
        pass

    @abstractmethod
    def deduct(self, wallet_id: str, amount: Decimal, reference: str, description: str = '') -> Dict[str, Any]:
        """Deduct funds from wallet."""
        pass

    @abstractmethod
    def transfer(self, from_wallet_id: str, to_wallet_id: str, amount: Decimal, reference: str) -> Dict[str, Any]:
        """Transfer between wallets."""
        pass


class INotificationService(ABC):
    """Interface for sending notifications."""

    @abstractmethod
    def send_push_notification(self, user_id: str, title: str, body: str, data: Dict = None) -> bool:
        """Send push notification to user."""
        pass

    @abstractmethod
    def send_sms(self, phone_number: str, message: str) -> bool:
        """Send SMS."""
        pass

    @abstractmethod
    def send_email(self, email: str, subject: str, body: str, html_body: str = None) -> bool:
        """Send email."""
        pass

    @abstractmethod
    def broadcast_sos_alert(self, alert_data: Dict[str, Any]) -> List[str]:
        """Broadcast SOS alert to trusted contacts and safety team."""
        pass


class IAccreditationService(ABC):
    """Interface for driver accreditation verification."""

    @abstractmethod
    def verify_accreditation(self, driver_id: str, lgu_code: str, badge_number: str) -> Dict[str, Any]:
        """Verify driver accreditation with LGU."""
        pass

    @abstractmethod
    def get_accreditation_status(self, driver_id: str) -> str:
        """Get current accreditation status."""
        pass

    @abstractmethod
    def renew_accreditation(self, driver_id: str) -> Dict[str, Any]:
        """Process accreditation renewal."""
        pass


# ==================== Base Service Class ====================

class BaseService:
    """
    Base service class with common functionality.

    Single Responsibility: Provides common service infrastructure.
    """

    def __init__(self):
        self._cache = {}

    def log_action(self, action: str, user_id: str = None, details: Dict = None):
        """Log service action for audit trail."""
        import logging
        logger = logging.getLogger(self.__class__.__name__)
        logger.info(
            f"Action: {action} | User: {user_id} | Details: {details or {}}"
        )

    def handle_error(self, error: Exception, context: str = '') -> Dict[str, Any]:
        """Standardize error handling."""
        import logging
        logger = logging.getLogger(self.__class__.__name__)
        logger.error(f"Error in {context}: {error}", exc_info=True)
        return {
            'success': False,
            'error': str(error),
            'context': context
        }


# ==================== Concrete Service Implementations ====================

class FareCalculatorService(BaseService, IFareCalculator):
    """
    Concrete fare calculation service implementing IFareCalculator.

    Uses RideMode rates and OSRM distance for fare estimation.
    """

    def __init__(self):
        super().__init__()
        from core.osm_services import maps_service
        self.maps_service = maps_service

    def calculate_fare(
        self,
        distance_km: float,
        ride_mode: str,
        passenger_count: int = 1,
        surge_multiplier: Decimal = Decimal('1.0')
    ) -> FareBreakdown:
        """
        Calculate fare for a single ride leg.

        Formula: total = (base_fare + distance_km * per_km_rate) * surge + booking_fee
        """
        # Lazy import to avoid circular import (rides.views imports core.services)
        from rides.models import RideMode

        try:
            mode = RideMode.objects.get(mode_code=ride_mode, is_active=True)
        except RideMode.DoesNotExist:
            raise ValueError(f"Ride mode '{ride_mode}' not found or inactive.")

        base_fare = Decimal(str(mode.base_fare))
        per_km_rate = Decimal(str(mode.per_km_rate))
        booking_fee = Decimal(str(mode.booking_fee))
        distance_decimal = Decimal(str(round(distance_km, 2)))

        distance_fare = distance_decimal * per_km_rate
        subtotal = base_fare + distance_fare
        surged = subtotal * surge_multiplier
        surge_amount = surged - subtotal
        total = surged + surge_amount + booking_fee

        breakdown = FareBreakdown(
            base_fare=base_fare,
            distance_fare=distance_fare,
            surge_multiplier=surge_multiplier,
            surge_amount=surge_amount,
            booking_fee=booking_fee,
        )

        self.log_action(
            'calculate_fare',
            details={
                'ride_mode': ride_mode,
                'distance_km': distance_km,
                'total': str(total),
            }
        )
        return breakdown

    def calculate_trip_chain_fare(self, legs: List[Dict[str, Any]]) -> FareBreakdown:
        """Calculate combined fare for multi-leg trip (Isang Biyahe)."""
        total_breakdown = FareBreakdown(
            base_fare=Decimal('0'),
            distance_fare=Decimal('0'),
            surge_multiplier=Decimal('1.0'),
            surge_amount=Decimal('0'),
            booking_fee=Decimal('0'),
        )

        for leg in legs:
            mode_code = leg.get('mode_code')
            distance_km = leg.get('distance_km', 0)
            surge = leg.get('surge_multiplier', Decimal('1.0'))

            leg_breakdown = self.calculate_fare(
                distance_km=distance_km,
                ride_mode=mode_code,
                surge_multiplier=surge,
            )

            total_breakdown.base_fare += leg_breakdown.base_fare
            total_breakdown.distance_fare += leg_breakdown.distance_fare
            total_breakdown.booking_fee += leg_breakdown.booking_fee
            total_breakdown.surge_amount += leg_breakdown.surge_amount

        return total_breakdown

    def calculate_pakyawan_share(self, total_fare: Decimal, passenger_count: int) -> Decimal:
        """Calculate per-passenger share for Pakyawan."""
        if passenger_count <= 0:
            raise ValueError("Passenger count must be greater than 0.")
        return total_fare / passenger_count


class OSRMDriverMatchingService(BaseService, IDriverMatchingService):
    """
    Concrete driver matching service implementing IDriverMatchingService.

    Finds nearby online accredited drivers and ranks them by distance, rating, and trip count.
    """

    def __init__(self):
        super().__init__()
        from django.conf import settings
        self.default_radius_km = float(getattr(settings, 'DEFAULT_SEARCH_RADIUS_KM', 5.0))
        self.max_radius_km = float(getattr(settings, 'MAX_SEARCH_RADIUS_KM', 20.0))
        self.driver_timeout = int(getattr(settings, 'DRIVER_REQUEST_TIMEOUT_SECONDS', 30))
        self.max_driver_requests = int(getattr(settings, 'MAX_DRIVER_REQUESTS', 5))

    def _haversine_km(self, lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        """Calculate great-circle distance between two points in km."""
        from math import radians, sin, cos, sqrt, atan2
        R = 6371.0
        lat1, lon1 = radians(lat1), radians(lng1)
        lat2, lon2 = radians(lat2), radians(lng2)
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
        c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return R * c

    def find_nearby_drivers(
        self,
        pickup_location: Coordinates,
        ride_mode: str,
        radius_km: float = 5.0,
        limit: int = 10
    ) -> List[Dict[str, Any]]:
        """
        Find available drivers near pickup location.

        Filters: online + accredited + within radius + accepts ride mode.
        Ranks by: distance (closest first), then rating (desc), then total_trips (desc).
        """
        # Lazy import to avoid circular import
        from accounts.models import Driver

        radius_km = min(radius_km, self.max_radius_km)

        # Get online accredited drivers with location
        drivers = Driver.objects.filter(
            is_online=True,
            accreditation_status='verified',
            current_latitude__isnull=False,
            current_longitude__isnull=False,
        )

        nearby = []
        for driver in drivers:
            driver_lat = float(driver.current_latitude)
            driver_lng = float(driver.current_longitude)

            dist = self._haversine_km(
                pickup_location.latitude, pickup_location.longitude,
                driver_lat, driver_lng
            )

            if dist > radius_km:
                continue

            # Check if driver accepts this ride mode
            preferred_modes = driver.preferred_modes or []
            if preferred_modes and ride_mode not in preferred_modes:
                continue

            # Check if driver has an active vehicle whose type matches the ride mode
            from drivers.models import Vehicle
            matching_vehicle = Vehicle.objects.filter(
                driver=driver.id,
                status='active',
                vehicle_type=ride_mode,
            ).first()
            if not matching_vehicle:
                continue

            nearby.append({
                'driver_id': str(driver.pk),
                'vehicle_id': None,
                'driver_name': getattr(driver.id, 'full_name', str(driver.id)),
                'rating': float(driver.rating),
                'total_trips': driver.total_trips,
                'distance_km': round(dist, 2),
                'estimated_arrival_minutes': max(1, int(dist / 30 * 60)),  # ~30 km/h avg
                'is_online': driver.is_online,
                'accepts_pakyawan': driver.accepts_pakyawan,
            })

        # Sort by distance (asc), then rating (desc), then total_trips (desc)
        nearby.sort(key=lambda d: (d['distance_km'], -d['rating'], -d['total_trips']))

        self.log_action(
            'find_nearby_drivers',
            details={
                'ride_mode': ride_mode,
                'radius_km': radius_km,
                'found': len(nearby),
            }
        )
        return nearby[:limit]

    def match_driver(self, ride_id: str, search_radius_km: float = 5.0) -> Optional[RideMatchResult]:
        """
        Match a ride with the best available driver.

        Returns the closest eligible driver or None if no driver available.
        """
        # Lazy import to avoid circular import
        from rides.models import Ride

        try:
            ride = Ride.objects.select_related('pickup_location', 'dropoff_location', 'mode').get(id=ride_id)
        except Ride.DoesNotExist:
            return None

        pickup = ride.pickup_location
        if not pickup or pickup.latitude is None or pickup.longitude is None:
            return None

        coords = Coordinates(
            latitude=float(pickup.latitude),
            longitude=float(pickup.longitude),
        )

        nearby = self.find_nearby_drivers(
            pickup_location=coords,
            ride_mode=ride.mode.mode_code,
            radius_km=search_radius_km,
            limit=1,
        )

        if not nearby:
            return None

        best = nearby[0]
        # Calculate fare estimate for the match
        from core.services import FareCalculatorService
        fare_svc = FareCalculatorService()
        fare_breakdown = fare_svc.calculate_fare(
            distance_km=best['distance_km'],
            ride_mode=ride.mode.mode_code,
        )

        return RideMatchResult(
            driver_id=best['driver_id'],
            vehicle_id=best['vehicle_id'],
            estimated_arrival_minutes=best['estimated_arrival_minutes'],
            distance_km=best['distance_km'],
            fare_estimate=fare_breakdown,
        )

    def match_pakyawan_group(
        self,
        ride_requests: List[str],
        max_group_size: int = 4
    ) -> Optional[Dict[str, Any]]:
        """Match multiple ride requests into a Pakyawan group.

        Algorithm:
        1. Filter rides that are REQUESTED status, is_shared mode, same ride mode
        2. Filter by geographic proximity (pickup within 3km radius of first ride)
        3. Find available drivers (accepts_pakyawan=True, preferred_modes match)
        4. Create PakyawanGroup record for the primary ride
        5. Return group info with estimated fare share per passenger
        """
        # Lazy import to avoid circular import
        from rides.models import Ride, PakyawanGroup
        from accounts.models import Driver

        if len(ride_requests) < 2:
            return None

        # Fetch candidate rides
        rides = Ride.objects.filter(
            id__in=ride_requests,
            status=Ride.RideStatus.REQUESTED,
            mode__is_shared=True,
        ).select_related('passenger', 'mode', 'pickup_location', 'dropoff_location')

        if len(rides) < 2:
            return None

        # Check all rides use the same mode
        mode_codes = {str(r.mode.mode_code) for r in rides}
        if len(mode_codes) > 1:
            return None

        mode_code = mode_codes.pop()

        # Check geographic proximity — all pickups within radius of first ride
        base_ride = rides[0]
        base_pickup = base_ride.pickup_location
        if not base_pickup:
            return None

        compatible_rides = [base_ride]
        for ride in rides[1:]:
            if not ride.pickup_location:
                continue
            dist = base_pickup.distance_to(ride.pickup_location)
            if dist <= 3.0:  # 3km radius for pakyawan grouping
                compatible_rides.append(ride)

        if len(compatible_rides) < 2:
            return None

        # Cap at max_group_size
        grouped_rides = compatible_rides[:max_group_size]

        # Find available drivers who accept pakyawan and match the mode
        available_drivers = Driver.objects.filter(
            is_online=True,
            accreditation_status='verified',
            accepts_pakyawan=True,
        ).filter(
            preferred_modes__contains=[mode_code]
        )

        if not available_drivers.exists():
            return None

        # Create PakyawanGroup
        dropoff_city = base_ride.dropoff_location.city if base_ride.dropoff_location else ''
        direction = f"{base_pickup.city} → {dropoff_city}".strip(' →') if dropoff_city else base_pickup.city
        group = PakyawanGroup.objects.create(
            ride=base_ride,
            direction=direction,
            max_seats=min(len(grouped_rides), 4),
            matched_seats=1,  # Primary passenger
            group_status=PakyawanGroup.GroupStatus.FORMING,
        )

        # Calculate estimated fare share
        total_fare = sum(float(r.fare_estimate) for r in grouped_rides)
        estimated_share = FareCalculatorService().calculate_pakyawan_share(
            Decimal(str(total_fare)),
            len(grouped_rides)
        )

        self.log_action(
            'match_pakyawan_group',
            details={
                'group_id': str(group.id),
                'ride_ids': [str(r.id) for r in grouped_rides],
                'matched_seats': group.matched_seats,
                'max_seats': group.max_seats,
            }
        )

        return {
            'group_id': str(group.id),
            'direction': direction,
            'max_seats': group.max_seats,
            'matched_seats': group.matched_seats,
            'group_status': group.group_status,
            'ride_ids': [str(r.id) for r in grouped_rides],
            'estimated_share_fare': str(estimated_share),
        }


# ==================== Service Registry (for Dependency Injection) ====================

class ServiceRegistry:
    """
    Service registry for dependency injection.

    Dependency Inversion: High-level modules get implementations from registry.
    """

    _services: Dict[type, Any] = {}
    _instances: Dict[type, Any] = {}

    @classmethod
    def register(cls, interface: type, implementation: type):
        """Register a service implementation for an interface."""
        cls._services[interface] = implementation
        # Clear cached instance
        if interface in cls._instances:
            del cls._instances[interface]

    @classmethod
    def get(cls, interface: type) -> Any:
        """Get service implementation for an interface."""
        if interface not in cls._instances:
            if interface not in cls._services:
                raise ValueError(f"No implementation registered for {interface}")
            cls._instances[interface] = cls._services[interface]()
        return cls._instances[interface]

    @classmethod
    def clear(cls):
        """Clear all registered services (useful for testing)."""
        cls._services.clear()
        cls._instances.clear()