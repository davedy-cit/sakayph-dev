"""
Tests for accounts app.
"""
import pytest
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from unittest.mock import patch, MagicMock

from .models import User, Passenger, Driver

User = get_user_model()


class UserModelTest(TestCase):
    """Test User model."""

    def setUp(self):
        self.user_data = {
            'phone': '+639123456789',
            'full_name': 'Test User',
            'password': 'testpass123',
        }

    def test_create_user(self):
        """Test creating a regular user."""
        user = User.objects.create_user(**self.user_data)
        self.assertEqual(user.phone, self.user_data['phone'])
        self.assertEqual(user.full_name, self.user_data['full_name'])
        self.assertTrue(user.check_password(self.user_data['password']))
        self.assertEqual(user.user_role, User.UserRole.PASSENGER)
        self.assertEqual(user.account_status, User.AccountStatus.PENDING_VERIFICATION)

    def test_create_superuser(self):
        """Test creating a superuser."""
        user = User.objects.create_superuser(
            phone='+639123456780',
            full_name='Admin User',
            password='adminpass123'
        )
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)
        self.assertTrue(user.is_active)
        self.assertEqual(user.user_role, User.UserRole.ADMIN)

    def test_user_str(self):
        """Test user string representation."""
        user = User.objects.create_user(**self.user_data)
        expected = f"{self.user_data['full_name']} ({self.user_data['phone']})"
        self.assertEqual(str(user), expected)

    def test_is_passenger_property(self):
        """Test is_passenger property."""
        user = User.objects.create_user(**self.user_data, user_role=User.UserRole.PASSENGER)
        self.assertTrue(user.is_passenger)
        self.assertFalse(user.is_driver)

    def test_is_driver_property(self):
        """Test is_driver property."""
        user = User.objects.create_user(**self.user_data, user_role=User.UserRole.DRIVER)
        self.assertTrue(user.is_driver)
        self.assertFalse(user.is_passenger)

    def test_otp_generation_and_verification(self):
        """Test OTP generation and verification."""
        user = User.objects.create_user(**self.user_data)

        # Set OTP
        otp_code = '123456'
        user.set_otp(otp_code)
        self.assertEqual(user.otp_code, otp_code)
        self.assertIsNotNone(user.otp_created_at)

        # Verify correct OTP
        self.assertTrue(user.verify_otp(otp_code))
        self.assertIsNone(user.otp_code)

        # Verify wrong OTP
        user.set_otp('654321')
        self.assertFalse(user.verify_otp('111111'))
        self.assertEqual(user.otp_attempts, 1)


class PassengerModelTest(TestCase):
    """Test Passenger model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Passenger User',
            password='testpass123',
            user_role=User.UserRole.PASSENGER
        )

    def test_passenger_created_automatically(self):
        """Test passenger profile is created automatically."""
        self.assertTrue(hasattr(self.user, 'passenger_profile'))
        self.assertIsInstance(self.user.passenger_profile, Passenger)

    def test_passenger_fields(self):
        """Test passenger fields."""
        passenger = self.user.passenger_profile
        self.assertEqual(passenger.rating_avg, 5.0)
        self.assertEqual(passenger.preferred_payment_method, 'gcash')


class DriverModelTest(TestCase):
    """Test Driver model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Driver User',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )

    def test_driver_created_automatically(self):
        """Test driver profile is created automatically."""
        self.assertTrue(hasattr(self.user, 'driver_profile'))
        self.assertIsInstance(self.user.driver_profile, Driver)

    def test_driver_fields(self):
        """Test driver fields."""
        driver = self.user.driver_profile
        self.assertEqual(driver.accreditation_status, Driver.AccreditationStatus.PENDING)
        self.assertFalse(driver.is_online)
        self.assertEqual(driver.rating, 5.0)
        self.assertEqual(driver.total_trips, 0)

    def test_driver_go_online_requires_accreditation(self):
        """Test driver cannot go online without accreditation."""
        driver = self.user.driver_profile
        with self.assertRaises(ValueError):
            driver.go_online()

    def test_driver_go_online_after_accreditation(self):
        """Test driver can go online after accreditation."""
        driver = self.user.driver_profile
        driver.accreditation_status = Driver.AccreditationStatus.VERIFIED
        driver.save()
        driver.go_online()
        self.assertTrue(driver.is_online)


class AuthAPITest(TestCase):
    """Test authentication API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.register_url = '/api/v1/auth/register/'
        self.login_url = '/api/v1/auth/login/'
        self.verify_otp_url = '/api/v1/auth/otp/verify/'

    def test_register_passenger(self):
        """Test passenger registration."""
        data = {
            'phone': '+639123456789',
            'full_name': 'New Passenger',
            'email': 'passenger@test.com',
            'password': 'testpass123',
            'password_confirm': 'testpass123',
            'user_role': 'passenger',
        }
        response = self.client.post(self.register_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertIn('user_id', response.data)

        # Check user created
        user = User.objects.get(phone=data['phone'])
        self.assertEqual(user.user_role, User.UserRole.PASSENGER)
        self.assertTrue(hasattr(user, 'passenger_profile'))

    def test_register_driver(self):
        """Test driver registration."""
        data = {
            'phone': '+639123456780',
            'full_name': 'New Driver',
            'password': 'testpass123',
            'password_confirm': 'testpass123',
            'user_role': 'driver',
        }
        response = self.client.post(self.register_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(phone=data['phone'])
        self.assertEqual(user.user_role, User.UserRole.DRIVER)
        self.assertTrue(hasattr(user, 'driver_profile'))

    def test_register_duplicate_phone(self):
        """Test registration with duplicate phone fails."""
        User.objects.create_user(
            phone='+639123456789',
            full_name='Existing User',
            password='testpass123'
        )

        data = {
            'phone': '+639123456789',
            'full_name': 'New User',
            'password': 'testpass123',
            'password_confirm': 'testpass123',
        }
        response = self.client.post(self.register_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_password_mismatch(self):
        """Test registration with password mismatch fails."""
        data = {
            'phone': '+639123456789',
            'full_name': 'New User',
            'password': 'testpass123',
            'password_confirm': 'differentpass',
        }
        response = self.client.post(self.register_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_success(self):
        """Test successful login."""
        user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test User',
            password='testpass123'
        )

        data = {
            'phone': '+639123456789',
            'password': 'testpass123',
        }
        response = self.client.post(self.login_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertTrue(response.data['requires_otp'])

    def test_login_wrong_password(self):
        """Test login with wrong password fails."""
        User.objects.create_user(
            phone='+639123456789',
            full_name='Test User',
            password='testpass123'
        )

        data = {
            'phone': '+639123456789',
            'password': 'wrongpass',
        }
        response = self.client.post(self.login_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_verify_otp_success(self):
        """Test successful OTP verification."""
        user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test User',
            password='testpass123'
        )
        user.set_otp('123456')

        data = {
            'phone': '+639123456789',
            'code': '123456',
            'purpose': 'login',
        }
        response = self.client.post(self.verify_otp_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('access_token', response.data)
        self.assertIn('refresh_token', response.data)

    def test_verify_otp_invalid(self):
        """Test invalid OTP fails."""
        user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test User',
            password='testpass123'
        )
        user.set_otp('123456')

        data = {
            'phone': '+639123456789',
            'code': '654321',
            'purpose': 'login',
        }
        response = self.client.post(self.verify_otp_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_verify_otp_max_attempts(self):
        """Test OTP max attempts exceeded."""
        user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test User',
            password='testpass123'
        )
        user.set_otp('123456')

        # Make 3 failed attempts
        for _ in range(3):
            data = {
                'phone': '+639123456789',
                'code': '000000',
                'purpose': 'login',
            }
            self.client.post(self.verify_otp_url, data, format='json')

        # 4th attempt should fail with max attempts error
        data = {
            'phone': '+639123456789',
            'code': '123456',  # Even correct code should fail now
            'purpose': 'login',
        }
        response = self.client.post(self.verify_otp_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class ProfileAPITest(TestCase):
    """Test profile API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test User',
            password='testpass123'
        )
        # Manually activate for testing
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

        # Get tokens
        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(self.user)
        self.access_token = str(refresh.access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.access_token}')

    def test_get_user_profile(self):
        """Test getting user profile."""
        response = self.client.get('/api/v1/auth/profile/user/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['full_name'], 'Test User')
        self.assertEqual(response.data['user_role'], 'passenger')

    def test_update_user_profile(self):
        """Test updating user profile."""
        data = {
            'full_name': 'Updated Name',
            'email': 'updated@test.com',
        }
        response = self.client.patch('/api/v1/auth/profile/user/me/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['full_name'], 'Updated Name')
        self.assertEqual(response.data['email'], 'updated@test.com')

    def test_change_password(self):
        """Test changing password."""
        data = {
            'old_password': 'testpass123',
            'new_password': 'newpass123',
            'new_password_confirm': 'newpass123',
        }
        response = self.client.post('/api/v1/auth/profile/user/change_password/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Verify new password works
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('newpass123'))

    def test_passenger_profile(self):
        """Test passenger profile endpoint."""
        response = self.client.get('/api/v1/auth/passenger/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('passenger_id', response.data)


class DriverAPITest(TestCase):
    """Test driver-specific API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(self.user)
        self.access_token = str(refresh.access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.access_token}')

    def test_register_driver_profile(self):
        """Test registering driver profile (updates existing profile created by signal)."""
        data = {
            'license_number': 'N12-34-567890',
            'max_search_radius_km': '15.0',
            'accepts_pakyawan': True,
            'payout_method': 'gcash',
            'payout_account': '09123456789',
            'payout_name': 'Test Driver',
        }
        response = self.client.post('/api/v1/auth/driver/register/', data, format='json')
        # Returns 200_OK because driver profile was already created by post_save signal
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['license_number'], data['license_number'])

    def test_driver_go_online_requires_accreditation(self):
        """Test driver cannot go online without accreditation."""
        response = self.client.post('/api/v1/auth/driver/go-online/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])

    def test_driver_go_online_after_accreditation(self):
        """Test driver can go online after accreditation."""
        driver = self.user.driver_profile
        driver.accreditation_status = Driver.AccreditationStatus.VERIFIED
        driver.save()

        response = self.client.post('/api/v1/auth/driver/go-online/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        driver.refresh_from_db()
        self.assertTrue(driver.is_online)

    def test_driver_update_location(self):
        """Test updating driver location."""
        data = {
            'latitude': 14.5995,
            'longitude': 120.9842,
        }
        response = self.client.post('/api/v1/auth/driver/location/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        driver = self.user.driver_profile
        driver.refresh_from_db()
        self.assertEqual(float(driver.current_latitude), 14.5995)
        self.assertEqual(float(driver.current_longitude), 120.9842)


# Pytest-style tests for more complex scenarios
@pytest.mark.django_db
class TestUserAuthenticationFlow:
    """Integration tests for complete authentication flow."""

    def test_complete_registration_to_login_flow(self, api_client, debug_settings):
        """Test complete flow: register -> verify OTP -> login -> verify OTP."""
        # 1. Register
        register_data = {
            'phone': '+639123456789',
            'full_name': 'Integration Test User',
            'password': 'testpass123',
            'password_confirm': 'testpass123',
            'user_role': 'passenger',
        }
        response = api_client.post('/api/v1/auth/register/', register_data, format='json')
        assert response.status_code == 201

        # Get OTP from response (in debug mode)
        otp = response.data.get('otp')
        assert otp is not None

        # 2. Verify OTP (registration)
        verify_data = {
            'phone': '+639123456789',
            'code': otp,
            'purpose': 'registration',
        }
        response = api_client.post('/api/v1/auth/otp/verify/', verify_data, format='json')
        assert response.status_code == 200
        assert response.data['success']

        # 3. Login
        login_data = {
            'phone': '+639123456789',
            'password': 'testpass123',
        }
        response = api_client.post('/api/v1/auth/login/', login_data, format='json')
        assert response.status_code == 200
        assert response.data['requires_otp']

        # 4. Verify OTP (login)
        otp = response.data.get('otp')
        verify_data = {
            'phone': '+639123456789',
            'code': otp,
            'purpose': 'login',
        }
        response = api_client.post('/api/v1/auth/otp/verify/', verify_data, format='json')
        assert response.status_code == 200
        assert 'access_token' in response.data
        assert 'refresh_token' in response.data