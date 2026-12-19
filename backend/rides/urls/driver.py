"""
Driver ride endpoints.
"""
from django.urls import path
from rides.views import DriverRideViewSet, DriverEarningsViewSet, PakyawanGroupViewSet

urlpatterns = [
    # Ride requests
    path('requests/', DriverRideViewSet.as_view({'get': 'list_requests'}), name='driver-ride-requests'),
    path('requests/<uuid:ride_id>/', DriverRideViewSet.as_view({'get': 'retrieve_request'}), name='driver-ride-request-detail'),
    path('requests/<uuid:ride_id>/accept/', DriverRideViewSet.as_view({'post': 'accept'}), name='driver-accept-ride'),
    path('requests/<uuid:ride_id>/decline/', DriverRideViewSet.as_view({'post': 'decline'}), name='driver-decline-ride'),

    # Active rides
    path('', DriverRideViewSet.as_view({'get': 'list_active'}), name='driver-active-rides'),
    path('history/', DriverRideViewSet.as_view({'get': 'list_history'}), name='driver-ride-history'),
    path('<uuid:ride_id>/', DriverRideViewSet.as_view({'get': 'retrieve'}), name='driver-ride-detail'),
    path('<uuid:ride_id>/start/', DriverRideViewSet.as_view({'post': 'start'}), name='driver-start-ride'),
    path('<uuid:ride_id>/end/', DriverRideViewSet.as_view({'post': 'end'}), name='driver-end-ride'),
    path('<uuid:ride_id>/cancel/', DriverRideViewSet.as_view({'post': 'cancel'}), name='driver-cancel-ride'),
    path('<uuid:ride_id>/rate-passenger/', DriverRideViewSet.as_view({'post': 'rate_passenger'}), name='driver-rate-passenger'),

    # Pakyawan share-ride (driver)
    path('pakyawan/groups/', PakyawanGroupViewSet.as_view({'get': 'list'}), name='driver-pakyawan-groups'),
    path('pakyawan/groups/<uuid:pk>/match/', PakyawanGroupViewSet.as_view({'post': 'match_driver'}), name='driver-pakyawan-match'),

    # Earnings
    path('earnings/', DriverEarningsViewSet.as_view({'get': 'summary'}), name='driver-earnings-summary'),
    path('earnings/history/', DriverEarningsViewSet.as_view({'get': 'history'}), name='driver-earnings-history'),
    path('earnings/payout/', DriverEarningsViewSet.as_view({'post': 'request_payout'}), name='driver-request-payout'),
    path('earnings/payout/history/', DriverEarningsViewSet.as_view({'get': 'payout_history'}), name='driver-payout-history'),
]