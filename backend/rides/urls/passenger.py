"""
Passenger ride endpoints.
"""
from django.urls import path
from rides.views import (
    PassengerRideViewSet, PassengerBookingViewSet,
    PassengerTrackingViewSet, PassengerHistoryViewSet,
    PakyawanGroupViewSet
)

urlpatterns = [
    # Booking
    path('book/', PassengerBookingViewSet.as_view({'post': 'create'}), name='passenger-book-ride'),
    path('book/trip-chain/', PassengerBookingViewSet.as_view({'post': 'create_trip_chain'}), name='passenger-book-trip-chain'),
    path('book/estimate/', PassengerBookingViewSet.as_view({'post': 'estimate_fare'}), name='passenger-estimate-fare'),
    path('modes/', PassengerBookingViewSet.as_view({'get': 'available_modes'}), name='passenger-available-modes'),

    # Ride management
    path('rides/', PassengerRideViewSet.as_view({'get': 'list'}), name='passenger-ride-list'),
    path('rides/<uuid:ride_id>/', PassengerRideViewSet.as_view({'get': 'retrieve'}), name='passenger-ride-detail'),
    path('rides/<uuid:ride_id>/cancel/', PassengerRideViewSet.as_view({'post': 'cancel'}), name='passenger-cancel-ride'),
    path('rides/<uuid:ride_id>/rate/', PassengerRideViewSet.as_view({'post': 'rate'}), name='passenger-rate-ride'),

    # Tracking
    path('rides/<uuid:ride_id>/track/', PassengerTrackingViewSet.as_view({'get': 'track'}), name='passenger-track-ride'),
    path('rides/<uuid:ride_id>/share/', PassengerTrackingViewSet.as_view({'post': 'share_trip'}), name='passenger-share-trip'),
    path('rides/<uuid:ride_id>/sos/', PassengerTrackingViewSet.as_view({'post': 'trigger_sos'}), name='passenger-trigger-sos'),

    # Pakyawan share-ride
    path('pakyawan/groups/', PakyawanGroupViewSet.as_view({'get': 'list', 'post': 'create_group'}), name='passenger-pakyawan-groups'),
    path('pakyawan/groups/<uuid:pk>/', PakyawanGroupViewSet.as_view({'get': 'retrieve'}), name='passenger-pakyawan-group-detail'),
    path('pakyawan/groups/<uuid:pk>/join/', PakyawanGroupViewSet.as_view({'post': 'join'}), name='passenger-pakyawan-join'),
    path('pakyawan/groups/<uuid:pk>/fare-shares/', PakyawanGroupViewSet.as_view({'get': 'fare_shares'}), name='passenger-pakyawan-fare-shares'),
    path('pakyawan/groups/<uuid:pk>/match-driver/', PakyawanGroupViewSet.as_view({'post': 'match_driver'}), name='passenger-pakyawan-match-driver'),
    path('pakyawan/groups/<uuid:pk>/decline/', PakyawanGroupViewSet.as_view({'post': 'decline'}), name='passenger-pakyawan-decline'),
    path('pakyawan/groups/<uuid:pk>/pay-share/', PakyawanGroupViewSet.as_view({'post': 'pay_share'}), name='passenger-pakyawan-pay-share'),
    path('pakyawan/groups/<uuid:pk>/start/', PakyawanGroupViewSet.as_view({'post': 'start'}), name='passenger-pakyawan-start'),
    path('pakyawan/groups/<uuid:pk>/ask-start/', PakyawanGroupViewSet.as_view({'post': 'ask_start'}), name='passenger-pakyawan-ask-start'),
    path('pakyawan/groups/<uuid:pk>/vote-start/', PakyawanGroupViewSet.as_view({'post': 'vote_start'}), name='passenger-pakyawan-vote-start'),
    path('pakyawan/groups/<uuid:pk>/force-start/', PakyawanGroupViewSet.as_view({'post': 'force_start'}), name='passenger-pakyawan-force-start'),
    path('pakyawan/groups/<uuid:pk>/complete/', PakyawanGroupViewSet.as_view({'post': 'complete'}), name='passenger-pakyawan-complete'),
    path('pakyawan/groups/<uuid:pk>/leave/', PakyawanGroupViewSet.as_view({'post': 'leave_group'}), name='passenger-pakyawan-leave'),
    path('pakyawan/groups/<uuid:pk>/cancel/', PakyawanGroupViewSet.as_view({'post': 'cancel_group'}), name='passenger-pakyawan-cancel'),
    path('pakyawan/groups/<uuid:pk>/transfer-ownership/', PakyawanGroupViewSet.as_view({'post': 'transfer_ownership'}), name='passenger-pakyawan-transfer-ownership'),

    # History
    path('history/', PassengerHistoryViewSet.as_view({'get': 'list'}), name='passenger-history'),
    path('history/<uuid:ride_id>/receipt/', PassengerHistoryViewSet.as_view({'get': 'receipt'}), name='passenger-receipt'),
]