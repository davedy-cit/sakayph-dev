"""
Pytest configuration and fixtures for Sakay.ph tests.
"""
import pytest
from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from django.conf import settings

User = get_user_model()


@pytest.fixture
def debug_settings():
    """Enable DEBUG mode for tests that need it (e.g., OTP in response)."""
    original_debug = settings.DEBUG
    settings.DEBUG = True
    yield
    settings.DEBUG = original_debug


@pytest.fixture
def api_client():
    """API client fixture."""
    return APIClient()


@pytest.fixture
def user_data():
    """User data fixture."""
    return {
        'phone': '+639123456789',
        'full_name': 'Test User',
        'password': 'testpass123',
    }


@pytest.fixture
def user(user_data):
    """Create a test user."""
    user = User.objects.create_user(**user_data)
    user.account_status = User.AccountStatus.ACTIVE
    user.save()
    return user


@pytest.fixture
def driver_user(user_data):
    """Create a test driver user."""
    data = user_data.copy()
    data['phone'] = '+639123456780'
    data['full_name'] = 'Test Driver'
    user = User.objects.create_user(**data, user_role=User.UserRole.DRIVER)
    user.account_status = User.AccountStatus.ACTIVE
    user.save()
    return user


@pytest.fixture
def authenticated_client(api_client, user):
    """API client authenticated as user."""
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
    return api_client


@pytest.fixture
def authenticated_driver_client(api_client, driver_user):
    """API client authenticated as driver."""
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(driver_user)
    api_client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
    return api_client


@pytest.fixture
def passenger(user):
    """Get passenger profile for user."""
    return user.passenger_profile


@pytest.fixture
def driver(driver_user):
    """Get driver profile for user."""
    return driver_user.driver_profile


# Django TestCase compatibility
class BaseTestCase(TestCase):
    """Base test case with common setup."""

    def setUp(self):
        self.client = APIClient()

    def authenticate(self, user):
        """Authenticate client with user."""
        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    def create_user(self, **kwargs):
        """Create a test user."""
        defaults = {
            'phone': '+639123456789',
            'full_name': 'Test User',
            'password': 'testpass123',
        }
        defaults.update(kwargs)
        user = User.objects.create_user(**defaults)
        user.account_status = User.AccountStatus.ACTIVE
        user.save()
        return user