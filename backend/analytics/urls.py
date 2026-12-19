"""
URLs for analytics app - Surge Period, Ratings, Admin Dashboard.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from analytics.views import (
    SurgePeriodViewSet,
    RatingViewSet,
    AdminDashboardViewSet,
    WeatherAlertViewSet,
    AutoSurgeTriggerViewSet,
    SurgeNotificationViewSet,
    PassengerReportsViewSet,
)

router = DefaultRouter()
router.register(r'surge-periods', SurgePeriodViewSet, basename='surge-period')
router.register(r'ratings', RatingViewSet, basename='rating')
router.register(r'weather-alerts', WeatherAlertViewSet, basename='weather-alert')
router.register(r'auto-surge-triggers', AutoSurgeTriggerViewSet, basename='auto-surge-trigger')
router.register(r'surge-notifications', SurgeNotificationViewSet, basename='surge-notification')

urlpatterns = [
    # Admin Dashboard endpoints (must come before router include to avoid conflicts)
    path('admin/dashboard/', AdminDashboardViewSet.as_view({'get': 'list'}), name='admin-dashboard'),
    path('admin/dashboard/driver-performance/', AdminDashboardViewSet.as_view({'get': 'driver_performance'}), name='admin-driver-performance'),
    path('admin/dashboard/surge-summary/', AdminDashboardViewSet.as_view({'get': 'surge_summary'}), name='admin-surge-summary'),
    path('admin/dashboard/pending-accreditations/', AdminDashboardViewSet.as_view({'get': 'pending_accreditations'}), name='admin-pending-accreditations'),

    # Rating actions (must come before router include to avoid pk="rate-ride" conflict)
    path('ratings/rate-ride/', RatingViewSet.as_view({'post': 'rate_ride'}), name='rating-rate-ride'),
    path('ratings/my-ratings/', RatingViewSet.as_view({'get': 'my_ratings'}), name='rating-my-ratings'),
    path('ratings/received-ratings/', RatingViewSet.as_view({'get': 'received_ratings'}), name='rating-received-ratings'),

    # Weather alert actions
    path('weather-alerts/active/', WeatherAlertViewSet.as_view({'get': 'active'}), name='weather-alert-active'),

    # Auto surge trigger actions
    path('auto-surge-triggers/{lookup}/test-trigger/', AutoSurgeTriggerViewSet.as_view({'post': 'test_trigger'}), name='auto-surge-trigger-test'),

    # Passenger reports endpoints
    path('passenger/reports/', PassengerReportsViewSet.as_view({'get': 'list'}), name='passenger-reports-summary'),
    path('passenger/reports/history/', PassengerReportsViewSet.as_view({'get': 'history'}), name='passenger-reports-history'),
    path('passenger/reports/spending/', PassengerReportsViewSet.as_view({'get': 'spending'}), name='passenger-reports-spending'),

    path('', include(router.urls)),
]