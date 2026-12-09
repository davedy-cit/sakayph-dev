"""
Signals for payments app.
"""
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.conf import settings

from accounts.models import User
from .models import Wallet


@receiver(post_save, sender=User)
def create_user_wallet(sender, instance, created, **kwargs):
    """Create a wallet when a new User is registered."""
    if created:
        Wallet.objects.get_or_create(
            user=instance,
            defaults={
                'wallet_type': Wallet.WalletType.PASSENGER
                if instance.user_role == User.UserRole.PASSENGER
                else Wallet.WalletType.DRIVER,
            },
        )
