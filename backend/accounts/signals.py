"""
Signals for accounts app.
"""
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.conf import settings
from django.utils import timezone

from .models import User, Passenger, Driver


@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    """Create Passenger or Driver profile when User is created."""
    if created:
        if instance.user_role == User.UserRole.PASSENGER:
            Passenger.objects.get_or_create(id=instance)
        elif instance.user_role == User.UserRole.DRIVER:
            # Don't create Driver profile here - license_number is required
            # Driver profile will be created when driver completes registration
            # via DriverProfileViewSet.register_driver()
            pass


@receiver(pre_save, sender=User)
def update_user_role_on_profile_change(sender, instance, **kwargs):
    """Update user_role when profile type changes."""
    if instance.pk:
        try:
            old_instance = User.objects.get(pk=instance.pk)
            # Check if user_role changed
            if old_instance.user_role != instance.user_role:
                # Handle role change logic if needed
                pass
        except User.DoesNotExist:
            pass


@receiver(post_save, sender=Driver)
def driver_accreditation_changed(sender, instance, **kwargs):
    """Handle driver accreditation status changes."""
    if instance.accreditation_status == Driver.AccreditationStatus.VERIFIED:
        # Driver is now accredited - could trigger notifications
        pass
    elif instance.accreditation_status in [Driver.AccreditationStatus.SUSPENDED, Driver.AccreditationStatus.REJECTED]:
        # Driver lost accreditation - force offline
        if instance.is_online:
            instance.is_online = False
            instance.save(update_fields=['is_online'])