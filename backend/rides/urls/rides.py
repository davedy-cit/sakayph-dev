"""
General ride endpoints (shared between passenger and driver).
"""
from django.urls import path
from rides.views import RideViewSet, RideLegViewSet

urlpatterns = [
    # Ride details
    path('<uuid:ride_id>/', RideViewSet.as_view({'get': 'retrieve'}), name='ride-detail'),
    path('<uuid:ride_id>/legs/', RideLegViewSet.as_view({'get': 'list'}), name='ride-legs'),
    path('<uuid:ride_id>/legs/<int:leg_no>/', RideLegViewSet.as_view({'get': 'retrieve'}), name='ride-leg-detail'),

    # Real-time tracking (WebSocket endpoint info)
    path('<uuid:ride_id>/tracking/ws-info/', RideViewSet.as_view({'get': 'ws_info'}), name='ride-ws-info'),
]