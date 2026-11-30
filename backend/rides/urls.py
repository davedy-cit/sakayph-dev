"""
URLs for rides app - split into passenger, driver, and general ride endpoints.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter

# Passenger ride endpoints
passenger_router = DefaultRouter()
# passenger_router.register(r'rides', PassengerRideViewSet, basename='passenger-rides')

# Driver ride endpoints
driver_router = DefaultRouter()
# driver_router.register(r'rides', DriverRideViewSet, basename='driver-rides')

# General ride endpoints
ride_router = DefaultRouter()
# ride_router.register(r'', RideViewSet, basename='rides')

urlpatterns = [
    # Passenger endpoints
    path('passenger/', include(([
        path('rides/', include('rides.urls.passenger')),
    ], 'passenger'))),

    # Driver endpoints
    path('driver/', include(([
        path('rides/', include('rides.urls.driver')),
    ], 'driver'))),

    # General ride endpoints
    path('', include(([
        path('rides/', include('rides.urls.rides')),
    ], 'rides'))),
]