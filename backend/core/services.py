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