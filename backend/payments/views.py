"""
Views for payments app - Wallet, Payment, Payout, Receipt (Feature #6).

Following SOLID principles:
- SRP: Each viewset handles one domain concern
- OCP: Extensible via new action methods
- ISP: Separate actions for different operations
"""

import uuid
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from decimal import Decimal

from .models import Wallet, Payment, Payout, Receipt
from .serializers import (
    WalletSerializer,
    WalletTopUpSerializer,
    PaymentSerializer,
    PaymentProcessSerializer,
    PayoutSerializer,
    PayoutCreateSerializer,
    ReceiptSerializer,
)
from rides.models import Ride


# ==================== Wallet ViewSet ====================

class WalletViewSet(viewsets.GenericViewSet):
    """ViewSet for wallet management - balance and top-up."""
    queryset = Wallet.objects.all()
    serializer_class = WalletSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Users can only see their own wallet."""
        return Wallet.objects.filter(user=self.request.user)

    @action(detail=False, methods=['get'])
    def balance(self, request):
        """Get current wallet balance."""
        wallet = get_object_or_404(Wallet, user=request.user)
        serializer = self.get_serializer(wallet)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def topup(self, request):
        """Top up wallet balance."""
        serializer = WalletTopUpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        wallet = get_object_or_404(Wallet, user=request.user)
        amount = serializer.validated_data['amount']
        payment_method = serializer.validated_data['payment_method']

        # Create payment record for top-up
        payment = Payment.objects.create(
            user=request.user,
            payment_type=Payment.PaymentType.WALLET_TOPUP,
            payment_method=payment_method,
            amount=amount,
            status=Payment.PaymentStatus.PROCESSING,
        )

        # Simulate gateway processing - in production, integrate with GCash/Maya API
        payment.status = Payment.PaymentStatus.COMPLETED
        payment.processed_at = timezone.now()
        payment.save()

        # Update wallet balance
        wallet.balance += amount
        wallet.last_transaction_at = timezone.now()
        wallet.save()

        # Create receipt
        Receipt.objects.create(
            payment=payment,
            receipt_type=Receipt.ReceiptType.WALLET_TOPUP,
        )

        return Response({
            'message': 'Wallet topped up successfully.',
            'new_balance': str(wallet.balance),
            'payment': PaymentSerializer(payment).data,
        }, status=status.HTTP_200_OK)


# ==================== Payment ViewSet ====================

class PaymentViewSet(viewsets.GenericViewSet):
    """ViewSet for payment processing."""
    queryset = Payment.objects.all()
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Users can only see their own payments."""
        return Payment.objects.filter(user=self.request.user)

    def list(self, request):
        """List user's payment history."""
        payments = self.get_queryset()
        serializer = self.get_serializer(payments, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        """Get payment details."""
        payment = get_object_or_404(Payment, id=pk, user=request.user)
        serializer = self.get_serializer(payment)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def process(self, request):
        """Process payment for a completed ride."""
        serializer = PaymentProcessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        ride_id = serializer.validated_data['ride_id']
        payment_method = serializer.validated_data['payment_method']

        ride = get_object_or_404(Ride, id=ride_id, passenger=request.user)

        # Calculate total fare
        total_fare = ride.calculate_total_fare()
        if total_fare <= 0:
            return Response(
                {'error': 'Ride has no fare to process.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check wallet balance if paying with wallet
        if payment_method == Payment.PaymentMethod.WALLET:
            wallet = get_object_or_404(Wallet, user=request.user)
            if wallet.balance < total_fare:
                return Response(
                    {'error': 'Insufficient wallet balance.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Create payment record
        payment = Payment.objects.create(
            user=request.user,
            ride=ride,
            payment_type=Payment.PaymentType.RIDE_FARE,
            payment_method=payment_method,
            amount=total_fare,
            status=Payment.PaymentStatus.PROCESSING,
        )

        # Simulate gateway processing - charge passenger and pay out driver earnings
        external_ref = f"{payment_method.upper()}-{uuid.uuid4().hex[:12].upper()}"
        payment.external_reference = external_ref
        payment.gateway_response = {
            'transaction_id': external_ref,
            'status': 'success',
            'gateway': payment_method,
            'processed_at': timezone.now().isoformat(),
        }

        # Simulate gateway processing - wallet deduction
        if payment_method == Payment.PaymentMethod.WALLET:
            wallet.balance -= total_fare
            wallet.last_transaction_at = timezone.now()
            wallet.save()

            # Credit driver's wallet with ride fare
            driver_wallet, _ = Wallet.objects.get_or_create(
                user=ride.driver,
                wallet_type=Wallet.WalletType.DRIVER,
                defaults={'balance': Decimal('0.00'), 'currency': 'PHP'},
            )
            driver_wallet.balance += total_fare
            driver_wallet.last_transaction_at = timezone.now()
            driver_wallet.save()

            # Create driver payout record (completed via gateway confirmation)
            Payout.objects.create(
                driver=ride.driver,
                amount=total_fare,
                status=Payout.PayoutStatus.COMPLETED,
                period_start=timezone.now(),
                period_end=timezone.now(),
                payout_method=payment_method,
                payout_account='',
                payout_name='',
                external_reference=external_ref,
                gateway_response=payment.gateway_response,
                processed_at=timezone.now(),
            )

        payment.status = Payment.PaymentStatus.COMPLETED
        payment.processed_at = timezone.now()
        payment.save()

        # Create receipt
        Receipt.objects.create(
            payment=payment,
            receipt_type=Receipt.ReceiptType.RIDE_FARE,
        )

        # Handle Pakyawan fare shares if applicable
        if hasattr(ride, 'pakyawan_group'):
            group = ride.pakyawan_group
            fare_shares = group.fare_shares.filter(is_paid=False)
            for share in fare_shares:
                share.is_paid = True
                share.paid_at = timezone.now()
                share.payment = payment
                share.save()

        return Response({
            'message': 'Payment processed successfully.',
            'payment': PaymentSerializer(payment).data,
        }, status=status.HTTP_200_OK)


# ==================== Receipt ViewSet ====================

class ReceiptViewSet(viewsets.GenericViewSet):
    """ViewSet for receipt generation and retrieval."""
    queryset = Receipt.objects.all()
    serializer_class = ReceiptSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Users can only see their own receipts. Drivers see receipts for rides they drove."""
        user = self.request.user
        if user.user_role == 'driver':
            return Receipt.objects.filter(payment__ride__driver=user)
        return Receipt.objects.filter(payment__user=user)

    def list(self, request):
        """List user's receipts."""
        receipts = self.get_queryset()
        serializer = self.get_serializer(receipts, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        """Get receipt details."""
        receipt = get_object_or_404(self.get_queryset(), id=pk)
        serializer = self.get_serializer(receipt)
        return Response(serializer.data)


# ==================== Payout ViewSet ====================

class PayoutViewSet(viewsets.GenericViewSet):
    """ViewSet for driver payout management."""
    queryset = Payout.objects.all()
    serializer_class = PayoutSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Drivers can only see their own payouts."""
        return Payout.objects.filter(driver=self.request.user)

    def list(self, request):
        """List driver's payout history."""
        payouts = self.get_queryset()
        serializer = self.get_serializer(payouts, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def request_payout(self, request):
        """Request a driver payout."""
        serializer = PayoutCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Validate driver has sufficient earnings
        wallet = get_object_or_404(Wallet, user=request.user, wallet_type=Wallet.WalletType.DRIVER)
        amount = serializer.validated_data['amount']

        if wallet.balance < amount:
            return Response(
                {'error': 'Insufficient wallet balance for payout.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Create payout record
        payout = Payout.objects.create(
            driver=request.user,
            amount=amount,
            payout_method=serializer.validated_data['payout_method'],
            payout_account=serializer.validated_data['payout_account'],
            payout_name=serializer.validated_data['payout_name'],
            period_start=serializer.validated_data['period_start'],
            period_end=serializer.validated_data['period_end'],
            status=Payout.PayoutStatus.PENDING,
        )

        # Simulate gateway processing - confirm payout via payment gateway
        external_ref = f"{serializer.validated_data['payout_method'].upper()}-{uuid.uuid4().hex[:12].upper()}"
        payout.external_reference = external_ref
        payout.gateway_response = {
            'transaction_id': external_ref,
            'status': 'success',
            'gateway': serializer.validated_data['payout_method'],
            'processed_at': timezone.now().isoformat(),
        }
        payout.status = Payout.PayoutStatus.COMPLETED
        payout.processed_at = timezone.now()
        payout.save()

        # Deduct from wallet (payout confirmed via gateway)
        wallet.balance -= amount
        wallet.last_transaction_at = timezone.now()
        wallet.save()

        # Create receipt
        Receipt.objects.create(
            payment=None,  # Will be linked after payout is processed
            receipt_type=Receipt.ReceiptType.DRIVER_PAYOUT,
        )

        return Response({
            'message': 'Payout requested successfully.',
            'payout': PayoutSerializer(payout).data,
        }, status=status.HTTP_201_CREATED)
