"""
URLs for safety app - SOS Bantay emergency alerts.
"""
from django.urls import path
from safety.views import TrustedContactViewSet, SOSAlertViewSet

urlpatterns = [
    # Trusted contacts
    path('trusted-contacts/', TrustedContactViewSet.as_view({
        'get': 'list',
        'post': 'create',
    }), name='safety-trusted-contacts'),

    # SOS alerts
    path('alerts/', SOSAlertViewSet.as_view({
        'get': 'list',
        'post': 'create',
    }), name='safety-sos-alerts'),

    path('alerts/<uuid:pk>/resolve/', SOSAlertViewSet.as_view({
        'post': 'resolve',
    }), name='safety-sos-resolve'),
]
