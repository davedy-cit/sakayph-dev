"""
Custom exceptions and exception handler for Sakay.ph API.

Follows Single Responsibility Principle - each exception has a clear purpose.
Follows Open/Closed Principle - new exceptions can be added without modifying existing code.
"""
from rest_framework import status
from rest_framework.views import exception_handler
from rest_framework.response import Response
import logging

logger = logging.getLogger(__name__)


class SakayphException(Exception):
    """Base exception for all Sakay.ph custom exceptions."""

    def __init__(self, message: str, code: str = None, details: dict = None):
        self.message = message
        self.code = code or self.__class__.__name__
        self.details = details or {}
        super().__init__(message)


class ValidationError(SakayphException):
    """Raised when input validation fails."""
    pass


class AuthenticationError(SakayphException):
    """Raised when authentication fails."""
    pass


class AuthorizationError(SakayphException):
    """Raised when user lacks permission for an action."""
    pass


class NotFoundError(SakayphException):
    """Raised when a resource is not found."""
    pass


class ConflictError(SakayphException):
    """Raised when there's a conflict (e.g., duplicate resource)."""
    pass


class BusinessLogicError(SakayphException):
    """Raised when business rules are violated."""
    pass


class ExternalServiceError(SakayphException):
    """Raised when an external service (payment, maps) fails."""
    pass


class RateLimitError(SakayphException):
    """Raised when rate limit is exceeded."""
    pass


# Specific business exceptions
class OTPError(ValidationError):
    """OTP-related errors."""
    pass


class OTPExpiredError(OTPError):
    """OTP has expired."""
    pass


class OTPInvalidError(OTPError):
    """OTP is invalid."""
    pass


class OTPMaxAttemptsError(OTPError):
    """Maximum OTP attempts exceeded."""
    pass


class UserNotVerifiedError(AuthenticationError):
    """User account not verified."""
    pass


class DriverNotAccreditedError(AuthorizationError):
    """Driver not accredited by LGU."""
    pass


class NoDriverAvailableError(BusinessLogicError):
    """No driver available for ride request."""
    pass


class RideNotFoundError(NotFoundError):
    """Ride not found."""
    pass


class RideAlreadyStartedError(BusinessLogicError):
    """Ride has already started."""
    pass


class RideAlreadyCompletedError(BusinessLogicError):
    """Ride has already been completed."""
    pass


class InsufficientWalletBalanceError(BusinessLogicError):
    """Insufficient balance in wallet."""
    pass


class PaymentFailedError(ExternalServiceError):
    """Payment processing failed."""
    pass


class SurgePricingError(BusinessLogicError):
    """Surge pricing calculation error."""
    pass


class InvalidRideStatusTransitionError(BusinessLogicError):
    """Invalid ride status transition."""
    pass


def custom_exception_handler(exc, context):
    """
    Custom exception handler for consistent API error responses.

    Returns standardized error format:
    {
        "success": false,
        "error": {
            "code": "ERROR_CODE",
            "message": "Human readable message",
            "details": {}
        }
    }
    """
    # Call REST framework's default exception handler first
    response = exception_handler(exc, context)

    # Handle our custom exceptions
    if isinstance(exc, SakayphException):
        status_code = getattr(exc, 'status_code', status.HTTP_400_BAD_REQUEST)

        # Map exception types to HTTP status codes
        if isinstance(exc, AuthenticationError):
            status_code = status.HTTP_401_UNAUTHORIZED
        elif isinstance(exc, AuthorizationError):
            status_code = status.HTTP_403_FORBIDDEN
        elif isinstance(exc, NotFoundError):
            status_code = status.HTTP_404_NOT_FOUND
        elif isinstance(exc, ConflictError):
            status_code = status.HTTP_409_CONFLICT
        elif isinstance(exc, RateLimitError):
            status_code = status.HTTP_429_TOO_MANY_REQUESTS
        elif isinstance(exc, ExternalServiceError):
            status_code = status.HTTP_502_BAD_GATEWAY

        response = Response(
            {
                'success': False,
                'error': {
                    'code': exc.code,
                    'message': exc.message,
                    'details': exc.details,
                }
            },
            status=status_code
        )

    # Handle Django validation errors
    elif response is not None:
        # Standardize DRF error format
        error_data = response.data
        if isinstance(error_data, dict):
            # Extract first error message
            message = 'Validation failed'
            details = {}
            for field, errors in error_data.items():
                if isinstance(errors, list):
                    message = str(errors[0])
                    details[field] = errors
                else:
                    message = str(errors)
                    details[field] = [str(errors)]

            response.data = {
                'success': False,
                'error': {
                    'code': 'VALIDATION_ERROR',
                    'message': message,
                    'details': details,
                }
            }
        elif isinstance(error_data, list):
            response.data = {
                'success': False,
                'error': {
                    'code': 'VALIDATION_ERROR',
                    'message': str(error_data[0]) if error_data else 'Validation failed',
                    'details': {'non_field_errors': error_data},
                }
            }

    # Log unhandled exceptions
    if response is None:
        logger.exception('Unhandled exception: %s', exc)
        response = Response(
            {
                'success': False,
                'error': {
                    'code': 'INTERNAL_SERVER_ERROR',
                    'message': 'An unexpected error occurred',
                    'details': {},
                }
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

    return response