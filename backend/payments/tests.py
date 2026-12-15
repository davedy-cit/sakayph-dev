"""
Payment & Wallet tests (Feature #6).

Tests for Wallet, Payment, Payout, Receipt models and API endpoints.
"""

from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from django.utils import timezone
from decimal import Decimal
from datetime import timedelta

from payments.models import Wallet, Payment, Payout, Receipt
from rides.models import Ride, RideMode, Location, RideLeg

User = get_user_model()


class WalletModelTest(TestCase):
    """Tests for Wallet model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639171234567',
            password='testpass123',
            full_name='Test User',
            user_role='passenger',
        )
        self.wallet, _ = Wallet.objects.get_or_create(
            user=self.user,
            wallet_type=Wallet.WalletType.PASSENGER,
        )
        self.wallet.balance = Decimal('1000.00')
        self.wallet.save()

    def test_wallet_creation(self):
        """Test wallet is created with correct defaults."""
        self.assertEqual(self.wallet.user, self.user)
        self.assertEqual(self.wallet.wallet_type, Wallet.WalletType.PASSENGER)
        self.assertEqual(self.wallet.balance, Decimal('1000.00'))
        self.assertEqual(self.wallet.currency, 'PHP')
        self.assertTrue(self.wallet.is_active)

    def test_wallet_str(self):
        """Test wallet string representation."""
        expected = f"Wallet {self.user.id} - 1000.00 PHP"
        self.assertEqual(str(self.wallet), expected)


class PaymentModelTest(TestCase):
    """Tests for Payment model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639171234567',
            password='testpass123',
            full_name='Test User',
            user_role='passenger',
        )
        self.payment = Payment.objects.create(
            user=self.user,
            payment_type=Payment.PaymentType.RIDE_FARE,
            payment_method=Payment.PaymentMethod.GCASH,
            amount=Decimal('250.00'),
            status=Payment.PaymentStatus.COMPLETED,
        )

    def test_payment_creation(self):
        """Test payment is created with correct fields."""
        self.assertEqual(self.payment.user, self.user)
        self.assertEqual(self.payment.payment_type, Payment.PaymentType.RIDE_FARE)
        self.assertEqual(self.payment.payment_method, Payment.PaymentMethod.GCASH)
        self.assertEqual(self.payment.amount, Decimal('250.00'))
        self.assertEqual(self.payment.status, Payment.PaymentStatus.COMPLETED)

    def test_payment_str(self):
        """Test payment string representation."""
        self.assertIn('250.00', str(self.payment))
        self.assertIn('completed', str(self.payment).lower())


class PayoutModelTest(TestCase):
    """Tests for Payout model."""

    def setUp(self):
        self.driver = User.objects.create_user(
            phone='+639171234568',
            password='testpass123',
            full_name='Test Driver',
            user_role='driver',
        )
        self.payout = Payout.objects.create(
            driver=self.driver,
            amount=Decimal('5000.00'),
            status=Payout.PayoutStatus.PENDING,
            period_start=timezone.now() - timedelta(days=7),
            period_end=timezone.now(),
            payout_method='gcash',
            payout_account='+639171234568',
            payout_name='Test Driver',
        )

    def test_payout_creation(self):
        """Test payout is created with correct fields."""
        self.assertEqual(self.payout.driver, self.driver)
        self.assertEqual(self.payout.amount, Decimal('5000.00'))
        self.assertEqual(self.payout.status, Payout.PayoutStatus.PENDING)


class ReceiptModelTest(TestCase):
    """Tests for Receipt model."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone='+639171234567',
            password='testpass123',
            full_name='Test User',
            user_role='passenger',
        )
        self.payment = Payment.objects.create(
            user=self.user,
            payment_type=Payment.PaymentType.RIDE_FARE,
            payment_method=Payment.PaymentMethod.GCASH,
            amount=Decimal('250.00'),
            status=Payment.PaymentStatus.COMPLETED,
        )
        self.receipt = Receipt.objects.create(
            payment=self.payment,
            receipt_type=Receipt.ReceiptType.RIDE_FARE,
        )

    def test_receipt_creation(self):
        """Test receipt is created with correct fields."""
        self.assertEqual(self.receipt.payment, self.payment)
        self.assertEqual(self.receipt.receipt_type, Receipt.ReceiptType.RIDE_FARE)
        self.assertTrue(self.receipt.receipt_number)
        self.assertIsNotNone(self.receipt.issued_at)

    def test_receipt_str(self):
        """Test receipt string representation."""
        self.assertIn(self.receipt.receipt_number, str(self.receipt))


class WalletAPITest(APITestCase):
    """Tests for Wallet API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            phone='+639171234567',
            password='testpass123',
            full_name='Test User',
            user_role='passenger',
        )
        self.wallet, _ = Wallet.objects.get_or_create(
            user=self.user,
            wallet_type=Wallet.WalletType.PASSENGER,
        )
        self.wallet.balance = Decimal('1000.00')
        self.wallet.save()
        self.client.force_authenticate(user=self.user)

    def test_get_wallet_balance(self):
        """Test getting wallet balance."""
        response = self.client.get('/api/v1/payments/wallet/balance/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['balance'], '1000.00')
        self.assertEqual(response.data['currency'], 'PHP')

    def test_wallet_topup(self):
        """Test topping up wallet."""
        response = self.client.post('/api/v1/payments/wallet/topup/', {
            'amount': '500.00',
            'payment_method': 'gcash',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['new_balance'], '1500.00')

        # Verify wallet balance updated
        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.balance, Decimal('1500.00'))

        # Verify payment was created
        payment = Payment.objects.get(user=self.user, payment_type=Payment.PaymentType.WALLET_TOPUP)
        self.assertEqual(payment.amount, Decimal('500.00'))
        self.assertEqual(payment.status, Payment.PaymentStatus.COMPLETED)

        # Verify receipt was created
        self.assertTrue(hasattr(payment, 'receipt'))

    def test_wallet_topup_invalid_amount(self):
        """Test wallet top-up with invalid amount."""
        response = self.client.post('/api/v1/payments/wallet/topup/', {
            'amount': '-100.00',
            'payment_method': 'gcash',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class PaymentAPITest(APITestCase):
    """Tests for Payment API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.passenger = User.objects.create_user(
            phone='+639171234567',
            password='testpass123',
            full_name='Test Passenger',
            user_role='passenger',
        )
        self.driver = User.objects.create_user(
            phone='+639171234568',
            password='testpass123',
            full_name='Test Driver',
            user_role='driver',
        )
        self.wallet, _ = Wallet.objects.get_or_create(
            user=self.passenger,
            wallet_type=Wallet.WalletType.PASSENGER,
        )
        self.wallet.balance = Decimal('5000.00')
        self.wallet.save()

        # Create ride mode and locations
        self.mode = RideMode.objects.create(
            mode_code='car',
            mode_name='Car',
            base_fare=Decimal('50.00'),
            per_km_rate=Decimal('10.00'),
            seat_capacity=4,
            is_shared=False,
            booking_fee=Decimal('20.00'),
        )
        self.pickup = Location.objects.create(
            street='Test Street',
            barangay='Test Barangay',
            city='Manila',
            province='Metro Manila',
            latitude=Decimal('14.6757'),
            longitude=Decimal('121.0441'),
        )
        self.dropoff = Location.objects.create(
            street='Test Street 2',
            barangay='Test Barangay 2',
            city='Quezon City',
            province='Metro Manila',
            latitude=Decimal('14.5995'),
            longitude=Decimal('120.9842'),
        )

        # Create completed ride
        self.ride = Ride.objects.create(
            passenger=self.passenger,
            driver=self.driver,
            mode=self.mode,
            pickup_location=self.pickup,
            dropoff_location=self.dropoff,
            status=Ride.RideStatus.COMPLETED,
            fare_estimate=Decimal('250.00'),
            final_fare=Decimal('250.00'),
        )
        # Add ride leg so calculate_total_fare() returns non-zero
        RideLeg.objects.create(
            ride=self.ride,
            leg_no=1,
            mode=self.mode,
            origin_location=self.pickup,
            destination_location=self.dropoff,
            fare=Decimal('250.00'),
            distance_km=Decimal('10.00'),
            eta_minutes=30,
            status=RideLeg.LegStatus.COMPLETED,
        )

        self.client.force_authenticate(user=self.passenger)

    def test_list_payments(self):
        """Test listing user's payments."""
        Payment.objects.create(
            user=self.passenger,
            payment_type=Payment.PaymentType.RIDE_FARE,
            payment_method=Payment.PaymentMethod.GCASH,
            amount=Decimal('250.00'),
            status=Payment.PaymentStatus.COMPLETED,
            ride=self.ride,
        )
        response = self.client.get('/api/v1/payments/payments/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_process_payment_for_completed_ride(self):
        """Test processing payment for a completed ride."""
        response = self.client.post('/api/v1/payments/payments/process/', {
            'ride_id': str(self.ride.id),
            'payment_method': 'wallet',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['payment']['amount'], '250.00')
        self.assertEqual(response.data['payment']['status'], 'completed')

        # Verify wallet balance deducted
        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.balance, Decimal('4750.00'))

        # Verify receipt was created
        payment = Payment.objects.get(ride=self.ride)
        self.assertTrue(hasattr(payment, 'receipt'))

    def test_process_payment_insufficient_balance(self):
        """Test processing payment with insufficient wallet balance."""
        # Set wallet balance to 0
        self.wallet.balance = Decimal('0.00')
        self.wallet.save()

        response = self.client.post('/api/v1/payments/payments/process/', {
            'ride_id': str(self.ride.id),
            'payment_method': 'wallet',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Insufficient wallet balance', response.data['error'])

    def test_process_payment_ride_not_completed(self):
        """Test processing payment for a ride that is not completed."""
        ride = Ride.objects.create(
            passenger=self.passenger,
            driver=self.driver,
            mode=self.mode,
            pickup_location=self.pickup,
            dropoff_location=self.dropoff,
            status=Ride.RideStatus.REQUESTED,
            fare_estimate=Decimal('100.00'),
        )
        response = self.client.post('/api/v1/payments/payments/process/', {
            'ride_id': str(ride.id),
            'payment_method': 'gcash',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('must be completed', str(response.data))


class PayoutAPITest(APITestCase):
    """Tests for Payout API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.driver = User.objects.create_user(
            phone='+639171234568',
            password='testpass123',
            full_name='Test Driver',
            user_role='driver',
        )
        self.driver_wallet, _ = Wallet.objects.get_or_create(
            user=self.driver,
            wallet_type=Wallet.WalletType.DRIVER,
        )
        self.driver_wallet.balance = Decimal('10000.00')
        self.driver_wallet.save()
        self.client.force_authenticate(user=self.driver)

    def test_request_payout(self):
        """Test requesting a driver payout."""
        response = self.client.post('/api/v1/payments/payouts/request/', {
            'amount': '5000.00',
            'payout_method': 'gcash',
            'payout_account': '+639171234568',
            'payout_name': 'Test Driver',
            'period_start': (timezone.now() - timedelta(days=7)).isoformat(),
            'period_end': timezone.now().isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['payout']['amount'], '5000.00')
        self.assertEqual(response.data['payout']['status'], 'completed')

        # Verify wallet balance deducted
        self.driver_wallet.refresh_from_db()
        self.assertEqual(self.driver_wallet.balance, Decimal('5000.00'))

    def test_request_payout_insufficient_balance(self):
        """Test requesting payout with insufficient balance."""
        response = self.client.post('/api/v1/payments/payouts/request/', {
            'amount': '20000.00',
            'payout_method': 'gcash',
            'payout_account': '+639171234568',
            'payout_name': 'Test Driver',
            'period_start': (timezone.now() - timedelta(days=7)).isoformat(),
            'period_end': timezone.now().isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Insufficient wallet balance', response.data['error'])


class ReceiptAPITest(APITestCase):
    """Tests for Receipt API endpoints."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            phone='+639171234567',
            password='testpass123',
            full_name='Test User',
            user_role='passenger',
        )
        self.payment = Payment.objects.create(
            user=self.user,
            payment_type=Payment.PaymentType.RIDE_FARE,
            payment_method=Payment.PaymentMethod.GCASH,
            amount=Decimal('250.00'),
            status=Payment.PaymentStatus.COMPLETED,
        )
        self.receipt = Receipt.objects.create(
            payment=self.payment,
            receipt_type=Receipt.ReceiptType.RIDE_FARE,
        )
        self.client.force_authenticate(user=self.user)

    def test_list_receipts(self):
        """Test listing user's receipts."""
        response = self.client.get('/api/v1/payments/receipts/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['receipt_type'], 'ride_fare')

    def test_retrieve_receipt(self):
        """Test retrieving a specific receipt."""
        response = self.client.get(f'/api/v1/payments/receipts/{self.receipt.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['receipt_number'], self.receipt.receipt_number)
        self.assertEqual(response.data['payment_amount'], '250.00')
