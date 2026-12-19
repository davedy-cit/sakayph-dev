"""
Payment models for Sakay.ph - Wallet, transactions, payouts.

TODO: Feature #3 - Payment Integration (GCash, Maya, Card)
- Add PaymentGateway model for gateway configuration
- Add TopUpTransaction model for wallet funding
- Add RefundRequest model for passenger refunds
- Add PaymentWebhook model for async gateway callbacks
- Add SavedPaymentMethod model for stored cards/e-wallets

TODO: Feature #4 - Isang Biyahe
- Add MultiLegPayment model for split payments across legs
- Add PaymentAllocation model for fare distribution per leg

TODO: Feature #5 - Safety
- Add InsuranceClaim model for accident coverage
- Add SafetyDeposit model for ride guarantees

TODO: Feature #7 - Bagyo Mode / Surge
- Add SurgePayment model for surge fare tracking
- Add SurgeAdjustment model for post-ride adjustments
"""
import uuid
from decimal import Decimal
from django.db import models
from django.utils.translation import gettext_lazy as _
from core.models import TimeStampedUUIDModel, SoftDeleteModel


class Wallet(TimeStampedUUIDModel, SoftDeleteModel):
    """User wallet for payments."""

    class WalletType(models.TextChoices):
        PASSENGER = 'passenger', _('Passenger Wallet')
        DRIVER = 'driver', _('Driver Wallet')
        SYSTEM = 'system', _('System Wallet')

    user = models.OneToOneField(
        'accounts.User',
        on_delete=models.CASCADE,
        related_name='wallet',
        verbose_name=_('user')
    )
    wallet_type = models.CharField(
        _('wallet type'),
        max_length=10,
        choices=WalletType.choices,
        default=WalletType.PASSENGER
    )
    balance = models.DecimalField(_('balance'), max_digits=12, decimal_places=2, default=Decimal('0.00'))
    currency = models.CharField(_('currency'), max_length=3, default='PHP')
    is_active = models.BooleanField(_('is active'), default=True)
    last_transaction_at = models.DateTimeField(_('last transaction'), null=True, blank=True)

    class Meta:
        db_table = 'wallets'
        verbose_name = _('wallet')
        verbose_name_plural = _('wallets')

    def __str__(self):
        return f"Wallet {self.user_id} - {self.balance} {self.currency}"


class Payment(TimeStampedUUIDModel, SoftDeleteModel):
    """Payment transaction record."""

    class PaymentStatus(models.TextChoices):
        PENDING = 'pending', _('Pending')
        PROCESSING = 'processing', _('Processing')
        COMPLETED = 'completed', _('Completed')
        FAILED = 'failed', _('Failed')
        REFUNDED = 'refunded', _('Refunded')
        CANCELLED = 'cancelled', _('Cancelled')

    class PaymentType(models.TextChoices):
        RIDE_FARE = 'ride_fare', _('Ride Fare')
        WALLET_TOPUP = 'wallet_topup', _('Wallet Top-up')
        DRIVER_PAYOUT = 'driver_payout', _('Driver Payout')
        REFUND = 'refund', _('Refund')
        CANCELLATION_FEE = 'cancellation_fee', _('Cancellation Fee')

    class PaymentMethod(models.TextChoices):
        GCASH = 'gcash', _('GCash')
        MAYA = 'maya', _('Maya')
        CASH = 'cash', _('Cash')
        CARD = 'card', _('Credit/Debit Card')
        BANK_TRANSFER = 'bank_transfer', _('Bank Transfer')
        WALLET = 'wallet', _('Wallet Balance')

    user = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='payments',
        verbose_name=_('user')
    )
    ride = models.ForeignKey(
        'rides.Ride',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='payments',
        verbose_name=_('ride')
    )
    payment_type = models.CharField(
        _('payment type'),
        max_length=20,
        choices=PaymentType.choices
    )
    payment_method = models.CharField(
        _('payment method'),
        max_length=15,
        choices=PaymentMethod.choices
    )
    amount = models.DecimalField(_('amount'), max_digits=12, decimal_places=2)
    currency = models.CharField(_('currency'), max_length=3, default='PHP')
    # Fare breakdown components (sum of these equals amount)
    base_fare_amount = models.DecimalField(_('base fare amount'), max_digits=12, decimal_places=2, default=Decimal('0'))
    distance_fare_amount = models.DecimalField(_('distance fare amount'), max_digits=12, decimal_places=2, default=Decimal('0'))
    booking_fee_amount = models.DecimalField(_('booking fee amount'), max_digits=12, decimal_places=2, default=Decimal('0'))
    surge_amount = models.DecimalField(_('surge amount'), max_digits=12, decimal_places=2, default=Decimal('0'))
    tip_amount = models.DecimalField(_('tip amount'), max_digits=12, decimal_places=2, default=Decimal('0'))
    status = models.CharField(
        _('status'),
        max_length=12,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_index=True
    )
    external_reference = models.CharField(_('external reference'), max_length=100, blank=True)
    gateway_response = models.JSONField(_('gateway response'), default=dict, blank=True)
    processed_at = models.DateTimeField(_('processed at'), null=True, blank=True)

    class Meta:
        db_table = 'payments'
        verbose_name = _('payment')
        verbose_name_plural = _('payments')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', 'status']),
            models.Index(fields=['ride', 'status']),
            models.Index(fields=['external_reference']),
        ]

    def __str__(self):
        return f"Payment {self.id} - {self.amount} {self.currency} ({self.status})"


class Payout(TimeStampedUUIDModel, SoftDeleteModel):
    """Driver payout record."""

    class PayoutStatus(models.TextChoices):
        PENDING = 'pending', _('Pending')
        PROCESSING = 'processing', _('Processing')
        COMPLETED = 'completed', _('Completed')
        FAILED = 'failed', _('Failed')

    driver = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='payouts',
        verbose_name=_('driver')
    )
    amount = models.DecimalField(_('amount'), max_digits=12, decimal_places=2)
    currency = models.CharField(_('currency'), max_length=3, default='PHP')
    status = models.CharField(
        _('status'),
        max_length=12,
        choices=PayoutStatus.choices,
        default=PayoutStatus.PENDING,
        db_index=True
    )
    period_start = models.DateTimeField(_('period start'))
    period_end = models.DateTimeField(_('period end'))
    payout_method = models.CharField(_('payout method'), max_length=15)
    payout_account = models.CharField(_('payout account'), max_length=50)
    payout_name = models.CharField(_('payout account name'), max_length=120)
    external_reference = models.CharField(_('external reference'), max_length=100, blank=True)
    gateway_response = models.JSONField(_('gateway response'), default=dict, blank=True)
    processed_at = models.DateTimeField(_('processed at'), null=True, blank=True)

    class Meta:
        db_table = 'payouts'
        verbose_name = _('payout')
        verbose_name_plural = _('payouts')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['driver', 'status']),
            models.Index(fields=['period_start', 'period_end']),
        ]

    def __str__(self):
        return f"Payout {self.id} - {self.driver.full_name} - {self.amount} {self.currency}"


class Receipt(TimeStampedUUIDModel, SoftDeleteModel):
    """Receipt for completed payments."""

    class ReceiptType(models.TextChoices):
        RIDE_FARE = 'ride_fare', _('Ride Fare Receipt')
        WALLET_TOPUP = 'wallet_topup', _('Wallet Top-up Receipt')
        DRIVER_PAYOUT = 'driver_payout', _('Driver Payout Receipt')

    payment = models.OneToOneField(
        'payments.Payment',
        on_delete=models.CASCADE,
        related_name='receipt',
        verbose_name=_('payment'),
        null=True,
        blank=True,
    )
    receipt_number = models.CharField(_('receipt number'), max_length=50, unique=True, blank=True)
    receipt_type = models.CharField(_('receipt type'), max_length=20, choices=ReceiptType.choices)
    issued_at = models.DateTimeField(_('issued at'), auto_now_add=True)
    download_url = models.URLField(_('download URL'), blank=True)

    class Meta:
        db_table = 'receipts'
        verbose_name = _('receipt')
        verbose_name_plural = _('receipts')
        ordering = ['-issued_at']
        indexes = [
            models.Index(fields=['receipt_number']),
            models.Index(fields=['receipt_type']),
        ]

    def save(self, *args, **kwargs):
        if not self.receipt_number:
            prefix = self.receipt_type.upper().replace('_', '-')
            self.receipt_number = f"{prefix}-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        amount = self.payment.amount if self.payment else 'N/A'
        currency = self.payment.currency if self.payment else 'PHP'
        return f"Receipt {self.receipt_number} - {amount} {currency}"