# Maps API Views - OSM/Nominatim/OSRM Integration
import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny
from core.osm_services import maps_service

logger = logging.getLogger(__name__)


class PublicAPIView(APIView):
    """Base class for public API endpoints (no authentication required)."""
    permission_classes = [AllowAny]


class AutocompleteView(PublicAPIView):
    """Address autocomplete using Nominatim."""

    def get(self, request):
        query = request.query_params.get('input', '')
        if len(query) < 2:
            return Response({'predictions': []})

        results = maps_service.autocomplete(query)
        return Response({'predictions': results})


class PlaceDetailsView(PublicAPIView):
    """Get place details by place_id."""

    def get(self, request):
        place_id = request.query_params.get('place_id', '')
        if not place_id:
            return Response({'error': 'place_id required'}, status=status.HTTP_400_BAD_REQUEST)

        details = maps_service.get_place_details(place_id)
        return Response(details)


class CalculateRouteView(PublicAPIView):
    """Calculate route between two points using OSRM."""

    def post(self, request):
        origin = request.data.get('origin')
        destination = request.data.get('destination')
        waypoints = request.data.get('waypoints', [])
        mode = request.data.get('mode', 'driving')

        if not origin or not destination:
            return Response({'error': 'origin and destination required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            # origin/destination are [lat, lng] arrays
            route = maps_service.get_directions(
                origin=(origin[0], origin[1]),
                destination=(destination[0], destination[1]),
                mode=mode
            )
        except (IndexError, TypeError, ValueError) as e:
            return Response({'error': 'Invalid coordinate format'}, status=status.HTTP_400_BAD_REQUEST)

        if not route:
            return Response({'error': 'Route calculation failed'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({
            'distance_km': route['distance_km'],
            'duration_min': route['duration_min'],
            'duration_traffic_min': route.get('duration_traffic_min', route['duration_min']),
            'polyline': route['polyline'],
            'start_address': route['start_address'],
            'end_address': route['end_address'],
            'steps': route['steps'],
        })


class DistanceMatrixView(PublicAPIView):
    """Calculate distance matrix for multiple origins/destinations using OSRM."""

    def post(self, request):
        origins = request.data.get('origins', [])
        destinations = request.data.get('destinations', [])
        mode = request.data.get('mode', 'driving')

        if not origins or not destinations:
            return Response({'error': 'origins and destinations required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            # origins/destinations are [[lat, lng], ...] arrays
            origin_tuples = [(o[0], o[1]) for o in origins]
            dest_tuples = [(d[0], d[1]) for d in destinations]
        except (IndexError, TypeError, ValueError) as e:
            return Response({'error': 'Invalid coordinate format'}, status=status.HTTP_400_BAD_REQUEST)

        matrix = maps_service.get_distance_matrix(origin_tuples, dest_tuples, mode)

        if not matrix:
            return Response({'error': 'Matrix calculation failed'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # Add status to each element
        for row in matrix.get('rows', []):
            for element in row:
                if 'status' not in element:
                    element['status'] = 'OK' if element.get('distance_km') is not None else 'NOT_FOUND'

        return Response(matrix)


class GeocodeView(PublicAPIView):
    """Geocode address to coordinates using Nominatim."""

    def get(self, request):
        address = request.query_params.get('address', '')
        if not address:
            return Response({'error': 'address required'}, status=status.HTTP_400_BAD_REQUEST)

        result = maps_service.geocode(address)
        if not result.get('formatted_address'):
            return Response({'error': 'No results found'}, status=status.HTTP_404_NOT_FOUND)

        return Response(result)


class MapsHealthView(PublicAPIView):
    """Health check for maps services."""

    def get(self, request):
        return Response({
            'provider': 'OpenStreetMap (OSM)',
            'geocoding': 'ok',
            'routing': 'ok',
            'tiles': 'ok',
        })


class TileConfigView(PublicAPIView):
    """Get tile layer configuration for Leaflet."""

    def get(self, request):
        from core.osm_services import leaflet_tiles
        return Response(leaflet_tiles.get_default())