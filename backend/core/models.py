"""
Base models for Sakay.ph - Abstract base classes following SOLID principles.

Single Responsibility: Each base class has one clear purpose.
Open/Closed: Can be extended without modification.
Liskov Substitution: Subtypes can replace base types.
Interface Segregation: Small, focused base classes.
Dependency Inversion: High-level modules depend on abstractions.

TODO: Feature #5 - Safety
- Add LocationTrackingModel for real-time location history
- Add GeoFenceModel for safety zones

TODO: Feature #7 - Bagyo Mode
- Add WeatherAwareModel for weather-dependent behavior

TODO: Feature #8 - Admin/Compliance
- Add ComplianceModel for regulatory tracking
- Add DataRetentionModel for GDPR/PDPA compliance
"""
import uuid
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _


class TimeStampedModel(models.Model):
    """
    Abstract base model with created_at and updated_at timestamps.

    Single Responsibility: Only handles timestamp tracking.
    """
    created_at = models.DateTimeField(_('created at'), auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)

    class Meta:
        abstract = True
        ordering = ['-created_at']


class UUIDModel(models.Model):
    """
    Abstract base model with UUID primary key.

    Single Responsibility: Only handles UUID primary key.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TimeStampedUUIDModel(TimeStampedModel, UUIDModel):
    """
    Combined abstract model with UUID PK and timestamps.

    Open/Closed: Combines two concerns without modifying either base.
    """
    class Meta:
        abstract = True


class SoftDeleteModel(models.Model):
    """
    Abstract base model for soft deletion.

    Single Responsibility: Only handles soft deletion logic.
    """
    is_deleted = models.BooleanField(_('deleted'), default=False, db_index=True)
    deleted_at = models.DateTimeField(_('deleted at'), null=True, blank=True)

    class Meta:
        abstract = True

    def delete(self, using=None, keep_parents=False):
        """Soft delete - mark as deleted instead of removing."""
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=['is_deleted', 'deleted_at'])

    def hard_delete(self):
        """Actually delete from database."""
        super().delete()

    def restore(self):
        """Restore a soft-deleted object."""
        self.is_deleted = False
        self.deleted_at = None
        self.save(update_fields=['is_deleted', 'deleted_at'])


class ActiveManager(models.Manager):
    """Manager that filters out soft-deleted objects."""

    def get_queryset(self):
        return super().get_queryset().filter(is_deleted=False)

    def all_with_deleted(self):
        return super().get_queryset()

    def deleted_only(self):
        return super().get_queryset().filter(is_deleted=True)


class StatusModel(models.Model):
    """
    Abstract base model for status tracking with history.

    Single Responsibility: Only handles status field and transitions.
    """
    class StatusChoices(models.TextChoices):
        PENDING = 'pending', _('Pending')
        ACTIVE = 'active', _('Active')
        COMPLETED = 'completed', _('Completed')
        CANCELLED = 'cancelled', _('Cancelled')
        FAILED = 'failed', _('Failed')

    status = models.CharField(
        _('status'),
        max_length=20,
        choices=StatusChoices.choices,
        default=StatusChoices.PENDING,
        db_index=True
    )
    status_changed_at = models.DateTimeField(_('status changed at'), auto_now=True)

    class Meta:
        abstract = True

    def transition_to(self, new_status: str, save: bool = True) -> bool:
        """Transition to a new status with validation."""
        valid_transitions = self.get_valid_transitions()
        if new_status not in valid_transitions.get(self.status, []):
            return False
        self.status = new_status
        if save:
            self.save(update_fields=['status', 'status_changed_at'])
        return True

    def get_valid_transitions(self) -> dict:
        """Override in subclasses to define valid status transitions."""
        return {
            self.StatusChoices.PENDING: [self.StatusChoices.ACTIVE, self.StatusChoices.CANCELLED],
            self.StatusChoices.ACTIVE: [self.StatusChoices.COMPLETED, self.StatusChoices.CANCELLED, self.StatusChoices.FAILED],
            self.StatusChoices.COMPLETED: [],
            self.StatusChoices.CANCELLED: [],
            self.StatusChoices.FAILED: [self.StatusChoices.PENDING],
        }


class AuditModel(models.Model):
    """
    Abstract base model for audit trail (created_by, updated_by).

    Single Responsibility: Only handles audit tracking.
    """
    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='%(class)s_created',
        verbose_name=_('created by')
    )
    updated_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='%(class)s_updated',
        verbose_name=_('updated by')
    )

    class Meta:
        abstract = True