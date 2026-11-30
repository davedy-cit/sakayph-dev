"""
Signals for rides app.
"""
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from .models import Ride, RideLeg


@receiver(pre_save, sender=Ride)
def ride_pre_save(sender, instance, **kwargs):
    """Handle ride pre-save logic."""
    if instance.pk:
        try:
            old_instance = Ride.objects.get(pk=instance.pk)
            # Track status changes
            if old_instance.status != instance.status:
                instance.status_changed_at = timezone.now()

                # Set timestamps based on status
                if instance.status == Ride.RideStatus.MATCHED and not old_instance.matched_at:
                    instance.matched_at = timezone.now()
                elif instance.status == Ride.RideStatus.ONGOING and not old_instance.started_at:
                    instance.started_at = timezone.now()
                elif instance.status == Ride.RideStatus.COMPLETED and not old_instance.ended_at:
                    instance.ended_at = timezone.now()
                elif instance.status == Ride.RideStatus.CANCELLED and not old_instance.cancelled_at:
                    instance.cancelled_at = timezone.now()
        except Ride.DoesNotExist:
            pass


@receiver(post_save, sender=Ride)
def ride_post_save(sender, instance, created, **kwargs):
    """Handle ride post-save logic."""
    if created:
        # Could trigger matching service here
        pass

    # Handle status change notifications
    if instance.status == Ride.RideStatus.MATCHED:
        # Notify passenger and driver
        pass
    elif instance.status == Ride.RideStatus.COMPLETED:
        # Trigger payment processing
        pass


@receiver(pre_save, sender=RideLeg)
def ride_leg_pre_save(sender, instance, **kwargs):
    """Handle ride leg pre-save logic."""
    if instance.pk:
        try:
            old_instance = RideLeg.objects.get(pk=instance.pk)
            if old_instance.status != instance.status:
                if instance.status == RideLeg.LegStatus.ONGOING and not old_instance.started_at:
                    instance.started_at = timezone.now()
                elif instance.status == RideLeg.LegStatus.COMPLETED and not old_instance.completed_at:
                    instance.completed_at = timezone.now()
        except RideLeg.DoesNotExist:
            pass