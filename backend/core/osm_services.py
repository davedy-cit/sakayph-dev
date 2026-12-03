"""
OpenStreetMap-based Services for Sakay.ph
Free alternatives to Google Maps APIs - No credit card required.

Services:
- OSMGeocodingService: Geocoding, Reverse Geocoding, Autocomplete (via Nominatim)
- OSRMRoutingService: Directions, Distance Matrix, Map Matching (via OSRM)
- LeafletTileService: Map tile URLs for frontend (Leaflet + OSM)
- HaversineDistance: Fallback distance calculation
"""
import os
import requests
import logging
from typing import List, Tuple, Optional, Dict, Any
from django.conf import settings
from django.core.cache import cache
from math import radians, sin, cos, sqrt, atan2

logger = logging.getLogger(__name__)


# =============================================================================
# HAVERSINE DISTANCE (Pure Python, No External Dependencies)
# =============================================================================

def haversine_distance(origin: Tuple[float, float], destination: Tuple[float, float]) -> float:
    """
    Calculate great-circle distance between two points using Haversine formula.

    Args:
        origin: (latitude, longitude) tuple
        destination: (latitude, longitude) tuple

    Returns:
        Distance in kilometers
    """
    lat1, lon1 = radians(origin[0]), radians(origin[1])
    lat2, lon2 = radians(destination[0]), radians(destination[1])

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
    c = 2 * atan2(sqrt(a), sqrt(1-a))

    return 6371.0 * c  # Earth radius in km


def estimate_travel_time(distance_km: float, avg_speed_kmh: float = 30.0) -> float:
    """
    Estimate travel time in minutes based on distance and average speed.

    Args:
        distance_km: Distance in kilometers
        avg_speed_kmh: Average speed in km/h (default 30 for Metro Manila traffic)

    Returns:
        Time in minutes
    """
    return (distance_km / avg_speed_kmh) * 60


# =============================================================================
# NOMINATIM GEOCODING SERVICE (Free, Unlimited, No API Key)
# =============================================================================

class OSMGeocodingService:
    """
    Geocoding service using OpenStreetMap Nominatim.

    Features:
    - Free and unlimited (with rate limiting courtesy)
    - No API key required
    - Philippines-specific results
    - Caching for performance
    - Fallback to known locations
    """

    BASE_URL = "https://nominatim.openstreetmap.org"
    USER_AGENT = "SakayPH/1.0 (contact@sakay.ph)"

    # Known Philippine locations for fallback
    KNOWN_LOCATIONS = {
        'manila': (14.5995, 120.9842),
        'quezon city': (14.6760, 121.0437),
        'makati': (14.5547, 121.0244),
        'pasig': (14.5764, 121.0851),
        'taguig': (14.5176, 121.0509),
        'paranaque': (14.4795, 121.0198),
        'las pinas': (14.4500, 120.9833),
        'muntinlupa': (14.3750, 121.0500),
        'caloocan': (14.6500, 120.9667),
        'mandaluyong': (14.5833, 121.0333),
        'marikina': (14.6333, 121.1000),
        'malabon': (14.6667, 120.9500),
        'navotas': (14.6833, 120.9333),
        'pateros': (14.5500, 121.0667),
        'san juan': (14.6000, 121.0333),
        'valenzuela': (14.7000, 120.9667),
        'bacoor': (14.4667, 120.9500),
        'imtiaz': (14.4500, 120.9667),
        'cavite': (14.4833, 120.9000),
        'laguna': (14.1667, 121.2333),
        'rizal': (14.6000, 121.1500),
        'bulacan': (14.7833, 120.8833),
        'pampanga': (15.0667, 120.6833),
    }

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({'User-Agent': self.USER_AGENT})
        self.timeout = getattr(settings, 'OSM_TIMEOUT', 10)

    def _cache_key(self, prefix: str, *args) -> str:
        import hashlib
        key_string = f"{prefix}:{':'.join(str(a) for a in args)}"
        return hashlib.md5(key_string.encode()).hexdigest()

    def geocode(self, address: str, language: str = 'en') -> Dict[str, Any]:
        """
        Convert address to coordinates.

        Returns:
            {
                'lat': float,
                'lng': float,
                'formatted_address': str,
                'place_id': str,
                'address_components': dict
            }
        """
        if not address or not address.strip():
            return self._fallback_geocode(address)

        cache_key = self._cache_key('geocode', address.strip().lower(), language)
        cached = cache.get(cache_key)
        if cached:
            return cached

        try:
            response = self.session.get(
                f"{self.BASE_URL}/search",
                params={
                    'q': address.strip(),
                    'format': 'json',
                    'limit': 1,
                    'accept-language': language,
                    'countrycodes': 'ph',
                    'addressdetails': 1,
                },
                timeout=self.timeout
            )
            response.raise_for_status()
            results = response.json()

            if results:
                result = results[0]
                data = {
                    'lat': float(result['lat']),
                    'lng': float(result['lon']),
                    'formatted_address': result['display_name'],
                    'place_id': result['place_id'],
                    'address_components': result.get('address', {}),
                }
                cache.set(cache_key, data, 86400)  # 24 hours
                logger.debug(f"Geocoded '{address}' -> {data['lat']}, {data['lng']}")
                return data
        except requests.exceptions.Timeout:
            logger.warning(f"Nominatim timeout for geocode: {address}")
        except requests.exceptions.RequestException as e:
            logger.error(f"Nominatim geocode error for '{address}': {e}")
        except Exception as e:
            logger.error(f"Unexpected geocode error: {e}")

        return self._fallback_geocode(address)

    def reverse_geocode(self, lat: float, lng: float, language: str = 'en') -> Dict[str, Any]:
        """
        Convert coordinates to address.

        Returns:
            {
                'formatted_address': str,
                'place_id': str,
                'address_components': dict
            }
        """
        cache_key = self._cache_key('reverse', lat, lng, language)
        cached = cache.get(cache_key)
        if cached:
            return cached

        try:
            response = self.session.get(
                f"{self.BASE_URL}/reverse",
                params={
                    'lat': lat,
                    'lon': lng,
                    'format': 'json',
                    'accept-language': language,
                    'addressdetails': 1,
                },
                timeout=self.timeout
            )
            response.raise_for_status()
            result = response.json()

            data = {
                'formatted_address': result.get('display_name', f'{lat}, {lng}'),
                'place_id': result.get('place_id', ''),
                'address_components': result.get('address', {}),
            }
            cache.set(cache_key, data, 86400)
            return data
        except requests.exceptions.Timeout:
            logger.warning(f"Nominatim timeout for reverse geocode: {lat}, {lng}")
        except requests.exceptions.RequestException as e:
            logger.error(f"Nominatim reverse geocode error: {e}")
        except Exception as e:
            logger.error(f"Unexpected reverse geocode error: {e}")

        return {'formatted_address': f'{lat}, {lng}', 'place_id': '', 'address_components': {}}

    def autocomplete(self, input_text: str, language: str = 'en', limit: int = 5) -> List[Dict[str, Any]]:
        """
        Get place predictions for autocomplete.

        Returns:
            List of {place_id, description, lat, lng, types}
        """
        if not input_text or len(input_text.strip()) < 2:
            return []

        try:
            response = self.session.get(
                f"{self.BASE_URL}/search",
                params={
                    'q': input_text.strip(),
                    'format': 'json',
                    'limit': limit,
                    'accept-language': language,
                    'countrycodes': 'ph',
                    'addressdetails': 1,
                },
                timeout=self.timeout
            )
            response.raise_for_status()

            return [
                {
                    'place_id': r['place_id'],
                    'description': r['display_name'],
                    'lat': float(r['lat']),
                    'lng': float(r['lon']),
                    'types': r.get('type', ''),
                    'importance': r.get('importance', 0),
                }
                for r in response.json()
            ]
        except Exception as e:
            logger.error(f"Nominatim autocomplete error: {e}")

        # Fallback: match against known Philippine locations
        addr_lower = input_text.strip().lower()
        results = []
        for name, (lat, lng) in self.KNOWN_LOCATIONS.items():
            if addr_lower in name or name in addr_lower:
                results.append({
                    'place_id': f'fallback_{name}',
                    'description': f'{name.title()}, Philippines',
                    'lat': lat,
                    'lng': lng,
                    'types': 'city',
                    'importance': 0.5,
                })
                if len(results) >= limit:
                    break

        return results

    def get_place_details(self, place_id: str, language: str = 'en') -> Dict[str, Any]:
        """Get detailed place information by place_id."""
        cache_key = self._cache_key('details', place_id, language)
        cached = cache.get(cache_key)
        if cached:
            return cached

        try:
            response = self.session.get(
                f"{self.BASE_URL}/details",
                params={
                    'place_id': place_id,
                    'format': 'json',
                    'accept-language': language,
                },
                timeout=self.timeout
            )
            response.raise_for_status()
            result = response.json()

            data = {
                'place_id': place_id,
                'formatted_address': result.get('display_name', ''),
                'address_components': result.get('address', {}),
            }
            cache.set(cache_key, data, 86400)
            return data
        except Exception as e:
            logger.error(f"Nominatim place details error: {e}")
            return {}

    def _fallback_geocode(self, address: str) -> Dict[str, Any]:
        """Fallback using known PH locations."""
        if not address:
            return {'lat': 14.5995, 'lng': 120.9842, 'formatted_address': '', 'place_id': '', 'address_components': {}}

        addr_lower = address.lower()
        for name, (lat, lng) in self.KNOWN_LOCATIONS.items():
            if name in addr_lower:
                return {
                    'lat': lat, 'lng': lng,
                    'formatted_address': address,
                    'place_id': f'fallback_{name}',
                    'address_components': {'city': name}
                }

        # Default to Manila
        return {
            'lat': 14.5995, 'lng': 120.9842,
            'formatted_address': address,
            'place_id': 'fallback_manila',
            'address_components': {'city': 'manila'}
        }


# =============================================================================
# OSRM ROUTING SERVICE (Self-hosted or Public Demo)
# =============================================================================

class OSRMRoutingService:
    """
    Routing service using OSRM (Open Source Routing Machine).

    Can use:
    - Self-hosted instance (unlimited, recommended for production)
    - Public demo server (rate limited, for development only)

    Features:
    - Directions with turn-by-turn instructions
    - Distance matrix (table endpoint)
    - Map matching (snap GPS to roads)
    - Alternative routes
    """

    def __init__(self, base_url: str = None):
        """
        Initialize OSRM service.

        Args:
            base_url: OSRM server URL. Defaults to public demo for dev.
                     For production, use self-hosted: http://localhost:5000
        """
        self.base_url = base_url or getattr(
            settings, 'OSRM_BASE_URL', 'https://router.project-osrm.org'
        )
        self.timeout = getattr(settings, 'OSRM_TIMEOUT', 15)
        self.session = requests.Session()

    def get_route(
        self,
        origin: Tuple[float, float],
        destination: Tuple[float, float],
        alternatives: bool = True,
        steps: bool = True,
        geometry: str = 'polyline',
        overview: str = 'full'
    ) -> Dict[str, Any]:
        """
        Get route between two points.

        Args:
            origin: (lat, lng)
            destination: (lat, lng)
            alternatives: Return alternative routes
            steps: Include turn-by-turn steps
            geometry: 'polyline' or 'geojson'
            overview: 'full', 'simplified', or 'false'

        Returns:
            {
                'distance_km': float,
                'duration_min': float,
                'duration_traffic_min': float,
                'polyline': str,
                'start_address': str,
                'end_address': str,
                'steps': [...]
            }
        """
        # OSRM expects lng,lat order
        coords = f"{origin[1]},{origin[0]};{destination[1]},{destination[0]}"
        url = f"{self.base_url}/route/v1/driving/{coords}"

        params = {
            'overview': overview,
            'geometries': geometry,
            'steps': 'true' if steps else 'false',
            'alternatives': 'true' if alternatives else 'false',
            'annotations': 'duration,distance',
        }

        try:
            response = self.session.get(url, params=params, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            if data['code'] == 'Ok' and data['routes']:
                route = data['routes'][0]
                leg = route['legs'][0]

                return {
                    'distance_km': route['distance'] / 1000,
                    'duration_min': route['duration'] / 60,
                    'duration_traffic_min': route['duration'] / 60 * 1.3,  # Estimate with traffic
                    'polyline': route['geometry'] if geometry == 'polyline' else '',
                    'start_address': f'{origin[0]}, {origin[1]}',
                    'end_address': f'{destination[0]}, {destination[1]}',
                    'steps': [
                        {
                            'instruction': self._format_instruction(step),
                            'distance_m': step['distance'],
                            'duration_s': step['duration'],
                            'start_location': (
                                step['maneuver']['location'][1],
                                step['maneuver']['location'][0]
                            ) if 'maneuver' in step else None,
                            'end_location': None,
                        }
                        for step in leg['steps']
                    ] if steps else []
                }
        except requests.exceptions.Timeout:
            logger.warning(f"OSRM timeout for route: {origin} -> {destination}")
        except requests.exceptions.RequestException as e:
            logger.error(f"OSRM route error: {e}")
        except Exception as e:
            logger.error(f"Unexpected OSRM error: {e}")

        # Fallback to Haversine
        return self._fallback_route(origin, destination)

    def get_distance_matrix(
        self,
        origins: List[Tuple[float, float]],
        destinations: List[Tuple[float, float]],
        annotations: str = 'duration,distance'
    ) -> Dict[str, Any]:
        """
        Get distance/time matrix between multiple origins and destinations.

        Uses OSRM table endpoint for efficient batch calculation.

        Returns:
            {
                'rows': [[{distance_km, duration_min, status}, ...], ...],
                'origin_addresses': [...],
                'destination_addresses': [...]
            }
        """
        if not origins or not destinations:
            return self._fallback_matrix(origins, destinations)

        all_coords = origins + destinations
        coord_str = ';'.join(f"{lat},{lng}" for lng, lat in all_coords)

        # Sources are first N (origins), destinations are last M
        sources = ';'.join(str(i) for i in range(len(origins)))
        destinations_idx = ';'.join(str(i) for i in range(len(origins), len(all_coords)))

        url = f"{self.base_url}/table/v1/driving/{coord_str}"
        params = {
            'sources': sources,
            'destinations': destinations_idx,
            'annotations': annotations,
        }

        try:
            response = self.session.get(url, params=params, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            if data['code'] == 'Ok':
                rows = []
                for i, row in enumerate(data['durations']):
                    row_data = []
                    for j, duration in enumerate(row):
                        dist = data['distances'][i][j] if 'distances' in data else None
                        row_data.append({
                            'distance_km': dist / 1000 if dist is not None else None,
                            'duration_min': duration / 60 if duration is not None else None,
                            'duration_traffic_min': (duration / 60 * 1.3) if duration is not None else None,
                            'status': 'OK' if duration is not None else 'NOT_FOUND'
                        })
                    rows.append(row_data)

                return {
                    'rows': rows,
                    'origin_addresses': [f'{o[0]}, {o[1]}' for o in origins],
                    'destination_addresses': [f'{d[0]}, {d[1]}' for d in destinations]
                }
        except Exception as e:
            logger.error(f"OSRM distance matrix error: {e}")

        return self._fallback_matrix(origins, destinations)

    def snap_to_roads(self, path: List[Tuple[float, float]]) -> List[Dict[str, Any]]:
        """
        Snap GPS points to road network (map matching).

        Args:
            path: List of (lat, lng) tuples

        Returns:
            List of snapped points with original_index
        """
        if len(path) < 2:
            return [{'lat': p[0], 'lng': p[1], 'original_index': i} for i, p in enumerate(path)]

        coord_str = ';'.join(f"{lng},{lat}" for lat, lng in path)
        url = f"{self.base_url}/match/v1/driving/{coord_str}"

        params = {
            'geometries': 'polyline',
            'overview': 'full',
            'timestamps': None,
        }

        try:
            response = self.session.get(url, params=params, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            if data['code'] == 'Ok' and data['tracepoints']:
                return [
                    {
                        'lat': tp['location'][1],
                        'lng': tp['location'][0],
                        'original_index': tp.get('waypoint_index', i),
                        'matched': True
                    }
                    for i, tp in enumerate(data['tracepoints'])
                    if tp is not None
                ]
        except Exception as e:
            logger.error(f"OSRM map matching error: {e}")

        return [{'lat': p[0], 'lng': p[1], 'original_index': i, 'matched': False} for i, p in enumerate(path)]

    def _format_instruction(self, step: Dict) -> str:
        """Format OSRM step into human-readable instruction."""
        maneuver = step.get('maneuver', {})
        instruction = maneuver.get('instruction', '')

        # If no instruction, create from maneuver type
        if not instruction:
            mtype = maneuver.get('type', 'turn')
            modifier = maneuver.get('modifier', '')
            instruction = f"{modifier.capitalize()} {mtype}" if modifier else mtype.capitalize()

        return instruction

    def _fallback_route(self, origin: Tuple[float, float], destination: Tuple[float, float]) -> Dict:
        """Haversine-based fallback."""
        dist_km = haversine_distance(origin, destination)
        duration_min = estimate_travel_time(dist_km)

        return {
            'distance_km': dist_km,
            'duration_min': duration_min,
            'duration_traffic_min': duration_min * 1.5,
            'polyline': '',
            'start_address': f'{origin[0]}, {origin[1]}',
            'end_address': f'{destination[0]}, {destination[1]}',
            'steps': []
        }

    def _fallback_matrix(self, origins: List, destinations: List) -> Dict:
        """Haversine fallback for matrix."""
        rows = []
        for origin in origins:
            row = []
            for dest in destinations:
                dist_km = haversine_distance(origin, dest)
                row.append({
                    'distance_km': dist_km,
                    'duration_min': estimate_travel_time(dist_km),
                    'duration_traffic_min': estimate_travel_time(dist_km, 20),
                    'status': 'OK'
                })
            rows.append(row)

        return {
            'rows': rows,
            'origin_addresses': [f'{o[0]}, {o[1]}' for o in origins],
            'destination_addresses': [f'{d[0]}, {d[1]}' for d in destinations]
        }


# =============================================================================
# LEAFLET TILE SERVICE (Frontend Map Tiles)
# =============================================================================

class LeafletTileService:
    """
    Provides tile layer URLs for Leaflet maps.

    Supports multiple free tile providers:
    - OpenStreetMap Standard
    - OpenStreetMap Humanitarian
    - CartoDB (light/dark)
    - Stadia Maps (requires free API key)
    """

    TILE_PROVIDERS = {
        'osm': {
            'name': 'OpenStreetMap',
            'url': 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
            'attribution': '© OpenStreetMap contributors',
            'max_zoom': 19,
            'subdomains': 'abc',
        },
        'osm_humanitarian': {
            'name': 'OSM Humanitarian',
            'url': 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
            'attribution': '© OpenStreetMap contributors, Humanitarian OSM Team',
            'max_zoom': 19,
            'subdomains': 'abc',
        },
        'carto_light': {
            'name': 'CartoDB Light',
            'url': 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
            'attribution': '© OpenStreetMap contributors, © CARTO',
            'max_zoom': 20,
            'subdomains': 'abcd',
        },
        'carto_dark': {
            'name': 'CartoDB Dark',
            'url': 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
            'attribution': '© OpenStreetMap contributors, © CARTO',
            'max_zoom': 20,
            'subdomains': 'abcd',
        },
        'stadia_alidade': {
            'name': 'Stadia Alidade Smooth',
            'url': 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png',
            'attribution': '© Stadia Maps, © OpenMapTiles, © OpenStreetMap contributors',
            'max_zoom': 20,
            'requires_key': True,
        },
    }

    @classmethod
    def get_tile_config(cls, provider: str = 'osm') -> Dict:
        """Get tile configuration for a provider."""
        return cls.TILE_PROVIDERS.get(provider, cls.TILE_PROVIDERS['osm'])

    @classmethod
    def get_default(cls) -> Dict:
        """Get default tile config (OSM Standard)."""
        return cls.TILE_PROVIDERS['osm']


# =============================================================================
# COMPOSITE MAPS SERVICE (Drop-in Replacement for Google Maps)
# =============================================================================

class CompositeMapsService:
    """
    Drop-in replacement for GoogleMapsService using free OSM services.

    Combines:
    - OSMGeocodingService for geocoding/autocomplete
    - OSRMRoutingService for routing/matrix
    - Haversine for fallback

    Same interface as GoogleMapsService for easy migration.
    """

    def __init__(self):
        self.geocoder = OSMGeocodingService()
        self.router = OSRMRoutingService()

    # Geocoding methods
    def geocode(self, address: str, language: str = 'en') -> Dict:
        return self.geocoder.geocode(address, language)

    def reverse_geocode(self, lat: float, lng: float, language: str = 'en') -> Dict:
        return self.geocoder.reverse_geocode(lat, lng, language)

    def autocomplete(self, input_text: str, language: str = 'en') -> List:
        return self.geocoder.autocomplete(input_text, language)

    def get_place_details(self, place_id: str, language: str = 'en') -> Dict:
        return self.geocoder.get_place_details(place_id, language)

    # Routing methods
    def get_directions(
        self,
        origin: Tuple[float, float],
        destination: Tuple[float, float],
        mode: str = 'driving',
        alternatives: bool = True,
        avoid: List = None,
        language: str = 'en'
    ) -> Dict:
        return self.router.get_route(origin, destination, alternatives=alternatives)

    def get_distance_matrix(
        self,
        origins: List[Tuple[float, float]],
        destinations: List[Tuple[float, float]],
        mode: str = 'driving',
        language: str = 'en'
    ) -> Dict:
        return self.router.get_distance_matrix(origins, destinations)

    def snap_to_roads(self, path: List[Tuple[float, float]]) -> List:
        return self.router.snap_to_roads(path)

    # Utility methods
    @staticmethod
    def haversine_distance(origin: Tuple[float, float], destination: Tuple[float, float]) -> float:
        return haversine_distance(origin, destination)

    # Backward compatibility aliases
    def places_autocomplete(self, input_text: str, session_token: str = None) -> List:
        return self.autocomplete(input_text)

    def calculate_route(self, origin, destination, mode='driving'):
        return self.get_directions(origin, destination, mode=mode)

    def distance_matrix(self, origins, destinations, mode='driving'):
        return self.get_distance_matrix(origins, destinations, mode=mode)


# =============================================================================
# SINGLETON INSTANCES
# =============================================================================

# Primary service instance (use this in views)
maps_service = CompositeMapsService()

# Individual services for advanced use
osm_geocoder = OSMGeocodingService()
osrm_router = OSRMRoutingService()
leaflet_tiles = LeafletTileService()