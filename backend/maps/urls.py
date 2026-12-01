# Maps URL Configuration
from django.urls import path
from .views import (
    AutocompleteView,
    PlaceDetailsView,
    CalculateRouteView,
    DistanceMatrixView,
    GeocodeView,
    MapsHealthView,
    TileConfigView,
)

urlpatterns = [
    path('autocomplete/', AutocompleteView.as_view(), name='maps-autocomplete'),
    path('place-details/', PlaceDetailsView.as_view(), name='maps-place-details'),
    path('calculate-route/', CalculateRouteView.as_view(), name='maps-calculate-route'),
    path('distance-matrix/', DistanceMatrixView.as_view(), name='maps-distance-matrix'),
    path('geocode/', GeocodeView.as_view(), name='maps-geocode'),
    path('health/', MapsHealthView.as_view(), name='maps-health'),
    path('tiles/config/', TileConfigView.as_view(), name='maps-tile-config'),
]