"""
Core API Views for Sakay.ph
Maps/Geocoding endpoints using free OSM services (no credit card required)
"""
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from core.osm_services import maps_service, osm_geocoder, osrm_router
import logging

logger = logging.getLogger(__name__)


# =============================================================================
# GEOCODING ENDPOINTS
# =============================================================================

@api_view(['GET'])
@permission_classes([AllowAny])
def geocode(request):
    """
    Convert address to coordinates.

    Query Parameters:
        - address (required): Address string to geocode
        - language (optional): Language code (default: 'en')

    Returns:
        {
            "lat": float,
            "lng": float,
            "formatted_address": str,
            "place_id": str,
            "address_components": dict
        }
    """
    address = request.GET.get('address', '').strip()
    language = request.GET.get('language', 'en')

    if not address:
        return Response(
            {'error': 'address parameter is required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    if len(address) < 2:
        return Response(
            {'error': 'address too short'},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        result = maps_service.geocode(address, language)
        return Response(result)
    except Exception as e:
        logger.error(f"Geocode error: {e}")
        return Response(
            {'error': 'Geocoding service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


@api_view(['GET'])
@permission_classes([AllowAny])
def reverse_geocode(request):
    """
    Convert coordinates to address.

    Query Parameters:
        - lat (required): Latitude
        - lng (required): Longitude
        - language (optional): Language code (default: 'en')

    Returns:
        {
            "formatted_address": str,
            "place_id": str,
            "address_components": dict
        }
    """
    try:
        lat = float(request.GET.get('lat', 0))
        lng = float(request.GET.get('lng', 0))
    except (ValueError, TypeError):
        return Response(
            {'error': 'Invalid lat/lng parameters'},
            status=status.HTTP_400_BAD_REQUEST
        )

    language = request.GET.get('language', 'en')

    # Validate coordinates
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
        return Response(
            {'error': 'Invalid coordinates'},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        result = maps_service.reverse_geocode(lat, lng, language)
        return Response(result)
    except Exception as e:
        logger.error(f"Reverse geocode error: {e}")
        return Response(
            {'error': 'Reverse geocoding service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


@api_view(['GET'])
@permission_classes([AllowAny])
def places_autocomplete(request):
    """
    Get place predictions for autocomplete.

    Query Parameters:
        - input (required): Search text (min 2 chars)
        - language (optional): Language code (default: 'en')
        - limit (optional): Max results (default: 5, max: 10)
        - session_token (optional): Session token for billing optimization

    Returns:
        {
            "predictions": [
                {
                    "place_id": str,
                    "description": str,
                    "lat": float,
                    "lng": float,
                    "types": str,
                    "importance": float
                }
            ]
        }
    """
    input_text = request.GET.get('input', '').strip()
    language = request.GET.get('language', 'en')
    limit = min(int(request.GET.get('limit', 5)), 10)
    session_token = request.GET.get('session_token')

    if not input_text or len(input_text) < 2:
        return Response({'predictions': []})

    try:
        predictions = maps_service.autocomplete(input_text, language)
        # Limit results
        predictions = predictions[:limit]
        return Response({'predictions': predictions})
    except Exception as e:
        logger.error(f"Autocomplete error: {e}")
        return Response(
            {'predictions': [], 'error': 'Autocomplete service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


@api_view(['GET'])
@permission_classes([AllowAny])
def place_details(request):
    """
    Get detailed place information by place_id.

    Query Parameters:
        - place_id (required): Place ID from autocomplete/geocode
        - language (optional): Language code (default: 'en')

    Returns:
        Place details object
    """
    place_id = request.GET.get('place_id', '').strip()
    language = request.GET.get('language', 'en')

    if not place_id:
        return Response(
            {'error': 'place_id parameter is required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        result = maps_service.get_place_details(place_id, language)
        return Response(result)
    except Exception as e:
        logger.error(f"Place details error: {e}")
        return Response(
            {'error': 'Place details service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


# =============================================================================
# ROUTING ENDPOINTS
# =============================================================================

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def calculate_route(request):
    """
    Calculate route between two points.

    Request Body:
        {
            "origin": [lat, lng],        // required
            "destination": [lat, lng],   // required
            "mode": "driving",           // optional: driving, walking, cycling
            "alternatives": true,        // optional
            "avoid": []                  // optional: tolls, highways, ferries
        }

    Returns:
        {
            "distance_km": float,
            "duration_min": float,
            "duration_traffic_min": float,
            "polyline": str,
            "start_address": str,
            "end_address": str,
            "steps": [...]
        }
    """
    data = request.data
    origin = data.get('origin')
    destination = data.get('destination')
    mode = data.get('mode', 'driving')
    alternatives = data.get('alternatives', True)
    avoid = data.get('avoid', [])

    if not origin or not destination:
        return Response(
            {'error': 'origin and destination are required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        # Validate coordinates
        origin = [float(origin[0]), float(origin[1])]
        destination = [float(destination[0]), float(destination[1])]
    except (ValueError, TypeError, IndexError):
        return Response(
            {'error': 'Invalid origin/destination format. Use [lat, lng]'},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Validate coordinate ranges
    for coord in [origin, destination]:
        if not (-90 <= coord[0] <= 90) or not (-180 <= coord[1] <= 180):
            return Response(
                {'error': 'Invalid coordinates'},
                status=status.HTTP_400_BAD_REQUEST
            )

    try:
        result = maps_service.get_directions(
            origin=tuple(origin),
            destination=tuple(destination),
            mode=mode,
            alternatives=alternatives
        )
        return Response(result)
    except Exception as e:
        logger.error(f"Calculate route error: {e}")
        return Response(
            {'error': 'Routing service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def distance_matrix(request):
    """
    Calculate distance/time matrix between multiple points.

    Request Body:
        {
            "origins": [[lat, lng], ...],       // required, max 25
            "destinations": [[lat, lng], ...],  // required, max 25
            "mode": "driving"                   // optional
        }

    Returns:
        {
            "rows": [[{distance_km, duration_min, status}, ...], ...],
            "origin_addresses": [...],
            "destination_addresses": [...]
        }
    """
    data = request.data
    origins = data.get('origins', [])
    destinations = data.get('destinations', [])
    mode = data.get('mode', 'driving')

    if not origins or not destinations:
        return Response(
            {'error': 'origins and destinations are required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Limit to prevent abuse
    max_points = 25
    if len(origins) > max_points or len(destinations) > max_points:
        return Response(
            {'error': f'Maximum {max_points} origins and destinations allowed'},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        # Validate all coordinates
        validated_origins = []
        for o in origins:
            validated_origins.append([float(o[0]), float(o[1])])

        validated_destinations = []
        for d in destinations:
            validated_destinations.append([float(d[0]), float(d[1])])

        result = maps_service.get_distance_matrix(
            origins=[tuple(o) for o in validated_origins],
            destinations=[tuple(d) for d in validated_destinations],
            mode=mode
        )
        return Response(result)
    except (ValueError, TypeError, IndexError) as e:
        return Response(
            {'error': 'Invalid coordinate format. Use [[lat, lng], ...]'},
            status=status.HTTP_400_BAD_REQUEST
        )
    except Exception as e:
        logger.error(f"Distance matrix error: {e}")
        return Response(
            {'error': 'Distance matrix service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def snap_to_roads(request):
    """
    Snap GPS points to road network (map matching).

    Request Body:
        {
            "path": [[lat, lng], ...]  // required, min 2 points
        }

    Returns:
        [
            {"lat": float, "lng": float, "original_index": int, "matched": bool}
        ]
    """
    data = request.data
    path = data.get('path', [])

    if not path or len(path) < 2:
        return Response(
            {'error': 'path with at least 2 points is required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        validated_path = []
        for p in path:
            validated_path.append([float(p[0]), float(p[1])])

        result = maps_service.snap_to_roads([tuple(p) for p in validated_path])
        return Response(result)
    except (ValueError, TypeError, IndexError):
        return Response(
            {'error': 'Invalid path format. Use [[lat, lng], ...]'},
            status=status.HTTP_400_BAD_REQUEST
        )
    except Exception as e:
        logger.error(f"Snap to roads error: {e}")
        return Response(
            {'error': 'Map matching service unavailable'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


# =============================================================================
# TILE CONFIGURATION ENDPOINT (for Frontend)
# =============================================================================

@api_view(['GET'])
@permission_classes([AllowAny])
def map_tiles_config(request):
    """
    Get map tile configuration for Leaflet frontend.

    Query Parameters:
        - provider (optional): Tile provider (default: 'osm')

    Returns:
        {
            "url": str,
            "attribution": str,
            "max_zoom": int,
            "subdomains": str,
            "provider_name": str
        }
    """
    from core.osm_services import LeafletTileService

    provider = request.GET.get('provider', 'osm')
    config = LeafletTileService.get_tile_config(provider)

    return Response({
        'url': config['url'],
        'attribution': config['attribution'],
        'max_zoom': config['max_zoom'],
        'subdomains': config.get('subdomains', 'abc'),
        'provider_name': config['name'],
        'requires_key': config.get('requires_key', False),
    })


# =============================================================================
# HEALTH CHECK ENDPOINT
# =============================================================================

@api_view(['GET'])
@permission_classes([AllowAny])
def maps_health_check(request):
    """
    Health check for maps services.

    Returns:
        {
            "geocoding": "ok|degraded|down",
            "routing": "ok|degraded|down",
            "tiles": "ok",
            "provider": "osm"
        }
    """
    health = {
        'provider': 'osm',
        'geocoding': 'ok',
        'routing': 'ok',
        'tiles': 'ok',
    }

    # Test geocoding
    try:
        result = osm_geocoder.geocode('Manila')
        if not result.get('lat'):
            health['geocoding'] = 'degraded'
    except Exception:
        health['geocoding'] = 'down'

    # Test routing
    try:
        result = osrm_router.get_route((14.5995, 120.9842), (14.5547, 121.0244))
        if not result.get('distance_km'):
            health['routing'] = 'degraded'
    except Exception:
        health['routing'] = 'down'

    status_code = status.HTTP_200_OK
    if 'down' in health.values():
        status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    elif 'degraded' in health.values():
        status_code = status.HTTP_200_OK  # Still OK, just degraded

    return Response(health, status=status_code)