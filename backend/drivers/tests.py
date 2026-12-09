"""
Tests for drivers app.
"""
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from decimal import Decimal
from django.utils import timezone
from datetime import timedelta

from drivers.models import (
    Vehicle, LGUUnit, DriverAccreditation, DriverDocument,
    VehicleInspection, Franchise, DriverTraining
)
from accounts.models import User

User = get_user_model()


class LGUUnitModelTest(TestCase):
    """Test LGUUnit model."""

    def test_create_lgu_unit(self):
        """Test creating an LGU unit."""
        lgu = LGUUnit.objects.create(
            code='MM-TST-001',
            name='Test City',
            lgu_type='city',
            province='Metro Manila',
            region='NCR'
        )
        self.assertEqual(lgu.code, 'MM-TST-001')
        self.assertEqual(lgu.name, 'Test City')
        self.assertTrue(lgu.is_active)


class VehicleModelTest(TestCase):
    """Test Vehicle model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

    def test_create_vehicle(self):
        """Test creating a vehicle."""
        vehicle = Vehicle.objects.create(
            driver=self.user,
            plate_number='ABC-1234',
            vehicle_type='tricycle',
            brand='Honda',
            model='TMX',
            color='Red',
            year=2022,
            seat_capacity=4
        )
        self.assertEqual(vehicle.plate_number, 'ABC-1234')
        self.assertEqual(vehicle.driver, self.user)
        self.assertTrue(vehicle.is_primary)  # First vehicle should be primary

    def test_vehicle_str(self):
        """Test vehicle string representation."""
        vehicle = Vehicle.objects.create(
            driver=self.user,
            plate_number='XYZ-5678',
            vehicle_type='jeepney',
            brand='Toyota',
            model='Tamaraw',
            color='Blue',
            year=2021,
            seat_capacity=12
        )
        self.assertEqual(str(vehicle), 'XYZ-5678 - Toyota Tamaraw')

    def test_primary_vehicle_constraint(self):
        """Test only one primary vehicle per driver."""
        Vehicle.objects.create(
            driver=self.user, plate_number='AAA-1111', vehicle_type='tricycle',
            brand='Honda', model='TMX', color='Red', year=2022, seat_capacity=4
        )
        vehicle2 = Vehicle.objects.create(
            driver=self.user, plate_number='BBB-2222', vehicle_type='tricycle',
            brand='Honda', model='TMX', color='Blue', year=2022, seat_capacity=4
        )
        # Second vehicle should not be primary by default
        self.assertFalse(vehicle2.is_primary)

        # Set second as primary
        vehicle2.is_primary = True
        vehicle2.save()

        # First should no longer be primary
        vehicle1 = Vehicle.objects.get(plate_number='AAA-1111')
        self.assertFalse(vehicle1.is_primary)
        self.assertTrue(vehicle2.is_primary)

    def test_expiry_validation(self):
        """Test document expiry validation."""
        from django.utils import timezone
        from datetime import timedelta

        vehicle = Vehicle.objects.create(
            driver=self.user, plate_number='CCC-3333', vehicle_type='tricycle',
            brand='Honda', model='TMX', color='Red', year=2022, seat_capacity=4,
            or_expiry=timezone.now().date() - timedelta(days=1)  # Expired
        )
        self.assertFalse(vehicle.is_documents_valid)

        vehicle.or_expiry = timezone.now().date() + timedelta(days=30)
        vehicle.save()
        self.assertTrue(vehicle.is_documents_valid)


class DriverAccreditationModelTest(TestCase):
    """Test DriverAccreditation model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

        self.lgu = LGUUnit.objects.create(
            code='MM-TST-001',
            name='Test City',
            lgu_type='city',
            province='Metro Manila',
            region='NCR'
        )

    def test_create_accreditation(self):
        """Test creating an accreditation."""
        accreditation = DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.PENDING
        )
        self.assertEqual(accreditation.driver, self.user)
        self.assertEqual(accreditation.lgu_unit, self.lgu)
        self.assertEqual(accreditation.accreditation_status, 'pending')

    def test_badge_number_generation(self):
        """Test badge number generation."""
        accreditation = DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.VERIFIED
        )
        # Badge number should be generated on save
        self.assertTrue(accreditation.badge_number.startswith('MM-TST-001-'))

    def test_expiry_calculation(self):
        """Test expiry date calculation."""
        accreditation = DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.VERIFIED,
            issued_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=365*3)
        )
        self.assertFalse(accreditation.is_expired)
        self.assertGreater(accreditation.days_until_expiry, 1000)

    def test_status_transitions(self):
        """Test accreditation status transitions."""
        accreditation = DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.PENDING
        )

        # Can transition to document_review
        accreditation.accreditation_status = DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW
        accreditation.save()
        self.assertEqual(accreditation.accreditation_status, 'document_review')

        # Can transition to verified
        accreditation.accreditation_status = DriverAccreditation.AccreditationStatus.VERIFIED
        accreditation.issued_at = timezone.now()
        accreditation.expires_at = timezone.now() + timedelta(days=365*3)
        accreditation.save()
        self.assertEqual(accreditation.accreditation_status, 'verified')


class VehicleInspectionModelTest(TestCase):
    """Test VehicleInspection model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

        self.vehicle = Vehicle.objects.create(
            driver=self.user, plate_number='DDD-4444', vehicle_type='tricycle',
            brand='Honda', model='TMX', color='Red', year=2022, seat_capacity=4
        )

    def test_create_inspection(self):
        """Test creating an inspection."""
        inspection = VehicleInspection.objects.create(
            vehicle=self.vehicle,
            inspection_date=timezone.now().date(),
            inspection_center='Test Center',
            inspector_name='Test Inspector',
            result=VehicleInspection.InspectionResult.PASSED
        )
        self.assertEqual(inspection.vehicle, self.vehicle)
        self.assertEqual(inspection.result, 'passed')
        # Next inspection due should be auto-calculated
        self.assertIsNotNone(inspection.next_inspection_due)

    def test_inspection_due_date(self):
        """Test inspection due date calculation."""
        from dateutil.relativedelta import relativedelta
        inspection_date = timezone.now().date()
        expected_due = inspection_date + relativedelta(years=1)

        inspection = VehicleInspection.objects.create(
            vehicle=self.vehicle,
            inspection_date=inspection_date,
            inspection_center='Test Center',
            inspector_name='Test Inspector'
        )
        self.assertEqual(inspection.next_inspection_due, expected_due)


class DriverDocumentModelTest(TestCase):
    """Test DriverDocument model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

    def test_create_document(self):
        """Test creating a document."""
        from django.core.files.base import ContentFile

        document = DriverDocument.objects.create(
            driver=self.user,
            document_type=DriverDocument.DocumentType.LICENSE,
            file=ContentFile(b'test', name='license.pdf'),
            file_name='license.pdf',
            file_size=4,
            mime_type='application/pdf'
        )
        self.assertEqual(document.driver, self.user)
        self.assertEqual(document.document_type, 'license')
        self.assertEqual(document.status, 'pending')


class FranchiseModelTest(TestCase):
    """Test Franchise model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

        self.vehicle = Vehicle.objects.create(
            driver=self.user, plate_number='EEE-5555', vehicle_type='tricycle',
            brand='Honda', model='TMX', color='Red', year=2022, seat_capacity=4
        )

        self.lgu = LGUUnit.objects.create(
            code='MM-TST-002',
            name='Test City 2',
            lgu_type='city',
            province='Metro Manila',
            region='NCR'
        )

    def test_create_franchise(self):
        """Test creating a franchise."""
        franchise = Franchise.objects.create(
            vehicle=self.vehicle,
            lgu_unit=self.lgu,
            franchise_number='FRN-001',
            issued_at=timezone.now().date(),
            expires_at=timezone.now().date() + timedelta(days=365)
        )
        self.assertEqual(franchise.franchise_number, 'FRN-001')
        self.assertTrue(franchise.is_active)

    def test_franchise_expiry(self):
        """Test franchise expiry detection."""
        franchise = Franchise.objects.create(
            vehicle=self.vehicle,
            lgu_unit=self.lgu,
            franchise_number='FRN-002',
            issued_at=timezone.now().date() - timedelta(days=400),
            expires_at=timezone.now().date() - timedelta(days=10)  # Expired
        )
        self.assertTrue(franchise.is_expired)
        self.assertFalse(franchise.is_active)


class DriverTrainingModelTest(TestCase):
    """Test DriverTraining model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

    def test_create_training(self):
        """Test creating a training record."""
        training = DriverTraining.objects.create(
            driver=self.user,
            training_type=DriverTraining.TrainingType.DEFENSIVE_DRIVING,
            provider='LTO',
            certificate_number='CERT-001',
            issued_at=timezone.now().date()
        )
        self.assertEqual(training.training_type, 'defensive_driving')
        self.assertFalse(training.is_verified)
        self.assertTrue(training.is_valid)


class DriverAPITest(TestCase):
    """Test driver API endpoints."""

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

        # Create Driver profile with license_number (may already exist from post_save signal)
        from accounts.models import Driver
        Driver.objects.update_or_create(
            id=self.user,
            defaults={'license_number': 'N12-34-567890'}
        )

        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(self.user)
        self.access_token = str(refresh.access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.access_token}')

    def test_register_vehicle(self):
        """Test registering a vehicle."""
        data = {
            'plate_number': 'FFF-6666',
            'vehicle_type': 'tricycle',
            'brand': 'Honda',
            'model': 'TMX',
            'color': 'Red',
            'year': 2022,
            'seat_capacity': 4,
            'or_number': 'OR123456',
            'cr_number': 'CR789012',
            'or_expiry': '2025-12-31',
            'cr_expiry': '2025-12-31',
            'insurance_expiry': '2025-06-30',
        }
        response = self.client.post('/api/v1/driver/vehicles/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['plate_number'], 'FFF-6666')
        self.assertTrue(response.data['is_primary'])

    def test_list_vehicles(self):
        """Test listing driver's vehicles."""
        Vehicle.objects.create(
            driver=self.user, plate_number='GGG-7777', vehicle_type='tricycle',
            brand='Honda', model='TMX', color='Red', year=2022, seat_capacity=4
        )
        response = self.client.get('/api/v1/driver/vehicles/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Handle paginated response
        if isinstance(response.data, dict) and 'results' in response.data:
            self.assertEqual(len(response.data['results']), 1)
        else:
            self.assertEqual(len(response.data), 1)

    def test_get_accreditation_status(self):
        """Test getting accreditation status for driver with pending application."""
        # First create an accreditation application
        lgu = LGUUnit.objects.create(
            code='MM-TST-002', name='Test City 2', lgu_type='city',
            province='Metro Manila', region='NCR'
        )
        DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.PENDING
        )

        response = self.client.get('/api/v1/driver/accreditation/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['accreditation_status'], 'pending')

    def test_submit_accreditation_application(self):
        """Test submitting accreditation application."""
        lgu = LGUUnit.objects.create(
            code='MM-TST-003', name='Test City 3', lgu_type='city',
            province='Metro Manila', region='NCR'
        )
        data = {
            'lgu_code': lgu.code,
            'documents': []
        }
        response = self.client.post('/api/v1/driver/accreditation/apply/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])

    def test_get_driver_profile(self):
        """Test getting complete driver profile."""
        response = self.client.get('/api/v1/driver/profile/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('driver_id', response.data)
        self.assertIn('vehicles', response.data)


class LGUOfficerAPITest(TestCase):
    """Test LGU officer API endpoints."""

    def setUp(self):
        self.client = APIClient()
        # Create LGU officer (staff user)
        self.officer = User.objects.create_user(
            phone='+639123456780',
            full_name='LGU Officer',
            password='testpass123',
            user_role=User.UserRole.ADMIN,
            is_staff=True
        )
        self.officer.account_status = User.AccountStatus.ACTIVE
        self.officer.save()

        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(self.officer)
        self.access_token = str(refresh.access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.access_token}')

        # Create driver with pending accreditation
        self.driver = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.driver.account_status = User.AccountStatus.ACTIVE
        self.driver.save()

        # Create Driver profile with license_number (may already exist from post_save signal)
        from accounts.models import Driver
        Driver.objects.update_or_create(
            id=self.driver,
            defaults={'license_number': 'N12-34-567891'}
        )

        self.lgu = LGUUnit.objects.create(
            code='MM-TST-004', name='Test City 4', lgu_type='city',
            province='Metro Manila', region='NCR'
        )

        self.accreditation = DriverAccreditation.objects.create(
            driver=self.driver,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.DOCUMENT_REVIEW
        )

    def test_list_pending_applications(self):
        """Test listing pending applications."""
        response = self.client.get('/api/v1/driver/lgu/accreditations/pending/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Handle paginated response
        if isinstance(response.data, dict) and 'results' in response.data:
            self.assertEqual(len(response.data['results']), 1)
        else:
            self.assertEqual(len(response.data), 1)

    def test_approve_application(self):
        """Test approving an application."""
        response = self.client.post(
            f'/api/v1/driver/lgu/accreditations/{self.accreditation.id}/approve/',
            {'notes': 'All documents verified'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('badge_number', response.data)

        self.accreditation.refresh_from_db()
        self.assertEqual(self.accreditation.accreditation_status, 'verified')

    def test_reject_application(self):
        """Test rejecting an application."""
        response = self.client.post(
            f'/api/v1/driver/lgu/accreditations/{self.accreditation.id}/reject/',
            {'notes': 'Invalid documents'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        self.accreditation.refresh_from_db()
        self.assertEqual(self.accreditation.accreditation_status, 'rejected')

    def test_request_more_documents(self):
        """Test requesting more documents."""
        response = self.client.post(
            f'/api/v1/driver/lgu/accreditations/{self.accreditation.id}/request_more_docs/',
            {'notes': 'Please provide police clearance'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        self.accreditation.refresh_from_db()
        self.assertEqual(self.accreditation.accreditation_status, 'document_review')


class AccreditationServiceTest(TestCase):
    """Test AccreditationService."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639123456789',
            full_name='Test Driver',
            password='testpass123',
            user_role=User.UserRole.DRIVER
        )
        self.user.account_status = User.AccountStatus.ACTIVE
        self.user.save()

        # Create Driver profile with license_number (may already exist from post_save signal)
        from accounts.models import Driver
        Driver.objects.update_or_create(
            id=self.user,
            defaults={'license_number': 'N12-34-567892'}
        )

        self.lgu = LGUUnit.objects.create(
            code='MM-TST-005', name='Test City 5', lgu_type='city',
            province='Metro Manila', region='NCR'
        )

    def test_submit_application(self):
        """Test submitting accreditation application."""
        from drivers.services import AccreditationService
        service = AccreditationService()

        result = service.submit_application(
            driver_id=str(self.user.id),
            lgu_code=self.lgu.code
        )
        self.assertTrue(result['success'])
        self.assertIn('accreditation_id', result)

    def test_review_application_approve(self):
        """Test approving application via service."""
        from drivers.services import AccreditationService
        service = AccreditationService()

        # Submit
        result = service.submit_application(
            driver_id=str(self.user.id),
            lgu_code=self.lgu.code
        )
        accreditation_id = result['accreditation_id']

        # Approve
        result = service.review_application(
            accreditation_id=accreditation_id,
            officer_id=str(self.user.id),  # Using same user for simplicity
            action='approve',
            notes='Approved'
        )
        self.assertTrue(result['success'])
        self.assertIn('badge_number', result)

    def test_review_application_reject(self):
        """Test rejecting application via service."""
        from drivers.services import AccreditationService
        service = AccreditationService()

        result = service.submit_application(
            driver_id=str(self.user.id),
            lgu_code=self.lgu.code
        )
        accreditation_id = result['accreditation_id']

        result = service.review_application(
            accreditation_id=accreditation_id,
            officer_id=str(self.user.id),
            action='reject',
            notes='Rejected'
        )
        self.assertTrue(result['success'])

    def test_generate_badge(self):
        """Test badge generation."""
        from drivers.services import AccreditationService
        from drivers.models import DriverAccreditation

        accreditation = DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.VERIFIED,
            issued_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=365*3),
            badge_number='MM-TST-005-2024-00001'
        )

        service = AccreditationService()
        result = service.generate_badge(accreditation)
        self.assertTrue(result['success'])
        self.assertEqual(result['badge']['badge_number'], 'MM-TST-005-2024-00001')

    def test_verify_accreditation(self):
        """Test public verification."""
        from drivers.services import AccreditationService
        from drivers.models import DriverAccreditation

        accreditation = DriverAccreditation.objects.create(
            driver=self.user,
            lgu_unit=self.lgu,
            accreditation_status=DriverAccreditation.AccreditationStatus.VERIFIED,
            issued_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=365*3),
            badge_number='MM-TST-005-2024-00002'
        )

        service = AccreditationService()
        result = service.verify_accreditation(
            driver_id=str(self.user.id),
            lgu_code=self.lgu.code,
            badge_number='MM-TST-005-2024-00002'
        )
        self.assertTrue(result['success'])
        self.assertTrue(result['verified'])