"""
Serializers for payments app - Wallet, Payment, Payout, Receipt (Feature #6).

Following SOLID principles:
- SRP: Each serializer handles one model/domain concern
- OCP: Extensible via new serializer classes
- ISP: Separate serializers for read vs create operations
"""

from rest_framework import serializers
from decimal import Decimal

from .models import Wallet, Payment, Payout, Receipt
from accounts.models import User


# ==================== Wallet Serializers ====================

class WalletSerializer(serializers.ModelSerializer):
    """Serializer for Wallet model - read-only balance info."""

    user_name = serializers.CharField(source='user.full_name', read_only=True)
    user_phone = serializers.CharField(source='user.phone', read_only=True)

    class Meta:
        model = Wallet
        fields = [
            'id',
            'user',
            'user_name',
            'user_phone',
            'wallet_type',
            'balance',
            'currency',
            'is_active',
            'last_transaction_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'user', 'user_name', 'user_phone', 'wallet_type',
            'balance', 'currency', 'is_active', 'last_transaction_at',
            'created_at', 'updated_at',
        ]


class WalletTopUpSerializer(serializers.Serializer):
    """Serializer for wallet top-up requests."""

    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.01'))
    payment_method = serializers.ChoiceField(
        choices=Payment.PaymentMethod.choices,
        default=Payment.PaymentMethod.GCASH
    )

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value


# ==================== Payment Serializers ====================

class PaymentSerializer(serializers.ModelSerializer):
    """Serializer for Payment model - read-only payment info."""

    user_name = serializers.CharField(source='user.full_name', read_only=True)
    ride_id = serializers.CharField(source='ride.id', read_only=True)

    class Meta:
        model = Payment
        fields = [
            'id',
            'user',
            'user_name',
            'ride',
            'ride_id',
            'payment_type',
            'payment_method',
            'amount',
            'currency',
            'base_fare_amount',
            'distance_fare_amount',
            'booking_fee_amount',
            'surge_amount',
            'status',
            'external_reference',
            'processed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'user', 'user_name', 'ride', 'ride_id',
            'payment_type', 'payment_method', 'amount', 'currency',
            'base_fare_amount', 'distance_fare_amount', 'booking_fee_amount', 'surge_amount',
            'status', 'external_reference', 'processed_at',
            'created_at', 'updated_at',
        ]


class PaymentProcessSerializer(serializers.Serializer):
    """Serializer for processing ride payments."""

    ride_id = serializers.UUIDField()
    payment_method = serializers.ChoiceField(
        choices=Payment.PaymentMethod.choices,
        default=Payment.PaymentMethod.GCASH
    )

    def validate_ride_id(self, value):
        from rides.models import Ride
        try:
            ride = Ride.objects.get(id=value)
        except Ride.DoesNotExist:
            raise serializers.ValidationError("Ride not found.")
        if ride.status != Ride.RideStatus.COMPLETED:
            raise serializers.ValidationError("Ride must be completed before payment can be processed.")
        if hasattr(ride, 'payments') and ride.payments.filter(status=Payment.PaymentStatus.COMPLETED).exists():
            raise serializers.ValidationError("Ride already has a completed payment.")
        return value


# ==================== Payout Serializers ====================

class PayoutSerializer(serializers.ModelSerializer):
    """Serializer for Payout model - read-only payout info."""

    driver_name = serializers.CharField(source='driver.full_name', read_only=True)

    class Meta:
        model = Payout
        fields = [
            'id',
            'driver',
            'driver_name',
            'amount',
            'currency',
            'status',
            'period_start',
            'period_end',
            'payout_method',
            'payout_account',
            'payout_name',
            'external_reference',
            'processed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'driver', 'driver_name', 'amount', 'currency',
            'status', 'period_start', 'period_end',
            'payout_method', 'payout_account', 'payout_name',
            'external_reference', 'processed_at',
            'created_at', 'updated_at',
        ]


class PayoutCreateSerializer(serializers.Serializer):
    """Serializer for creating driver payout requests."""

    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.01'))
    payout_method = serializers.CharField(max_length=15)
    payout_account = serializers.CharField(max_length=50)
    payout_name = serializers.CharField(max_length=120)
    period_start = serializers.DateTimeField()
    period_end = serializers.DateTimeField()

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value

    def validate(self, data):
        if data['period_start'] >= data['period_end']:
            raise serializers.ValidationError("Period start must be before period end.")
        return data


# ==================== Receipt Serializer ====================

class ReceiptSerializer(serializers.ModelSerializer):
    """Serializer for Receipt model."""

    payment_id = serializers.CharField(source='payment.id', read_only=True)
    ride_id = serializers.CharField(source='payment.ride.id', read_only=True)
    payment_amount = serializers.CharField(source='payment.amount', read_only=True)
    payment_type = serializers.CharField(source='payment.payment_type', read_only=True)
    user_name = serializers.CharField(source='payment.user.full_name', read_only=True)
    # Fare breakdown from related Payment (read-only)
    base_fare_amount = serializers.CharField(source='payment.base_fare_amount', read_only=True)
    distance_fare_amount = serializers.CharField(source='payment.distance_fare_amount', read_only=True)
    booking_fee_amount = serializers.CharField(source='payment.booking_fee_amount', read_only=True)
    surge_amount = serializers.CharField(source='payment.surge_amount', read_only=True)

    class Meta:
        model = Receipt
        fields = [
            'id',
            'payment',
            'payment_id',
            'ride_id',
            'receipt_number',
            'receipt_type',
            'payment_amount',
            'payment_type',
            'base_fare_amount',
            'distance_fare_amount',
            'booking_fee_amount',
            'surge_amount',
            'user_name',
            'issued_at',
            'download_url',
        ]
        read_only_fields = [
            'id', 'payment', 'payment_id', 'ride_id', 'receipt_number',
            'receipt_type', 'payment_amount', 'payment_type',
            'base_fare_amount', 'distance_fare_amount', 'booking_fee_amount', 'surge_amount',
            'user_name', 'issued_at', 'download_url',
        ]
