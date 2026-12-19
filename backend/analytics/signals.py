"""
Signals for analytics app - populate DriverEarnings and PassengerSpending models
from existing Ride and Payment data.

Feature: Analytics & Reporting (Reports/Analytics pages)
"""

from decimal import Decimal

from django.db.models.signals import post_save
from django.dispatch import receiver
from django.db.models import Sum, Count
from django.utils import timezone

from rides.models import Ride
from payments.models import Payment
from analytics.models import DriverEarnings, PassengerSpending


@receiver(post_save, sender=Ride)
def update_driver_earnings(sender, instance, created, **kwargs):
    """Update DriverEarnings when a ride is completed."""
    if instance.status == Ride.RideStatus.COMPLETED and instance.driver:
        _recompute_driver_earnings(instance.driver, instance.ended_at.date() if instance.ended_at else timezone.now().date())


@receiver(post_save, sender=Ride)
def update_passenger_spending(sender, instance, created, **kwargs):
    """Update PassengerSpending when a ride is completed."""
    if instance.status == Ride.RideStatus.COMPLETED:
        _recompute_passenger_spending(instance.passenger, instance.ended_at.date() if instance.ended_at else timezone.now().date())


@receiver(post_save, sender=Payment)
def update_spending_on_payment(sender, instance, created, **kwargs):
    """Update PassengerSpending when a payment is processed."""
    if instance.status == 'completed' and instance.payment_type == 'ride_fare':
        # Find the associated ride to get the date
        try:
            ride = Ride.objects.get(id=instance.ride_id)
            if ride.status == Ride.RideStatus.COMPLETED:
                date = ride.ended_at.date() if ride.ended_at else timezone.now().date()
                _recompute_passenger_spending(ride.passenger, date)
        except Ride.DoesNotExist:
            pass


def _recompute_driver_earnings(driver, date):
    """Recompute driver earnings for a given date from completed rides."""
    rides = Ride.objects.filter(
        driver=driver,
        status=Ride.RideStatus.COMPLETED,
        ended_at__date=date,
    )
    if not rides.exists():
        return

    agg = rides.aggregate(
        total=Sum('final_fare'),
        count=Count('id'),
    )
    total_fare = agg['total'] or 0
    trip_count = agg['count'] or 0

    # Compute surge earnings from completed payments for these rides
    ride_ids = list(rides.values_list('id', flat=True))
    payment_agg = Payment.objects.filter(
        ride_id__in=ride_ids,
        status='completed',
        payment_type='ride_fare',
    ).aggregate(
        surge=Sum('surge_amount'),
    )
    surge_earnings = payment_agg['surge'] or Decimal('0.00')

    # Compute platform fee (20% of gross)
    platform_fee = total_fare * Decimal('0.20')
    net_earnings = total_fare - platform_fee

    DriverEarnings.objects.update_or_create(
        driver=driver,
        date=date,
        defaults={
            'gross_earnings': total_fare,
            'platform_fee': platform_fee,
            'net_earnings': net_earnings,
            'total_trips': trip_count,
            'total_distance_km': sum(
                (leg.distance_km or 0) for r in rides for leg in r.legs.all()
            ),
            'surge_earnings': surge_earnings,
            'tips': Decimal('0.00'),
        },
    )


def _recompute_passenger_spending(passenger, date):
    """Recompute passenger spending for a given date from completed rides and payments."""
    rides = Ride.objects.filter(
        passenger=passenger,
        status=Ride.RideStatus.COMPLETED,
        ended_at__date=date,
    )
    if not rides.exists():
        return

    agg = rides.aggregate(
        total=Sum('final_fare'),
        count=Count('id'),
    )
    total_spent = agg['total'] or 0
    trip_count = agg['count'] or 0

    # Cash payments: payments with method='cash' for completed rides on this date
    cash_payments = Payment.objects.filter(
        ride__passenger=passenger,
        ride__status=Ride.RideStatus.COMPLETED,
        ride__ended_at__date=date,
        payment_method='cash',
        status='completed',
    ).aggregate(total=Sum('amount'))['total'] or 0

    # Wallet top-ups: payments with type='wallet_topup' for this user on this date
    wallet_topups = Payment.objects.filter(
        user=passenger,
        payment_type='wallet_topup',
        status='completed',
        created_at__date=date,
    ).aggregate(total=Sum('amount'))['total'] or 0

    PassengerSpending.objects.update_or_create(
        passenger=passenger,
        date=date,
        defaults={
            'total_spent': total_spent,
            'total_trips': trip_count,
            'total_distance_km': sum(
                (leg.distance_km or 0) for r in rides for leg in r.legs.all()
            ),
            'wallet_topups': wallet_topups,
            'cash_payments': cash_payments,
        },
    )
