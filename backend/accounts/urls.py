"""
URLs for accounts app.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AuthViewSet, CustomTokenObtainPairView, CustomTokenRefreshView,
    UserProfileViewSet, PassengerProfileViewSet, DriverProfileViewSet,
    user_dashboard,
)

# Auth routes
auth_router = DefaultRouter()
auth_router.register(r'', AuthViewSet, basename='auth')

# Profile routes
profile_router = DefaultRouter()
profile_router.register(r'user', UserProfileViewSet, basename='user-profile')
profile_router.register(r'passenger', PassengerProfileViewSet, basename='passenger-profile')
profile_router.register(r'driver', DriverProfileViewSet, basename='driver-profile')

urlpatterns = [
    # JWT token endpoints
    path('token/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', CustomTokenRefreshView.as_view(), name='token_refresh'),

    # Auth endpoints
    path('register/', AuthViewSet.as_view({'post': 'register'}), name='register'),
    path('login/', AuthViewSet.as_view({'post': 'login'}), name='login'),
    path('otp/request/', AuthViewSet.as_view({'post': 'request_otp'}), name='request_otp'),
    path('otp/verify/', AuthViewSet.as_view({'post': 'verify_otp'}), name='verify_otp'),
    path('logout/', AuthViewSet.as_view({'post': 'logout'}), name='logout'),

    # Profile endpoints
    path('me/', user_dashboard, name='user-dashboard'),
    path('profile/', include(profile_router.urls)),

    # Passenger specific
    path('passenger/me/', PassengerProfileViewSet.as_view({'get': 'me'}), name='passenger-me'),
    path('passenger/update/', PassengerProfileViewSet.as_view({'put': 'update_profile', 'patch': 'update_profile'}), name='passenger-update'),
    path('passenger/emergency-contacts/add/', PassengerProfileViewSet.as_view({'post': 'add_emergency_contact'}), name='passenger-add-emergency-contact'),
    path('passenger/emergency-contacts/remove/', PassengerProfileViewSet.as_view({'delete': 'remove_emergency_contact'}), name='passenger-remove-emergency-contact'),

    # Driver specific
    path('driver/me/', DriverProfileViewSet.as_view({'get': 'me'}), name='driver-me'),
    path('driver/register/', DriverProfileViewSet.as_view({'post': 'register_driver'}), name='driver-register'),
    path('driver/update/', DriverProfileViewSet.as_view({'put': 'update_profile', 'patch': 'update_profile'}), name='driver-update'),
    path('driver/go-online/', DriverProfileViewSet.as_view({'post': 'go_online'}), name='driver-go-online'),
    path('driver/go-offline/', DriverProfileViewSet.as_view({'post': 'go_offline'}), name='driver-go-offline'),
    path('driver/location/', DriverProfileViewSet.as_view({'post': 'update_location'}), name='driver-update-location'),
    path('driver/accredit/', DriverProfileViewSet.as_view({'post': 'accredit'}), name='driver-accredit'),
]