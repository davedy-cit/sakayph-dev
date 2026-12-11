"""
Custom permissions for Sakay.ph API.

Following Interface Segregation Principle - small, focused permission classes.
Following Single Responsibility Principle - each permission checks one thing.

TODO: Feature #2 - Driver Onboarding & Accreditation
- Add IsLguOfficer permission for LGU accreditation review
- Add CanVerifyDocuments permission for document verification

TODO: Feature #3 - Payments
- Add CanProcessPayment permission
- Add CanViewFinancials permission for admin

TODO: Feature #4 - Isang Biyahe
- Add CanManageTripChain permission for multi-leg trips
- Add CanTransferLeg permission for leg handoffs

TODO: Feature #5 - Safety/SOS Bantay
- Add CanTriggerSOS permission
- Add CanViewSafetyAlerts permission for safety team
- Add IsTrustedContact permission for emergency contacts

TODO: Feature #7 - Bagyo Mode
- Add CanActivateSurge permission for admin/auto
- Add CanViewSurgeAnalytics permission
"""
from rest_framework import permissions
from rest_framework.permissions import BasePermission


class IsAdminUser(permissions.BasePermission):
    """
    Allows access only to admin/staff users.

    Single Responsibility: Only checks if user is admin/staff.
    """
    message = 'Only admin users can access this resource.'

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and (request.user.is_staff or request.user.is_superuser)
        )


class IsPassenger(permissions.BasePermission):
    """
    Allows access only to authenticated passengers.

    Single Responsibility: Only checks if user is a passenger.
    """
    message = 'Only passengers can access this resource.'

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.user_role == 'passenger'
            and request.user.account_status == 'active'
        )


class IsDriver(permissions.BasePermission):
    """
    Allows access only to authenticated drivers.

    Single Responsibility: Only checks if user is a driver.
    """
    message = 'Only drivers can access this resource.'

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.user_role == 'driver'
            and request.user.account_status == 'active'
        )


class IsAccreditedDriver(permissions.BasePermission):
    """
    Allows access only to accredited drivers.

    Single Responsibility: Only checks driver accreditation status.
    """
    message = 'Only accredited drivers can access this resource.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and request.user.user_role == 'driver'):
            return False

        # Check accreditation status
        try:
            return request.user.driver_profile.accreditation_status == 'verified'
        except AttributeError:
            return False


class IsOnlineDriver(permissions.BasePermission):
    """
    Allows access only to online drivers.

    Single Responsibility: Only checks if driver is online.
    """
    message = 'Only online drivers can access this resource.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and request.user.user_role == 'driver'):
            return False

        try:
            return request.user.driver_profile.is_online
        except AttributeError:
            return False


class IsRideParticipant(permissions.BasePermission):
    """
    Allows access only to passenger or driver involved in the ride.

    Single Responsibility: Only checks ride participation.
    """
    message = 'You are not a participant in this ride.'

    def has_object_permission(self, request, view, obj):
        # obj is a Ride instance
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Check if user is the passenger
        if hasattr(obj, 'passenger_id'):
            if obj.passenger_id == user.user_id:
                return True

        # Check if user is the driver
        if hasattr(obj, 'driver_id'):
            if obj.driver_id == user.user_id:
                return True

        return False


class IsRidePassenger(permissions.BasePermission):
    """
    Allows access only to the passenger who booked the ride.

    Single Responsibility: Only checks if user is the ride's passenger.
    """
    message = 'Only the passenger who booked this ride can access it.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        if hasattr(obj, 'passenger_id'):
            return obj.passenger_id == user.user_id

        return False


class IsRideDriver(permissions.BasePermission):
    """
    Allows access only to the driver assigned to the ride.

    Single Responsibility: Only checks if user is the ride's driver.
    """
    message = 'Only the driver assigned to this ride can access it.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        if hasattr(obj, 'driver_id'):
            return obj.driver_id == user.user_id

        return False


class IsOwnerOrAdmin(permissions.BasePermission):
    """
    Allows access to object owner or admin users.

    Single Responsibility: Only checks ownership or admin status.
    """
    message = 'You do not have permission to access this resource.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Admin/staff can access everything
        if user.is_staff or user.is_superuser:
            return True

        # Check ownership
        if hasattr(obj, 'user_id'):
            return obj.user_id == user.user_id
        elif hasattr(obj, 'created_by'):
            return obj.created_by_id == user.user_id
        elif hasattr(obj, 'passenger_id'):
            return obj.passenger_id == user.user_id
        elif hasattr(obj, 'driver_id'):
            return obj.driver_id == user.user_id

        return False


class CanManageRide(permissions.BasePermission):
    """
    Permission for ride management actions (start, end, cancel).

    Single Responsibility: Only checks if user can manage ride state.
    """
    message = 'You cannot perform this action on the ride.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Check ride status allows this action
        action = view.action if hasattr(view, 'action') else request.method.lower()

        if action in ['start', 'end']:
            # Only assigned driver can start/end
            return obj.driver_id == user.user_id
        elif action == 'cancel':
            # Passenger or driver can cancel (with different rules)
            return obj.passenger_id == user.user_id or obj.driver_id == user.user_id

        return False


class RateLimitPermission(permissions.BasePermission):
    """
    Rate limiting permission - to be used with throttle classes.

    Single Responsibility: Only checks rate limit status.
    """
    message = 'Rate limit exceeded. Please try again later.'

    def has_permission(self, request, view):
        # Actual rate limiting is handled by throttle classes
        # This is a placeholder for custom rate limit logic if needed
        return True


# ==================== Feature #2: Driver Onboarding Permissions ====================

class IsLGUOfficer(permissions.BasePermission):
    """
    Allows access only to LGU officers.

    Single Responsibility: Only checks if user is an LGU officer with active LGU unit assignment.
    """
    message = 'Only LGU officers can access this resource.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        # Superusers and staff always have access
        if request.user.is_staff or request.user.is_superuser:
            return True

        # Check for LGU officer profile with active LGU unit assignment
        if hasattr(request.user, 'lgu_officer_profile'):
            profile = request.user.lgu_officer_profile
            return profile.is_active and profile.lgu_unit and profile.lgu_unit.is_active

        return False


class IsLGUOfficerForUnit(permissions.BasePermission):
    """
    Allows access only to LGU officers for their specific LGU unit.
    Use for object-level permissions (e.g., reviewing specific accreditation).
    """
    message = 'You can only access accreditations for your assigned LGU unit.'

    def has_permission(self, request, view):
        return IsLGUOfficer().has_permission(request, view)

    def has_object_permission(self, request, view, obj):
        if request.user.is_staff or request.user.is_superuser:
            return True

        if hasattr(request.user, 'lgu_officer_profile'):
            profile = request.user.lgu_officer_profile
            # Check if the object's LGU unit matches the officer's assigned unit
            if hasattr(obj, 'lgu_unit'):
                return profile.lgu_unit_id == obj.lgu_unit_id
            # For accreditation objects
            if hasattr(obj, 'lgu_unit'):
                return profile.lgu_unit_id == obj.lgu_unit_id

        return False


class CanVerifyDocuments(permissions.BasePermission):
    """
    Allows document verification.

    Single Responsibility: Only checks document verification permission.
    """
    message = 'You do not have permission to verify documents.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        # Admin, staff, or LGU officer can verify documents
        return (
            request.user.is_staff
            or request.user.is_superuser
            or getattr(request.user, 'is_lgu_officer', False)
        )


class IsAccreditationOwner(permissions.BasePermission):
    """
    Allows access only to the driver who owns the accreditation.

    Single Responsibility: Only checks accreditation ownership.
    """
    message = 'You can only access your own accreditation.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Admin/staff can access everything
        if user.is_staff or user.is_superuser:
            return True

        # Check if user is the driver
        if hasattr(obj, 'driver'):
            return obj.driver_id == user.user_id
        elif hasattr(obj, 'driver_id'):
            return obj.driver_id == user.user_id

        return False


class CanReviewAccreditation(permissions.BasePermission):
    """
    Allows LGU officers to review accreditation applications.

    Single Responsibility: Only checks accreditation review permission.
    """
    message = 'You do not have permission to review accreditation applications.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        # Admin/staff can review
        if request.user.is_staff or request.user.is_superuser:
            return True

        # LGU officer with active profile and LGU unit assignment can review
        if hasattr(request.user, 'lgu_officer_profile'):
            profile = request.user.lgu_officer_profile
            return profile.is_active and profile.lgu_unit is not None

        return False

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Admin can review all
        if user.is_staff or user.is_superuser:
            return True

        # LGU officer can only review applications for their LGU
        if hasattr(obj, 'lgu_unit') and hasattr(user, 'lgu_officer_profile'):
            return obj.lgu_unit == user.lgu_officer_profile.lgu_unit

        return False