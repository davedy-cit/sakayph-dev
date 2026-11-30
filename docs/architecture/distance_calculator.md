# Distance Calculator - Google Maps Integration

## Overview

This document describes how the distance calculator works with Google Maps API and how it's applied in the Sakay.ph ride-hailing project.

## Google Maps Distance Calculation Methods

### 1. Distance Matrix API
- **Purpose**: Calculate travel distance and time between multiple origins and destinations
- **Best for**: Batch calculations, driver matching, fare estimation
- **Response**: Distance in meters, duration in seconds, traffic-aware routing

### 2. Directions API
- **Purpose**: Get detailed turn-by-turn directions
- **Best for**: Navigation, route polyline display
- **Response**: Route legs, steps, polyline, bounds

### 3. Roads API (Snap to Roads)
- **Purpose**: Snap GPS points to road network
- **Best for**: Cleaning driver location tracks
- **Response**: Snapped coordinates, place IDs

### 4. Geocoding API
- **Purpose**: Convert addresses to coordinates and vice versa
- **Best for**: Address search, location autocomplete

## Implementation in Sakay.ph

### Core Distance Service (`core/services.py`)

```python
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
```

### Google Maps Implementation (`core/services/googlemaps_service.py`)

```python
import googlemaps
from datetime import datetime
from typing import Optional, List
from decimal import Decimal
from core.services import (
    IGeocodingService, Coordinates, LocationData, 
    FareBreakdown, RideMatchResult
)

class GoogleMapsService(IGeocodingService):
    """Google Maps implementation of geocoding service."""
    
    def __init__(self, api_key: str):
        self.client = googlemaps.Client(key=api_key)
    
    def geocode(self, address: str) -> Optional[LocationData]:
        """Convert address to coordinates using Geocoding API."""
        try:
            results = self.client.geocode(address, region='ph')
            if not results:
                return None
            
            result = results[0]
            geometry = result['geometry']['location']
            coords = Coordinates(
                latitude=geometry['lat'],
                longitude=geometry['lng']
            )
            
            # Extract address components
            components = self._parse_address_components(result['address_components'])
            
            return LocationData(
                coordinates=coords,
                address=result['formatted_address'],
                landmark=components.get('landmark', ''),
                barangay=components.get('barangay', ''),
                city=components.get('city', ''),
                province=components.get('province', ''),
            )
        except Exception as e:
            logger.error(f"Geocoding failed for '{address}': {e}")
            return None
    
    def reverse_geocode(self, coordinates: Coordinates) -> Optional[LocationData]:
        """Convert coordinates to address using Reverse Geocoding API."""
        try:
            results = self.client.reverse_geocode(
                (coordinates.latitude, coordinates.longitude),
                region='ph'
            )
            if not results:
                return None
            
            return self._parse_geocode_result(results[0])
        except Exception as e:
            logger.error(f"Reverse geocoding failed: {e}")
            return None
    
    def calculate_distance(self, origin: Coordinates, destination: Coordinates) -> float:
        """Calculate distance using Distance Matrix API."""
        try:
            result = self.client.distance_matrix(
                origins=[(origin.latitude, origin.longitude)],
                destinations=[(destination.latitude, destination.longitude)],
                mode='driving',
                units='metric',
                departure_time=datetime.now(),
                traffic_model='best_guess'
            )
            
            if result['rows'][0]['elements'][0]['status'] == 'OK':
                distance_meters = result['rows'][0]['elements'][0]['distance']['value']
                return distance_meters / 1000.0  # Convert to km
            return 0.0
        except Exception as e:
            logger.error(f"Distance calculation failed: {e}")
            # Fallback to Haversine
            return self._haversine_distance(origin, destination)
    
    def calculate_eta(self, origin: Coordinates, destination: Coordinates, mode: str = 'driving') -> int:
        """Calculate ETA using Distance Matrix API with traffic."""
        try:
            result = self.client.distance_matrix(
                origins=[(origin.latitude, origin.longitude)],
                destinations=[(destination.latitude, destination.longitude)],
                mode=mode,
                departure_time=datetime.now(),
                traffic_model='best_guess'
            )
            
            if result['rows'][0]['elements'][0]['status'] == 'OK':
                duration_seconds = result['rows'][0]['elements'][0]['duration_in_traffic']['value']
                return max(1, round(duration_seconds / 60))  # Convert to minutes, minimum 1
            return 0
        except Exception as e:
            logger.error(f"ETA calculation failed: {e}")
            # Fallback estimation
            distance = self.calculate_distance(origin, destination)
            avg_speed_kmh = 30 if mode == 'driving' else 15
            return max(1, round((distance / avg_speed_kmh) * 60))
    
    def get_directions(self, origin: Coordinates, destination: Coordinates, 
                       waypoints: List[Coordinates] = None) -> Optional[dict]:
        """Get detailed directions with polyline for navigation."""
        try:
            waypoint_list = [(w.latitude, w.longitude) for w in waypoints] if waypoints else None
            
            result = self.client.directions(
                origin=(origin.latitude, origin.longitude),
                destination=(destination.latitude, destination.longitude),
                waypoints=waypoint_list,
                mode='driving',
                departure_time=datetime.now(),
                traffic_model='best_guess',
                alternatives=True
            )
            
            if result:
                return result[0]  # Return best route
            return None
        except Exception as e:
            logger.error(f"Directions failed: {e}")
            return None
    
    def snap_to_roads(self, path: List[Coordinates]) -> List[Coordinates]:
        """Snap GPS points to road network using Roads API."""
        try:
            points = [(p.latitude, p.longitude) for p in path]
            result = self.client.snap_to_roads(points, interpolate=True)
            
            return [
                Coordinates(latitude=p['location']['latitude'], longitude=p['location']['longitude'])
                for p in result
            ]
        except Exception as e:
            logger.error(f"Snap to roads failed: {e}")
            return path
    
    def _haversine_distance(self, origin: Coordinates, destination: Coordinates) -> float:
        """Fallback Haversine formula for distance calculation."""
        from math import radians, sin, cos, sqrt, atan2
        
        R = 6371  # Earth radius in km
        lat1, lon1 = radians(origin.latitude), radians(origin.longitude)
        lat2, lon2 = radians(destination.latitude), radians(destination.longitude)
        
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        
        a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
        c = 2 * atan2(sqrt(a), sqrt(1-a))
        
        return R * c
    
    def _parse_address_components(self, components: List[dict]) -> dict:
        """Parse Google address components into structured format."""
        result = {}
        for component in components:
            types = component['types']
            if 'street_number' in types:
                result['street_number'] = component['long_name']
            elif 'route' in types:
                result['street'] = component['long_name']
            elif 'sublocality_level_1' in types or 'neighborhood' in types:
                result['barangay'] = component['long_name']
            elif 'administrative_area_level_2' in types:
                result['city'] = component['long_name']
            elif 'administrative_area_level_1' in types:
                result['province'] = component['long_name']
            elif 'point_of_interest' in types or 'establishment' in types:
                result['landmark'] = component['long_name']
        return result
```

### Usage in Fare Calculation (`rides/services/fare_calculator.py`)

```python
from core.services import IFareCalculator, FareBreakdown, Coordinates
from rides.models import RideMode
from decimal import Decimal

class FareCalculator(IFareCalculator):
    """Fare calculator using Google Maps for distance."""
    
    def __init__(self, geocoding_service: IGeocodingService):
        self.geocoding = geocoding_service
    
    def calculate_fare(
        self, 
        distance_km: float, 
        ride_mode: RideMode, 
        passenger_count: int = 1,
        surge_multiplier: Decimal = Decimal('1.0')
    ) -> FareBreakdown:
        """Calculate fare based on distance and ride mode."""
        
        base_fare = ride_mode.base_fare
        distance_fare = Decimal(str(distance_km)) * ride_mode.per_km_rate
        booking_fee = ride_mode.booking_fee
        
        # Apply surge multiplier
        subtotal = base_fare + distance_fare
        surged_subtotal = subtotal * surge_multiplier
        surge_amount = surged_subtotal - subtotal
        
        # Pakyawan discount (if shared ride)
        discount = Decimal('0')
        if ride_mode.is_shared and passenger_count > 1:
            discount = surged_subtotal * Decimal('0.15')  # 15% discount for sharing
        
        return FareBreakdown(
            base_fare=base_fare,
            distance_fare=distance_fare,
            surge_multiplier=surge_multiplier,
            surge_amount=surge_amount,
            booking_fee=booking_fee,
            discount=discount,
        )
    
    def estimate_fare_for_booking(self, origin: Coordinates, destination: Coordinates, 
                                   ride_mode: RideMode, surge_multiplier: Decimal = Decimal('1.0')) -> FareBreakdown:
        """Complete fare estimation from origin to destination."""
        distance_km = self.geocoding.calculate_distance(origin, destination)
        return self.calculate_fare(distance_km, ride_mode, 1, surge_multiplier)
```

### Driver Matching with Distance (`rides/services/matching.py`)

```python
from core.services import IDriverMatchingService, RideMatchResult, Coordinates
from rides.models import RideMode
from drivers.models import Driver
from decimal import Decimal

class DriverMatchingService(IDriverMatchingService):
    """Driver matching using Google Maps distance."""
    
    def __init__(self, geocoding_service: IGeocodingService, fare_calculator: IFareCalculator):
        self.geocoding = geocoding_service
        self.fare_calculator = fare_calculator
    
    def find_nearby_drivers(
        self, 
        pickup_location: Coordinates, 
        ride_mode: str,
        radius_km: float = 5.0,
        limit: int = 10
    ) -> List[dict]:
        """Find available drivers within radius using PostGIS or manual filtering."""
        # Using Django ORM with manual distance calculation
        drivers = Driver.objects.filter(
            is_online=True,
            accreditation_status=Driver.AccreditationStatus.VERIFIED,
            vehicle__mode_code=ride_mode
        ).select_related('vehicle', 'id')
        
        nearby = []
        for driver in drivers:
            if driver.current_location:
                driver_coords = Coordinates(
                    latitude=driver.current_location[0],
                    longitude=driver.current_location[1]
                )
                distance = self.geocoding.calculate_distance(pickup_location, driver_coords)
                if distance <= radius_km:
                    eta = self.geocoding.calculate_eta(driver_coords, pickup_location)
                    fare = self.fare_calculator.estimate_fare_for_booking(
                        pickup_location, destination, ride_mode
                    )
                    nearby.append({
                        'driver': driver,
                        'distance_km': distance,
                        'eta_minutes': eta,
                        'fare_estimate': fare,
                    })
        
        # Sort by distance then ETA
        nearby.sort(key=lambda x: (x['distance_km'], x['eta_minutes']))
        return nearby[:limit]
    
    def match_driver(self, ride_id: str, search_radius_km: float = 5.0) -> Optional[RideMatchResult]:
        """Match ride with best available driver."""
        from rides.models import Ride
        
        try:
            ride = Ride.objects.get(id=ride_id)
        except Ride.DoesNotExist:
            return None
        
        pickup_coords = Coordinates(
            latitude=float(ride.pickup_location.latitude),
            longitude=float(ride.pickup_location.longitude)
        )
        
        nearby = self.find_nearby_drivers(
            pickup_coords, 
            ride.mode.mode_code,
            search_radius_km
        )
        
        if not nearby:
            return None
        
        best = nearby[0]
        return RideMatchResult(
            driver_id=str(best['driver'].id),
            vehicle_id=str(best['driver'].vehicle.id),
            estimated_arrival_minutes=best['eta_minutes'],
            distance_km=best['distance_km'],
            fare_estimate=best['fare_estimate'],
        )
```

## Configuration

### Environment Variables
```env
GOOGLE_MAPS_API_KEY=your-api-key-here
```

### API Key Restrictions (Google Cloud Console)
1. **Application restrictions**: HTTP referrers (your domain)
2. **API restrictions**: 
   - Directions API
   - Distance Matrix API
   - Geocoding API
   - Roads API
   - Places API (for autocomplete)

### Quota Management
- Distance Matrix: 2,500 free requests/day
- Directions: 2,500 free requests/day
- Geocoding: 2,500 free requests/day
- Roads: 2,500 free requests/day

## Caching Strategy

```python
# Cache distances for 1 hour (coordinates don't change)
from django.core.cache import cache

def calculate_distance_cached(self, origin: Coordinates, destination: Coordinates) -> float:
    cache_key = f"distance:{origin.latitude}:{origin.longitude}:{destination.latitude}:{destination.longitude}"
    distance = cache.get(cache_key)
    if distance is None:
        distance = self.calculate_distance(origin, destination)
        cache.set(cache_key, distance, 3600)  # 1 hour
    return distance
```

## Error Handling & Fallbacks

1. **API Quota Exceeded**: Use Haversine formula as fallback
2. **Network Timeout**: Return cached value or Haversine
3. **Invalid Response**: Log error, return fallback
4. **Rate Limiting**: Implement exponential backoff

## Testing

```python
# Unit tests with mocked Google Maps client
from unittest.mock import patch, MagicMock

@patch('googlemaps.Client')
def test_distance_calculation(mock_client):
    mock_client.return_value.distance_matrix.return_value = {
        'rows': [{'elements': [{'status': 'OK', 'distance': {'value': 5000}}]}]
    }
    
    service = GoogleMapsService('test-key')
    distance = service.calculate_distance(
        Coordinates(14.5995, 120.9842),
        Coordinates(14.5547, 121.0244)
    )
    assert distance == 5.0  # 5km
```

## Integration Points

| Component | Uses Distance Calculator |
|-----------|-------------------------|
| Fare Estimation | Calculate base + distance fare |
| Driver Matching | Find nearest drivers, calculate ETA |
| Trip Tracking | Calculate remaining distance |
| Receipt Generation | Show actual vs estimated distance |
| Surge Pricing | Apply multiplier to distance fare |
| Isang Biyahe | Sum distances across legs |