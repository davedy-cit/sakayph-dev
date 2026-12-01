"""
Core URL Configuration for Sakay.ph
Maps/Geocoding API endpoints using free OSM services
"""
from django.urls import path
from . import views

app_name = 'core'

urlpatterns = [
    # =========================================================================
    # GEOCODING ENDPOINTS
    # =========================================================================

    # Convert address to coordinates
    # GET /api/v1/core/geocode/?address=SM Megamall, Mandaluyong
    path('geocode/', views.geocode, name='geocode'),

    # Convert coordinates to address
    # GET /api/v1/core/reverse-geocode/?lat=14.5995&lng=120.9842
    path('reverse-geocode/', views.reverse_geocode, name='reverse-geocode'),

    # Address autocomplete for search inputs
    # GET /api/v1/core/autocomplete/?input=SM Mega&limit=5
    path('autocomplete/', views.places_autocomplete, name='places-autocomplete'),

    # Get place details by place_id
    # GET /api/v1/core/place-details/?place_id=12345
    path('place-details/', views.place_details, name='place-details'),

    # =========================================================================
    # ROUTING ENDPOINTS (Authenticated)
    # =========================================================================

    # Calculate route between two points
    # POST /api/v1/core/calculate-route/
    # Body: {"origin": [lat, lng], "destination": [lat, lng]}
    path('calculate-route/', views.calculate_route, name='calculate-route'),

    # Distance matrix for multiple points
    # POST /api/v1/core/distance-matrix/
    # Body: {"origins": [[lat, lng]], "destinations": [[lat, lng]]}
    path('distance-matrix/', views.distance_matrix, name='distance-matrix'),

    # Snap GPS points to roads (map matching)
    # POST /api/v1/core/snap-to-roads/
    # Body: {"path": [[lat, lng], ...]}
    path('snap-to-roads/', views.snap_to_roads, name='snap-to-roads'),

    # =========================================================================
    # MAP CONFIGURATION (for Frontend)
    # =========================================================================

    # Get Leaflet tile configuration
    # GET /api/v1/core/map-tiles/?provider=osm
    path('map-tiles/', views.map_tiles_config, name='map-tiles-config'),

    # =========================================================================
    # HEALTH CHECK
    # =========================================================================

    # Health check for maps services
    # GET /api/v1/core/health/
    path('health/', views.maps_health_check, name='maps-health'),
]