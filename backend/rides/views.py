"""
Views for rides app - split into passenger, driver, and general modules.
"""
import logging
import uuid
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from django.db import models, transaction
from django.db.models import Sum, Avg
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status, generics
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync

from .models import Ride, RideLeg, RideMode, Location, PakyawanGroup, FareShare, StartVote, Vote
from .serializers import (
    RideCreateSerializer, RideSerializer, RideListSerializer,
    FareEstimateSerializer, RideModeSerializer, LocationSerializer,
    RideCancelSerializer, RideRateSerializer, RideAcceptSerializer,
    PakyawanGroupSerializer, FareShareSerializer,
    StartVoteSerializer, VoteSerializer,
)
from accounts.models import User, Passenger, Driver
from analytics.models import SurgePeriod, Rating, DriverEarnings
from analytics.serializers import DriverEarningsSummarySerializer, DriverEarningsHistorySerializer
from payments.models import Payment, Wallet, Receipt, Payout
from payments.serializers import PayoutSerializer
from core.permissions import IsPassenger, IsDriver, IsAccreditedDriver, IsRideParticipant, IsRidePassenger, IsRideDriver
from core.exceptions import (
    NoDriverAvailableError, RideNotFoundError,
    RideAlreadyStartedError, RideAlreadyCompletedError,
    InvalidRideStatusTransitionError, BusinessLogicError
)
from core.services import IGeocodingService, IFareCalculator, IDriverMatchingService, FareCalculatorService, OSRMDriverMatchingService
from core.osm_services import maps_service


def _broadcast_ride_status(ride, status, group_id=None):
    """Broadcast a ride status change to the ride's WebSocket group so every
    participant (owner, driver, and Pakyawan group members) is notified in
    real time of matched / ongoing / completed / cancelled transitions."""
    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            async_to_sync(channel_layer.group_send)(
                f'ride_{ride.id}',
                {
                    'type': 'ride.status_changed',
                    'ride_id': str(ride.id),
                    'status': status,
                    'group_id': str(group_id) if group_id else None,
                    'timestamp': timezone.now().isoformat(),
                }
            )
    except Exception:
        # Never fail a ride action because WebSocket notification failed
        pass


# ==================== Passenger Views ====================

class PassengerBookingViewSet(viewsets.GenericViewSet):
    """Passenger ride booking endpoints."""
    permission_classes = [IsAuthenticated, IsPassenger]

    def create(self, request):
        """Book a single ride."""
        serializer = RideCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        user = request.user

        try:
            with transaction.atomic():
                # Create or get pickup location
                pickup_location, _ = Location.objects.get_or_create(
                    latitude=data['pickup_lat'],
                    longitude=data['pickup_lng'],
                    defaults={
                        'street': data['pickup_address'],
                        'city': '',
                        'province': '',
                        'formatted_address': data['pickup_address'],
                    }
                )

                # Create or get dropoff location
                dropoff_location, _ = Location.objects.get_or_create(
                    latitude=data['dropoff_lat'],
                    longitude=data['dropoff_lng'],
                    defaults={
                        'street': data['dropoff_address'],
                        'city': '',
                        'province': '',
                        'formatted_address': data['dropoff_address'],
                    }
                )

                # Get ride mode
                mode = data['mode_code']  # Already a RideMode instance from SlugRelatedField

                # Calculate distance using OSRM or Haversine fallback
                try:
                    route = maps_service.get_directions(
                        origin=(data['pickup_lat'], data['pickup_lng']),
                        destination=(data['dropoff_lat'], data['dropoff_lng']),
                        mode='driving'
                    )
                    distance_km = route['distance_km']
                    duration_min = route['duration_min']
                except Exception:
                    # Fallback to Haversine
                    from math import radians, sin, cos, sqrt, atan2
                    R = 6371
                    lat1, lon1 = radians(data['pickup_lat']), radians(data['pickup_lng'])
                    lat2, lon2 = radians(data['dropoff_lat']), radians(data['dropoff_lng'])
                    dlat = lat2 - lat1
                    dlon = lon2 - lon1
                    a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
                    c = 2 * atan2(sqrt(a), sqrt(1-a))
                    distance_km = R * c
                    duration_min = int((distance_km / 30) * 60)  # 30 km/h average

                # Check for active surge periods at pickup location
                surge_multiplier = Decimal('1.0')
                active_surge = None
                now = timezone.now()
                try:
                    active_surges = SurgePeriod.objects.filter(
                        is_active=True,
                        start_time__lte=now,
                        end_time__gte=now,
                    )
                    for surge in active_surges:
                        if surge.area_geojson:
                            try:
                                area = surge.area_geojson
                                if area.get('type') == 'FeatureCollection':
                                    for feature in area.get('features', []):
                                        coords = feature.get('geometry', {}).get('coordinates', [])
                                        if coords:
                                            lons = [c[0] for c in coords]
                                            lats = [c[1] for c in coords]
                                            if (min(lons) <= data['pickup_lng'] <= max(lons) and
                                                    min(lats) <= data['pickup_lat'] <= max(lats)):
                                                if surge.multiplier > surge_multiplier:
                                                    surge_multiplier = surge.multiplier
                                                    active_surge = surge
                                                break
                                elif area.get('type') == 'Polygon':
                                    coords = area.get('coordinates', [[]])[0]
                                    if coords:
                                        lons = [c[0] for c in coords]
                                        lats = [c[1] for c in coords]
                                        if (min(lons) <= data['pickup_lng'] <= max(lons) and
                                                min(lats) <= data['pickup_lat'] <= max(lats)):
                                            if surge.multiplier > surge_multiplier:
                                                surge_multiplier = surge.multiplier
                                                active_surge = surge
                            except (ValueError, TypeError, KeyError):
                                continue
                        else:
                            # No area restriction - applies everywhere
                            if surge.multiplier > surge_multiplier:
                                surge_multiplier = surge.multiplier
                                active_surge = surge
                except Exception:
                    pass

                # Calculate fare with surge
                fare_svc = FareCalculatorService()
                breakdown = fare_svc.calculate_fare(
                    distance_km=distance_km,
                    ride_mode=mode.mode_code,
                    surge_multiplier=surge_multiplier,
                )

                # Create the ride
                ride = Ride.objects.create(
                    passenger=user,
                    mode=mode,
                    pickup_location=pickup_location,
                    dropoff_location=dropoff_location,
                    status=Ride.RideStatus.REQUESTED,
                    fare_estimate=breakdown.total,
                    is_trip_chain=data.get('is_trip_chain', False),
                    is_shared=data.get('is_shared', False),
                    leg_count=1,
                    passenger_notes=data.get('passenger_notes', ''),
                )

                # Create ride leg with surge reference
                RideLeg.objects.create(
                    ride=ride,
                    leg_no=1,
                    mode=mode,
                    origin_location=pickup_location,
                    destination_location=dropoff_location,
                    fare=breakdown.total,
                    distance_km=Decimal(str(round(distance_km, 2))),
                    eta_minutes=duration_min,
                    surge=active_surge,
                    status=RideLeg.LegStatus.PENDING,
                )

                # Serialize and return
                ride_serializer = RideSerializer(ride)
                return Response(ride_serializer.data, status=status.HTTP_201_CREATED)

        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def create_trip_chain(self, request):
        """Book a multi-leg trip (Isang Biyahe)."""
        return Response({'message': 'Trip chain booking - to be implemented'}, status=status.HTTP_501_NOT_IMPLEMENTED)

    def estimate_fare(self, request):
        """Estimate fare for a ride."""
        serializer = FareEstimateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        mode = data['mode_code']  # RideMode instance

        # Calculate distance using OSRM or Haversine fallback
        try:
            route = maps_service.get_directions(
                origin=(data['pickup_lat'], data['pickup_lng']),
                destination=(data['dropoff_lat'], data['dropoff_lng']),
                mode='driving'
            )
            distance_km = route['distance_km']
            duration_min = route['duration_min']
        except Exception:
            # Fallback to Haversine
            from math import radians, sin, cos, sqrt, atan2
            R = 6371
            lat1, lon1 = radians(data['pickup_lat']), radians(data['pickup_lng'])
            lat2, lon2 = radians(data['dropoff_lat']), radians(data['dropoff_lng'])
            dlat = lat2 - lat1
            dlon = lon2 - lon1
            a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
            c = 2 * atan2(sqrt(a), sqrt(1-a))
            distance_km = R * c
            duration_min = int((distance_km / 30) * 60)

        # Check for active surge periods at pickup location
        surge_multiplier = Decimal('1.0')
        active_surge = None
        now = timezone.now()
        try:
            active_surges = SurgePeriod.objects.filter(
                is_active=True,
                start_time__lte=now,
                end_time__gte=now,
            )
            for surge in active_surges:
                if surge.area_geojson:
                    try:
                        area = surge.area_geojson
                        if area.get('type') == 'FeatureCollection':
                            for feature in area.get('features', []):
                                coords = feature.get('geometry', {}).get('coordinates', [])
                                if coords:
                                    lons = [c[0] for c in coords]
                                    lats = [c[1] for c in coords]
                                    if (min(lons) <= data['pickup_lng'] <= max(lons) and
                                            min(lats) <= data['pickup_lat'] <= max(lats)):
                                        if surge.multiplier > surge_multiplier:
                                            surge_multiplier = surge.multiplier
                                            active_surge = surge
                                        break
                        elif area.get('type') == 'Polygon':
                            coords = area.get('coordinates', [[]])[0]
                            if coords:
                                lons = [c[0] for c in coords]
                                lats = [c[1] for c in coords]
                                if (min(lons) <= data['pickup_lng'] <= max(lons) and
                                        min(lats) <= data['pickup_lat'] <= max(lats)):
                                    if surge.multiplier > surge_multiplier:
                                        surge_multiplier = surge.multiplier
                                        active_surge = surge
                    except (ValueError, TypeError, KeyError):
                        continue
                else:
                    # No area restriction - applies everywhere
                    if surge.multiplier > surge_multiplier:
                        surge_multiplier = surge.multiplier
                        active_surge = surge
        except Exception:
            pass

        # Calculate fare with surge
        fare_svc = FareCalculatorService()
        breakdown = fare_svc.calculate_fare(
            distance_km=distance_km,
            ride_mode=mode.mode_code,
            surge_multiplier=surge_multiplier,
        )

        response_data = {
            'distance_km': round(distance_km, 2),
            'duration_min': duration_min,
            'base_fare': str(breakdown.base_fare),
            'distance_fare': str(breakdown.distance_fare),
            'booking_fee': str(breakdown.booking_fee),
            'surge_multiplier': str(breakdown.surge_multiplier),
            'surge_amount': str(breakdown.surge_amount),
            'total_fare': str(breakdown.total),
            'currency': 'PHP',
            'mode_code': mode.mode_code,
            'mode_name': mode.mode_name,
        }

        if active_surge:
            response_data['surge'] = {
                'id': str(active_surge.id),
                'name': active_surge.name,
                'surge_type': active_surge.surge_type,
                'multiplier': str(active_surge.multiplier),
            }

        return Response(response_data)

    def available_modes(self, request):
        """Get available ride modes."""
        modes = RideMode.objects.filter(is_active=True).order_by('display_order')
        return Response([
            {
                'mode_code': m.mode_code,
                'mode_name': m.mode_name,
                'base_fare': str(m.base_fare),
                'per_km_rate': str(m.per_km_rate),
                'seat_capacity': m.seat_capacity,
                'is_shared': m.is_shared,
                'category': m.category,
                'booking_fee': str(m.booking_fee),
            }
            for m in modes
        ])


class PassengerRideViewSet(viewsets.GenericViewSet):
    """Passenger ride management."""
    permission_classes = [IsAuthenticated, IsPassenger]

    def list(self, request):
        """List passenger's rides."""
        rides = Ride.objects.filter(passenger=request.user).order_by('-request_time')
        serializer = RideListSerializer(rides, many=True)
        return Response({'rides': serializer.data})

    def retrieve(self, request, ride_id=None):
        """Get ride details.

        Accessible to the ride's passenger (owner) and to any passenger who
        joined the ride's Pakyawan group (shared ride), so that joining
        passengers can refresh the Ride Details on the Pakyawan group page.
        """
        ride = (
            Ride.objects.select_related(
                'passenger', 'mode', 'pickup_location', 'dropoff_location'
            )
            .filter(id=ride_id)
            .filter(
                models.Q(passenger=request.user)
                | models.Q(pakyawan_group__fare_shares__passenger=request.user)
            )
            .first()
        )
        if ride is None:
            raise RideNotFoundError("Ride not found.")
        serializer = RideSerializer(ride)
        return Response({'ride': serializer.data})

    def cancel(self, request, ride_id=None):
        """Cancel a ride (passenger cancels)."""
        # Lazy import to avoid circular import
        from rides.models import Ride

        serializer = RideCancelSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data

        try:
            with transaction.atomic():
                ride = Ride.objects.select_for_update().get(
                    id=ride_id, passenger=request.user
                )

                if ride.status in [Ride.RideStatus.COMPLETED, Ride.RideStatus.CANCELLED]:
                    return Response(
                        {'error': f'Cannot cancel a ride that is already {ride.status.lower()}. '},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                ride.status = Ride.RideStatus.CANCELLED
                ride.cancellation_reason = data.get('reason', 'passenger_cancelled')
                ride.passenger_notes = data.get('notes', '')
                ride.save(update_fields=['status', 'cancellation_reason', 'passenger_notes', 'updated_at'])

                # Broadcast status change to all ride participants via WebSocket
                channel_layer = get_channel_layer()
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'ride.status_changed',
                        'ride_id': str(ride.id),
                        'status': ride.status,
                        'timestamp': timezone.now().isoformat(),
                    }
                )

                return Response({
                    'message': 'Ride cancelled.',
                }, status=status.HTTP_200_OK)

        except Ride.DoesNotExist:
            raise RideNotFoundError("Ride not found.")
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def rate(self, request, ride_id=None):
        """Rate a completed ride (passenger → driver) or rate a passenger (driver → passenger)."""
        # Lazy import to avoid circular import
        from rides.models import Ride
        from analytics.models import Rating

        serializer = RideRateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        user = request.user
        rating_type = data.get('rating_type', 'driver')
        score = data['rating']
        comment = data.get('comment', '')

        try:
            ride = Ride.objects.get(id=ride_id, status=Ride.RideStatus.COMPLETED)
        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found or not completed.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Verify user is a participant in the ride
        if user not in [ride.passenger, ride.driver]:
            return Response(
                {'error': 'You are not a participant in this ride.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Determine ratee based on rating_type and user role
        if rating_type == Rating.RatingType.DRIVER:
            if user != ride.passenger:
                return Response(
                    {'error': 'Only passengers can rate drivers.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            ratee = ride.driver
        elif rating_type == Rating.RatingType.PASSENGER:
            if user != ride.driver:
                return Response(
                    {'error': 'Only drivers can rate passengers.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            ratee = ride.passenger
        elif rating_type == Rating.RatingType.RIDE:
            ratee = ride.driver
        else:
            return Response(
                {'error': 'Invalid rating type.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not ratee:
            return Response(
                {'error': 'No ratee available for this ride.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Create or update rating (unique_together: ride, rater, rating_type)
        rating, created = Rating.objects.update_or_create(
            ride=ride,
            rater=user,
            rating_type=rating_type,
            defaults={
                'ratee': ratee,
                'score': score,
                'comment': comment,
            }
        )

        # Update driver/passenger average rating
        from django.db.models import Avg
        if rating_type == Rating.RatingType.DRIVER and ratee:
            try:
                driver_profile = Driver.objects.get(id=ratee)
                avg = Rating.objects.filter(
                    ratee=ratee, rating_type=Rating.RatingType.DRIVER
                ).aggregate(avg=Avg('score'))['avg']
                if avg is not None:
                    driver_profile.rating = round(avg, 2)
                    driver_profile.save(update_fields=['rating', 'updated_at'])
            except Driver.DoesNotExist:
                pass

        return Response({
            'message': 'Rating submitted successfully.',
            'rating': score,
            'rating_type': rating_type,
            'created': created,
        }, status=status.HTTP_200_OK)


class PassengerTrackingViewSet(viewsets.GenericViewSet):
    """Passenger ride tracking and safety."""
    permission_classes = [IsAuthenticated, IsPassenger]

    def track(self, request, ride_id=None):
        """Track ride in real-time."""
        return Response({'message': 'Track ride - to be implemented'}, status=status.HTTP_501_NOT_IMPLEMENTED)

    def share_trip(self, request, ride_id=None):
        """Share trip with trusted contacts."""
        return Response({'message': 'Share trip - to be implemented'}, status=status.HTTP_501_NOT_IMPLEMENTED)

    def trigger_sos(self, request, ride_id=None):
        """Trigger SOS emergency alert."""
        return Response({'message': 'SOS trigger - to be implemented'}, status=status.HTTP_501_NOT_IMPLEMENTED)


class PassengerHistoryViewSet(viewsets.GenericViewSet):
    """Passenger ride history."""
    permission_classes = [IsAuthenticated, IsPassenger]

    def list(self, request):
        """Get ride history."""
        rides = Ride.objects.filter(passenger=request.user).order_by('-request_time')
        serializer = RideListSerializer(rides, many=True)
        return Response({
            'history': serializer.data,
            'count': rides.count(),
        })

    def receipt(self, request, ride_id=None):
        """Get receipt for a completed ride."""
        try:
            ride = Ride.objects.get(id=ride_id, passenger=request.user)
        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if ride.status != Ride.RideStatus.COMPLETED:
            return Response(
                {'error': 'Receipt is only available for completed rides.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from payments.models import Payment, Receipt
        from payments.serializers import ReceiptSerializer

        try:
            payment = Payment.objects.get(
                ride=ride, user=request.user, status=Payment.PaymentStatus.COMPLETED
            )
        except Payment.DoesNotExist:
            return Response(
                {'error': 'No completed payment found for this ride.'},
                status=status.HTTP_404_NOT_FOUND
            )

        receipt, created = Receipt.objects.get_or_create(
            payment=payment,
            defaults={
                'receipt_type': Receipt.ReceiptType.RIDE_FARE,
            }
        )

        serializer = ReceiptSerializer(receipt)
        return Response({
            'receipt': serializer.data,
            'created': created,
        }, status=status.HTTP_200_OK)


# ==================== Driver Views ====================

class DriverRideViewSet(viewsets.GenericViewSet):
    """Driver ride management."""
    permission_classes = [IsAuthenticated, IsDriver, IsAccreditedDriver]

    def list_requests(self, request):
        """List incoming ride requests for driver."""
        # Lazy import to avoid circular import
        from rides.models import Ride
        from drivers.models import Vehicle

        driver = request.user  # User is the Driver subtype

        # Get driver's primary active vehicle
        primary_vehicle = Vehicle.objects.filter(
            driver=driver, status='active', is_primary=True
        ).first()

        # Base queryset: requested rides without a driver
        rides = Ride.objects.filter(
            status=Ride.RideStatus.REQUESTED,
        ).exclude(
            driver__isnull=False
        ).select_related('passenger', 'mode', 'pickup_location', 'dropoff_location').order_by('-request_time')

        # Filter by driver's primary vehicle type so drivers only see
        # requests matching the vehicle they are set to drive
        if primary_vehicle:
            rides = rides.filter(mode__mode_code=primary_vehicle.vehicle_type)
        else:
            # Driver has no primary vehicle — they cannot accept any rides
            rides = rides.none()

        serializer = RideSerializer(rides, many=True)
        return Response({'requests': serializer.data})

    def retrieve_request(self, request, ride_id=None):
        """Get ride request details."""
        # Lazy import to avoid circular import
        from rides.models import Ride

        try:
            ride = Ride.objects.select_related('passenger', 'mode', 'pickup_location', 'dropoff_location').get(id=ride_id)
        except Ride.DoesNotExist:
            raise RideNotFoundError("Ride not found.")
        serializer = RideSerializer(ride)
        return Response({'request': serializer.data})

    def accept(self, request, ride_id=None):
        """Accept a ride request."""
        # Lazy import to avoid circular import
        from rides.models import Ride, RideLeg
        from drivers.models import Vehicle

        serializer = RideAcceptSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        driver = request.user  # User object (Ride.driver is FK to User)

        try:
            with transaction.atomic():
                ride = Ride.objects.select_for_update().get(id=ride_id, status=Ride.RideStatus.REQUESTED)

                # Verify driver is not already assigned to another active ride
                if Ride.objects.filter(driver=driver).exclude(
                    status__in=[Ride.RideStatus.COMPLETED, Ride.RideStatus.CANCELLED]
                ).exists():
                    return Response(
                        {'error': 'You already have an active ride.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # Get the vehicle (from serializer data or driver's primary vehicle)
                vehicle_id = data.get('vehicle_id')
                vehicle = None
                if vehicle_id:
                    try:
                        vehicle = Vehicle.objects.get(id=vehicle_id, driver=driver, status='active')
                    except Vehicle.DoesNotExist:
                        return Response(
                            {'error': 'Vehicle not found or not active.'},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                else:
                    vehicle = Vehicle.objects.filter(driver=driver, status='active', is_primary=True).first()

                # Validate vehicle type matches ride mode
                if vehicle and vehicle.vehicle_type != ride.mode.mode_code:
                    return Response(
                        {
                            'error': (
                                f'Vehicle type ({vehicle.get_vehicle_type_display()}) does not match '
                                f'ride mode ({ride.mode.mode_name}). '
                                f'Please select a {ride.mode.mode_name} vehicle.'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                ride.driver = driver
                ride.vehicle = vehicle
                ride.status = Ride.RideStatus.MATCHED
                ride.matched_at = timezone.now()
                ride.save(update_fields=['driver', 'vehicle', 'status', 'matched_at', 'updated_at'])

                # If this shared ride belongs to a Pakyawan group, flip the
                # group to MATCHED so the driver badge reflects the matched
                # status consistently with the Pakyawan page's match flow.
                if ride.is_shared:
                    try:
                        group = ride.pakyawan_group
                        if group.group_status != PakyawanGroup.GroupStatus.MATCHED:
                            group.group_status = PakyawanGroup.GroupStatus.MATCHED
                            group.save(update_fields=['group_status'])
                    except PakyawanGroup.DoesNotExist:
                        pass

                # Set driver on ride leg
                RideLeg.objects.filter(ride=ride, leg_no=1).update(
                    driver=driver,
                    status=RideLeg.LegStatus.DRIVER_ASSIGNED,
                )

                self.log_driver_action('accept_ride', str(driver.pk), str(ride.id))

                # Broadcast status change to all ride participants via WebSocket
                channel_layer = get_channel_layer()
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'ride.status_changed',
                        'ride_id': str(ride.id),
                        'status': ride.status,
                        'timestamp': timezone.now().isoformat(),
                    }
                )

                ride_serializer = RideSerializer(ride)
                return Response({
                    'message': 'Ride accepted successfully.',
                    'ride': ride_serializer.data,
                }, status=status.HTTP_200_OK)

        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride request not found or already taken.'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def decline(self, request, ride_id=None):
        """Decline a ride request."""
        # Lazy import to avoid circular import
        from rides.models import Ride

        driver = request.user

        try:
            ride = Ride.objects.get(id=ride_id, status=Ride.RideStatus.REQUESTED)

            ride.status = Ride.RideStatus.DECLINED
            ride.save(update_fields=['status', 'updated_at'])

            self.log_driver_action('decline_ride', str(driver.pk), str(ride.id))

            # Broadcast status change to all ride participants via WebSocket
            channel_layer = get_channel_layer()
            async_to_sync(channel_layer.group_send)(
                f'ride_{ride.id}',
                {
                    'type': 'ride.status_changed',
                    'ride_id': str(ride.id),
                    'status': ride.status,
                    'timestamp': timezone.now().isoformat(),
                }
            )

            return Response({
                'message': 'Ride request declined.',
            }, status=status.HTTP_200_OK)

        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride request not found or already taken.'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def list_active(self, request):
        """List driver's active rides."""
        # Lazy import to avoid circular import
        from rides.models import Ride

        driver = request.user
        rides = Ride.objects.filter(
            driver=driver,
        ).exclude(
            status__in=[Ride.RideStatus.COMPLETED, Ride.RideStatus.CANCELLED]
        ).select_related('passenger', 'mode', 'pickup_location', 'dropoff_location').order_by('-request_time')

        serializer = RideSerializer(rides, many=True)
        return Response({'rides': serializer.data})

    def list_history(self, request):
        """List driver's ride history (completed and cancelled rides)."""
        from rides.models import Ride

        driver = request.user
        rides = Ride.objects.filter(
            driver=driver,
            status__in=[Ride.RideStatus.COMPLETED, Ride.RideStatus.CANCELLED],
        ).select_related('passenger', 'mode', 'pickup_location', 'dropoff_location').order_by('-request_time')

        serializer = RideSerializer(rides, many=True)
        return Response({'rides': serializer.data})

    def retrieve(self, request, ride_id=None):
        """Get ride details."""
        # Lazy import to avoid circular import
        from rides.models import Ride

        driver = request.user
        try:
            ride = Ride.objects.select_related('passenger', 'mode', 'pickup_location', 'dropoff_location').get(
                id=ride_id, driver=driver
            )
        except Ride.DoesNotExist:
            raise RideNotFoundError("Ride not found.")
        serializer = RideSerializer(ride)
        return Response({'ride': serializer.data})

    def start(self, request, ride_id=None):
        """Start a ride (driver begins trip after pickup)."""
        # Lazy import to avoid circular import
        from rides.models import Ride, RideLeg

        driver = request.user

        try:
            with transaction.atomic():
                ride = Ride.objects.select_for_update().get(
                    id=ride_id, driver=driver, status=Ride.RideStatus.MATCHED
                )

                ride.status = Ride.RideStatus.ONGOING
                ride.started_at = timezone.now()
                ride.save(update_fields=['status', 'started_at', 'updated_at'])

                # Start the ride leg
                RideLeg.objects.filter(ride=ride, leg_no=1).update(
                    status=RideLeg.LegStatus.ONGOING,
                    started_at=timezone.now(),
                )

                self.log_driver_action('start_ride', str(driver.pk), str(ride.id))

                # Broadcast status change to all ride participants via WebSocket
                channel_layer = get_channel_layer()
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'ride.status_changed',
                        'ride_id': str(ride.id),
                        'status': ride.status,
                        'timestamp': timezone.now().isoformat(),
                    }
                )

                ride_serializer = RideSerializer(ride)
                return Response({
                    'message': 'Ride started.',
                    'ride': ride_serializer.data,
                }, status=status.HTTP_200_OK)

        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found or not in matched status.'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def end(self, request, ride_id=None):
        """End a ride (driver completes trip)."""
        # Lazy import to avoid circular import
        from rides.models import Ride, RideLeg

        driver = request.user

        try:
            with transaction.atomic():
                ride = Ride.objects.select_for_update().get(
                    id=ride_id, driver=driver, status=Ride.RideStatus.ONGOING
                )

                ride.status = Ride.RideStatus.COMPLETED
                ride.ended_at = timezone.now()
                ride.final_fare = ride.fare_estimate
                ride.save(update_fields=['status', 'ended_at', 'final_fare', 'updated_at'])

                # Complete the ride leg
                RideLeg.objects.filter(ride=ride, leg_no=1).update(
                    status=RideLeg.LegStatus.COMPLETED,
                    completed_at=timezone.now(),
                )

                # Update driver stats
                driver_profile = getattr(driver, 'driver_profile', None)
                if driver_profile:
                    driver_profile.total_trips = (driver_profile.total_trips or 0) + 1
                    driver_profile.save(update_fields=['total_trips', 'updated_at'])

                self.log_driver_action('end_ride', str(driver.pk), str(ride.id))

                # Broadcast status change to all ride participants via WebSocket
                channel_layer = get_channel_layer()
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'ride.status_changed',
                        'ride_id': str(ride.id),
                        'status': ride.status,
                        'timestamp': timezone.now().isoformat(),
                    }
                )

                ride_serializer = RideSerializer(ride)
                return Response({
                    'message': 'Ride completed.',
                    'ride': ride_serializer.data,
                }, status=status.HTTP_200_OK)

        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found or not in ongoing status.'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def cancel(self, request, ride_id=None):
        """Cancel a ride (driver cancels)."""
        # Lazy import to avoid circular import
        from rides.models import Ride

        driver = request.user
        serializer = RideCancelSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data

        try:
            with transaction.atomic():
                ride = Ride.objects.select_for_update().get(
                    id=ride_id, driver=driver
                )

                if ride.status in [Ride.RideStatus.COMPLETED, Ride.RideStatus.CANCELLED]:
                    return Response(
                        {'error': f'Cannot cancel a ride that is already {ride.status.lower()}. '},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                ride.status = Ride.RideStatus.CANCELLED
                ride.cancellation_reason = data.get('reason', 'driver_cancelled')
                ride.driver_notes = data.get('notes', '')
                ride.cancelled_by = driver
                ride.cancelled_at = timezone.now()
                ride.save(update_fields=['status', 'cancellation_reason', 'driver_notes', 'cancelled_by', 'cancelled_at', 'updated_at'])

                self.log_driver_action('cancel_ride', str(driver.pk), str(ride.id))

                # Broadcast status change to all ride participants via WebSocket
                channel_layer = get_channel_layer()
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'ride.status_changed',
                        'ride_id': str(ride.id),
                        'status': ride.status,
                        'cancelled_by': str(ride.cancelled_by.id) if ride.cancelled_by else None,
                        'cancelled_by_name': ride.cancelled_by.full_name if ride.cancelled_by else None,
                        'cancellation_reason': ride.cancellation_reason,
                        'timestamp': timezone.now().isoformat(),
                    }
                )

                return Response({
                    'message': 'Ride cancelled.',
                }, status=status.HTTP_200_OK)

        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found.'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def rate_passenger(self, request, ride_id=None):
        """Rate a passenger (driver → passenger)."""
        from rides.models import Ride
        from analytics.models import Rating

        serializer = RideRateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        driver = request.user
        score = data['rating']
        comment = data.get('comment', '')

        try:
            ride = Ride.objects.get(
                id=ride_id, driver=driver, status=Ride.RideStatus.COMPLETED
            )
        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found or not completed.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Create or update passenger rating
        rating, created = Rating.objects.update_or_create(
            ride=ride,
            rater=driver,
            rating_type=Rating.RatingType.PASSENGER,
            defaults={
                'ratee': ride.passenger,
                'score': score,
                'comment': comment,
            }
        )

        return Response({
            'message': 'Passenger rated successfully.',
            'rating': score,
            'created': created,
        }, status=status.HTTP_200_OK)

    def log_driver_action(self, action: str, driver_id, ride_id: str = None):
        """Log driver action for audit trail."""
        import logging
        logger = logging.getLogger('rides.driver')
        details = {'driver_id': str(driver_id)}
        if ride_id:
            details['ride_id'] = str(ride_id)
        logger.info(f"Driver action: {action} | {details}")


class DriverEarningsViewSet(viewsets.GenericViewSet):
    """Driver earnings and payouts."""
    permission_classes = [IsAuthenticated, IsDriver]

    def summary(self, request):
        """Get earnings summary for the authenticated driver."""
        from decimal import Decimal
        driver = request.user
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')

        # Aggregate completed rides for this driver
        completed_rides = Ride.objects.filter(
            driver=driver,
            status=Ride.RideStatus.COMPLETED,
        )
        if start_date:
            completed_rides = completed_rides.filter(request_time__date__gte=start_date)
        if end_date:
            completed_rides = completed_rides.filter(request_time__date__lte=end_date)
        total_trips = completed_rides.count()
        gross_earnings = (
            completed_rides.aggregate(total=Sum('final_fare'))['total'] or Decimal('0.00')
        )
        cancelled_rides_qs = Ride.objects.filter(
            driver=driver,
            status=Ride.RideStatus.CANCELLED,
        )
        if start_date:
            cancelled_rides_qs = cancelled_rides_qs.filter(request_time__date__gte=start_date)
        if end_date:
            cancelled_rides_qs = cancelled_rides_qs.filter(request_time__date__lte=end_date)
        cancelled_rides = cancelled_rides_qs.count()

        # Platform fee (20% of gross)
        platform_fee = gross_earnings * Decimal('0.20')
        net_earnings = gross_earnings - platform_fee

        # Average fare
        average_fare = gross_earnings / total_trips if total_trips > 0 else Decimal('0.00')

        # Average rating received
        ratings_qs = Rating.objects.filter(
            ratee=driver,
            rating_type=Rating.RatingType.DRIVER,
        )
        if start_date:
            ratings_qs = ratings_qs.filter(created_at__date__gte=start_date)
        if end_date:
            ratings_qs = ratings_qs.filter(created_at__date__lte=end_date)
        avg_rating = ratings_qs.aggregate(avg=Avg('score'))['avg']
        average_rating = round(avg_rating, 2) if avg_rating else Decimal('0.00')

        # Surge earnings and tips from DriverEarnings model (summed across all dates in range)
        earnings_qs = DriverEarnings.objects.filter(driver=driver)
        if start_date:
            earnings_qs = earnings_qs.filter(date__gte=start_date)
        if end_date:
            earnings_qs = earnings_qs.filter(date__lte=end_date)
        earnings_totals = earnings_qs.aggregate(
            total_surge=Sum('surge_earnings'),
            total_tips=Sum('tips'),
            total_online_hours=Sum('online_hours'),
        )
        surge_earnings = earnings_totals['total_surge'] or Decimal('0.00')
        tips = earnings_totals['total_tips'] or Decimal('0.00')
        online_hours = earnings_totals['total_online_hours'] or Decimal('0.00')

        data = DriverEarningsSummarySerializer({
            'total_trips': total_trips,
            'completed_trips': total_trips,
            'cancelled_trips': cancelled_rides,
            'gross_earnings': gross_earnings,
            'platform_fee': platform_fee,
            'net_earnings': net_earnings,
            'average_fare': average_fare,
            'average_rating': average_rating,
            'surge_earnings': surge_earnings,
            'tips': tips,
            'online_hours': online_hours,
        })

        return Response({'summary': data.data})

    def history(self, request):
        """Get earnings history for the authenticated driver."""
        driver = request.user
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')

        earnings = DriverEarnings.objects.filter(driver=driver)
        if start_date:
            earnings = earnings.filter(date__gte=start_date)
        if end_date:
            earnings = earnings.filter(date__lte=end_date)
        earnings = earnings.order_by('-date')
        serializer = DriverEarningsHistorySerializer(earnings, many=True)
        return Response({'history': serializer.data})

    def request_payout(self, request):
        """Request a payout for the authenticated driver."""
        return Response(
            {'message': 'Use POST /api/v1/payments/payouts/request/ to request a payout.'},
            status=status.HTTP_200_OK,
        )

    def payout_history(self, request):
        """Get payout history for the authenticated driver."""
        driver = request.user
        payouts = Payout.objects.filter(driver=driver).order_by('-created_at')
        from payments.serializers import PayoutSerializer
        serializer = PayoutSerializer(payouts, many=True)
        return Response({'history': serializer.data})


# ==================== General Ride Views ====================

class RideViewSet(viewsets.GenericViewSet):
    """General ride endpoints."""
    permission_classes = [IsAuthenticated, IsRideParticipant]

    def retrieve(self, request, ride_id=None):
        """Get ride details."""
        return Response({'ride': {}})

    def ws_info(self, request, ride_id=None):
        """Get WebSocket connection info for real-time tracking."""
        return Response({
            'ws_url': f'/ws/ride/{ride_id}/',
            'events': [
                'ride.status_changed',
                'ride.driver_location',
                'ride.driver_en_route',
                'ride.started',
                'ride.completed',
                'sos.triggered',
            ]
        })


class RideLegViewSet(viewsets.GenericViewSet):
    """Ride leg endpoints."""
    permission_classes = [IsAuthenticated, IsRideParticipant]

    def list(self, request, ride_id=None):
        """List legs for a ride."""
        return Response({'legs': []})

    def retrieve(self, request, ride_id=None, leg_no=None):
        """Get leg details."""
        return Response({'leg': {}})


# ==================== Pakyawan Group Views ====================

class PakyawanGroupViewSet(viewsets.GenericViewSet):
    """ViewSet for Pakyawan share-ride group management."""
    queryset = PakyawanGroup.objects.all()
    serializer_class = PakyawanGroupSerializer
    permission_classes = [IsAuthenticated]

    def list(self, request):
        """List available pakyawan groups (forming status with open seats).
        Excludes seeded groups and the current user's own groups.
        Cancels stale FORMING groups older than 24 hours with unmatched seats
        so they do not pollute the Available Groups list."""
        # Cancel stale FORMING groups older than 24 hours that still have open seats
        PakyawanGroup.objects.filter(
            group_status=PakyawanGroup.GroupStatus.FORMING,
            matched_seats__lt=models.F('max_seats'),
            created_at__lt=timezone.now() - timedelta(hours=24),
        ).update(group_status=PakyawanGroup.GroupStatus.CANCELLED)

        groups = PakyawanGroup.objects.filter(
            group_status__in=[
                PakyawanGroup.GroupStatus.FORMING,
                PakyawanGroup.GroupStatus.MATCHED,
            ],
            matched_seats__lt=models.F('max_seats'),
            is_seeded=False,
        )
        serializer = self.get_serializer(groups, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        """Get pakyawan group details."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        serializer = self.get_serializer(group)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def join(self, request, pk=None):
        """Join an existing pakyawan group as a passenger."""
        group = get_object_or_404(PakyawanGroup, id=pk)

        # Use the group owner's ride (OneToOne relationship) so any passenger
        # can join any pakyawan group without needing their own ride.
        ride = group.ride

        if group.ride.passenger_id == request.user.id:
            return Response(
                {'error': 'Cannot join your own pakyawan group.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if group.group_status not in [
            PakyawanGroup.GroupStatus.FORMING,
            PakyawanGroup.GroupStatus.MATCHED,
        ]:
            return Response(
                {'error': 'Group is not accepting new members.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check for duplicate membership before attempting to add
        if group.fare_shares.filter(passenger=request.user).exists():
            return Response(
                {'error': 'You are already a member of this pakyawan group.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not group.add_passenger(request.user):
            return Response(
                {'error': 'Group is full.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Calculate fare share with breakdown
        total_fare = ride.fare_estimate
        share_amount = group.split_fare(total_fare)

        # Compute fare breakdown components per passenger (surge, booking_fee, etc.)
        base_fare_share = Decimal('0')
        distance_fare_share = Decimal('0')
        booking_fee_amount = Decimal('0')
        surge_amount = Decimal('0')

        if group.matched_seats > 0:
            seats = Decimal(group.matched_seats)

            # Booking fee from ride mode
            try:
                booking_fee_amount = Decimal(str(ride.mode.booking_fee)) / seats
            except (AttributeError, ValueError, TypeError):
                booking_fee_amount = Decimal('0')

            # Base fare from ride mode
            try:
                base_fare_share = Decimal(str(ride.mode.base_fare)) / seats
            except (AttributeError, ValueError, TypeError):
                base_fare_share = Decimal('0')

            # Surge from ride leg's surge period (if any)
            first_leg = ride.legs.first()
            if first_leg and first_leg.surge:
                try:
                    surge_multiplier = Decimal(str(first_leg.surge.multiplier))
                    surge_amount = (first_leg.fare * (surge_multiplier - 1)) / seats
                except (AttributeError, ValueError, TypeError):
                    surge_amount = Decimal('0')

            # Distance fare = remainder so components sum to share_amount
            distance_fare_share = share_amount - base_fare_share - booking_fee_amount - surge_amount
            if distance_fare_share < 0:
                distance_fare_share = Decimal('0')

        FareShare.objects.create(
            passenger=request.user,
            group=group,
            passenger_count=1,
            share_amount=share_amount,
            base_fare_share=base_fare_share,
            distance_fare_share=distance_fare_share,
            booking_fee_amount=booking_fee_amount,
            surge_amount=surge_amount,
            is_paid=False,
        )

        # Update ALL fare shares in the group with the same breakdown values
        # so every passenger pays an equal share (total_fare / matched_seats)
        FareShare.objects.filter(group=group).update(
            share_amount=share_amount,
            base_fare_share=base_fare_share,
            distance_fare_share=distance_fare_share,
            booking_fee_amount=booking_fee_amount,
            surge_amount=surge_amount,
        )

        serializer = self.get_serializer(group)

        # Notify group members via WebSocket that a new passenger joined
        try:
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'pakyawan.passenger_joined',
                        'ride_id': str(ride.id),
                        'group_id': str(group.id),
                        'passenger_id': str(request.user.id),
                        'passenger_name': request.user.full_name or request.user.phone,
                        'matched_seats': group.matched_seats,
                        'share_amount': str(share_amount),
                        'timestamp': timezone.now().isoformat(),
                    }
                )
        except Exception:
            # Don't fail the join if WebSocket notification fails
            pass

        return Response({
            'message': 'Joined pakyawan group.',
            'group': serializer.data,
            'share_amount': str(share_amount),
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def create_group(self, request):
        """Create a new pakyawan group from a ride."""
        logger = logging.getLogger('rides.pakyawan')
        try:
            ride_id = request.data.get('ride_id')
            direction = request.data.get('direction')
            max_seats = int(request.data.get('max_seats', 4))

            ride = get_object_or_404(Ride, id=ride_id, passenger=request.user)

            if not ride.mode.is_shared:
                return Response(
                    {'error': 'Ride mode does not support shared rides.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Check if ride already has a pakyawan group
            try:
                if ride.pakyawan_group:
                    return Response(
                        {'error': 'Ride already belongs to a pakyawan group.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            except PakyawanGroup.DoesNotExist:
                pass

            group = PakyawanGroup.objects.create(
                ride=ride,
                owner=ride.passenger,
                direction=direction,
                max_seats=max_seats,
                matched_seats=1,
                group_status=PakyawanGroup.GroupStatus.FORMING,
            )

            # Calculate fare share with breakdown (same logic as join action)
            total_fare = ride.fare_estimate
            share_amount = group.split_fare(total_fare)

            # Compute fare breakdown components per passenger (surge, booking_fee, etc.)
            base_fare_share = Decimal('0')
            distance_fare_share = Decimal('0')
            booking_fee_amount = Decimal('0')
            surge_amount = Decimal('0')

            seats = Decimal(group.matched_seats)

            # Booking fee from ride mode
            try:
                booking_fee_amount = Decimal(str(ride.mode.booking_fee)) / seats
            except (AttributeError, ValueError, TypeError):
                booking_fee_amount = Decimal('0')

            # Base fare from ride mode
            try:
                base_fare_share = Decimal(str(ride.mode.base_fare)) / seats
            except (AttributeError, ValueError, TypeError):
                base_fare_share = Decimal('0')

            # Surge from ride leg's surge period (if any)
            first_leg = ride.legs.first()
            if first_leg and first_leg.surge:
                try:
                    surge_multiplier = Decimal(str(first_leg.surge.multiplier))
                    surge_amount = (first_leg.fare * (surge_multiplier - 1)) / seats
                except (AttributeError, ValueError, TypeError):
                    surge_amount = Decimal('0')

            # Distance fare = remainder so components sum to share_amount
            distance_fare_share = share_amount - base_fare_share - booking_fee_amount - surge_amount
            if distance_fare_share < 0:
                distance_fare_share = Decimal('0')

            FareShare.objects.create(
                passenger=request.user,
                group=group,
                passenger_count=1,
                share_amount=share_amount,
                base_fare_share=base_fare_share,
                distance_fare_share=distance_fare_share,
                booking_fee_amount=booking_fee_amount,
                surge_amount=surge_amount,
                is_paid=False,
            )

            serializer = self.get_serializer(group)
            return Response({
                'message': 'Pakyawan group created.',
                'group': serializer.data,
            }, status=status.HTTP_201_CREATED)
        except Exception as e:
            logger.exception('Pakyawan group creation failed: %s', str(e))
            return Response(
                {'error': 'Failed to create pakyawan group.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    @action(detail=True, methods=['get'])
    def fare_shares(self, request, pk=None):
        """List fare shares for a pakyawan group."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        fare_shares = FareShare.objects.filter(group=group).order_by('created_at')
        serializer = FareShareSerializer(fare_shares, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def match_driver(self, request, pk=None):
        """Driver matches to a pakyawan group (accepts all rides in group)."""
        try:
            driver = request.user.driver_profile
        except Driver.DoesNotExist:
            return Response(
                {'error': 'Driver profile not found.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not driver.accepts_pakyawan:
            return Response(
                {'error': 'Driver does not accept pakyawan rides.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            with transaction.atomic():
                group = PakyawanGroup.objects.select_for_update().get(id=pk)
                ride = Ride.objects.select_for_update().get(id=group.ride_id)

                if group.group_status != PakyawanGroup.GroupStatus.FORMING:
                    return Response(
                        {'error': 'Group is not available for matching.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # Assign driver to group's primary ride
                ride.driver = request.user
                ride.status = Ride.RideStatus.MATCHED
                ride.matched_at = timezone.now()
                ride.save(update_fields=['driver', 'status', 'matched_at'])

                group.group_status = PakyawanGroup.GroupStatus.MATCHED
                group.save(update_fields=['group_status'])

                # Notify all group members (owner + passengers) that the ride is matched
                _broadcast_ride_status(ride, ride.status, group_id=group.id)
        except PakyawanGroup.DoesNotExist:
            return Response(
                {'error': 'Group not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(group)
        return Response({
            'message': 'Driver matched to pakyawan group.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def start(self, request, pk=None):
        """Start the pakyawan group ride (all legs ongoing)."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        ride = group.ride
        ride.status = Ride.RideStatus.ONGOING
        ride.save(update_fields=['status'])

        group.group_status = PakyawanGroup.GroupStatus.ONGOING
        group.save(update_fields=['group_status'])

        # Notify all group members that the ride is now ongoing
        _broadcast_ride_status(ride, ride.status, group_id=group.id)

        serializer = self.get_serializer(group)
        return Response({
            'message': 'Pakyawan group ride started.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def ask_start(self, request, pk=None):
        """Driver asks group members to start the ride (opens a timer-based start vote)."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        ride = group.ride

        # Only the driver can ask to start
        if ride.driver_id != request.user.id:
            return Response(
                {'error': 'Only the driver can ask to start the ride.'},
                status=status.HTTP_403_FORBIDDEN
            )

        if group.group_status != PakyawanGroup.GroupStatus.MATCHED:
            return Response(
                {'error': 'Group must be matched before starting a vote.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Close any existing open vote (counts as an extension if re-asked)
        existing_open = StartVote.objects.filter(
            group=group, status=StartVote.VoteStatus.OPEN
        ).first()
        if existing_open:
            existing_open.status = StartVote.VoteStatus.EXPIRED
            existing_open.save(update_fields=['status'])

        timer_seconds = int(request.data.get('timer_seconds', 60))
        expires_at = timezone.now() + timedelta(seconds=timer_seconds)

        with transaction.atomic():
            start_vote = StartVote.objects.create(
                group=group,
                status=StartVote.VoteStatus.OPEN,
                timer_seconds=timer_seconds,
                expires_at=expires_at,
            )
            # Reset all fare shares' accepted flag for the new vote
            FareShare.objects.filter(group=group).update(accepted=False)

        # Broadcast start vote opened to all ride participants
        try:
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'start_vote_opened',
                        'ride_id': str(ride.id),
                        'group_id': str(group.id),
                        'start_vote_id': str(start_vote.id),
                        'timer_seconds': timer_seconds,
                        'expires_at': expires_at.isoformat(),
                        'timestamp': timezone.now().isoformat(),
                    }
                )
        except Exception:
            # Never fail the vote action because WebSocket notification failed
            pass

        serializer = StartVoteSerializer(start_vote)
        return Response({
            'message': 'Start vote opened.',
            'start_vote': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def vote_start(self, request, pk=None):
        """Passenger votes accept/decline on the current start vote."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        ride = group.ride

        # Must be a group member (has a FareShare)
        fare_share = FareShare.objects.filter(group=group, passenger=request.user).first()
        if not fare_share:
            return Response(
                {'error': 'You are not a member of this pakyawan group.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Get the current open vote
        start_vote = StartVote.objects.filter(
            group=group, status=StartVote.VoteStatus.OPEN
        ).first()
        if not start_vote:
            return Response(
                {'error': 'No open start vote for this group.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check if vote expired
        if start_vote.is_expired:
            start_vote.status = StartVote.VoteStatus.EXPIRED
            start_vote.save(update_fields=['status'])
            return Response(
                {'error': 'Start vote has expired.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        choice = request.data.get('choice')
        if choice not in [Vote.Choice.ACCEPT, Vote.Choice.DECLINE]:
            return Response(
                {'error': 'Invalid vote choice. Must be "accept" or "decline".'},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            # Create or update vote (unique_together on start_vote + passenger)
            vote, created = Vote.objects.update_or_create(
                start_vote=start_vote,
                passenger=request.user,
                defaults={'choice': choice},
            )
            # Update fare share accepted flag
            fare_share.accepted = (choice == Vote.Choice.ACCEPT)
            fare_share.save(update_fields=['accepted'])

        # Broadcast vote update to all ride participants
        try:
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'start_vote_updated',
                        'ride_id': str(ride.id),
                        'group_id': str(group.id),
                        'start_vote_id': str(start_vote.id),
                        'passenger_id': str(request.user.id),
                        'passenger_name': getattr(request.user, 'full_name', ''),
                        'choice': choice,
                        'timestamp': timezone.now().isoformat(),
                    }
                )
        except Exception:
            pass

        # Check voting outcome
        total_members = FareShare.objects.filter(group=group).count()
        votes_cast = Vote.objects.filter(start_vote=start_vote).count()
        declined = Vote.objects.filter(
            start_vote=start_vote, choice=Vote.Choice.DECLINE
        ).count()

        if declined > 0:
            # Someone declined - end the vote, ride does not start
            start_vote.status = StartVote.VoteStatus.COMPLETED
            start_vote.save(update_fields=['status'])
            serializer = StartVoteSerializer(start_vote)
            return Response({
                'message': 'Vote recorded. A member declined, so the ride will not start.',
                'start_vote': serializer.data,
            }, status=status.HTTP_200_OK)

        if votes_cast >= total_members:
            # All accepted - start the ride
            start_vote.status = StartVote.VoteStatus.COMPLETED
            start_vote.save(update_fields=['status'])

            ride.status = Ride.RideStatus.ONGOING
            ride.save(update_fields=['status'])
            group.group_status = PakyawanGroup.GroupStatus.ONGOING
            group.save(update_fields=['group_status'])

            _broadcast_ride_status(ride, ride.status, group_id=group.id)

            serializer = StartVoteSerializer(start_vote)
            return Response({
                'message': 'All members accepted. Ride started.',
                'start_vote': serializer.data,
            }, status=status.HTTP_200_OK)

        serializer = StartVoteSerializer(start_vote)
        return Response({
            'message': 'Vote recorded.',
            'start_vote': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def force_start(self, request, pk=None):
        """Driver force-starts the ride without waiting for all votes."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        ride = group.ride

        if ride.driver_id != request.user.id:
            return Response(
                {'error': 'Only the driver can force-start the ride.'},
                status=status.HTTP_403_FORBIDDEN
            )

        if group.group_status != PakyawanGroup.GroupStatus.MATCHED:
            return Response(
                {'error': 'Group must be matched before force-starting.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        start_vote = StartVote.objects.filter(
            group=group, status=StartVote.VoteStatus.OPEN
        ).first()
        if not start_vote:
            return Response(
                {'error': 'No open start vote for this group.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            start_vote.status = StartVote.VoteStatus.FORCE_STARTED
            start_vote.save(update_fields=['status'])

            ride.status = Ride.RideStatus.ONGOING
            ride.save(update_fields=['status'])
            group.group_status = PakyawanGroup.GroupStatus.ONGOING
            group.save(update_fields=['group_status'])

        _broadcast_ride_status(ride, ride.status, group_id=group.id)

        serializer = StartVoteSerializer(start_vote)
        return Response({
            'message': 'Ride force-started by driver.',
            'start_vote': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        """Complete the pakyawan group ride."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        ride = group.ride

        # Only the assigned driver can complete the ride
        if ride.driver_id != request.user.id:
            return Response(
                {'error': 'Only the assigned driver can complete this ride.'},
                status=status.HTTP_403_FORBIDDEN
            )

        if ride.status != Ride.RideStatus.ONGOING:
            return Response(
                {'error': 'Ride is not in ongoing state.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        ride.status = Ride.RideStatus.COMPLETED
        ride.ended_at = timezone.now()
        ride.final_fare = ride.fare_estimate
        ride.save(update_fields=['status', 'ended_at', 'final_fare', 'updated_at'])

        # Update driver stats
        driver_profile = getattr(request.user, 'driver_profile', None)
        if driver_profile:
            driver_profile.total_trips = (driver_profile.total_trips or 0) + 1
            driver_profile.save(update_fields=['total_trips', 'updated_at'])

        group.group_status = PakyawanGroup.GroupStatus.COMPLETED
        group.save(update_fields=['group_status'])

        # Notify all group members that the ride has ended
        _broadcast_ride_status(ride, ride.status, group_id=group.id)

        serializer = self.get_serializer(group)
        return Response({
            'message': 'Pakyawan group ride completed.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def leave_group(self, request, pk=None):
        """Member leaves a pakyawan group.
        Owner leaving with others remaining transfers ownership;
        owner leaving alone cancels the group.
        """
        group = get_object_or_404(PakyawanGroup, id=pk)

        if group.group_status != PakyawanGroup.GroupStatus.FORMING:
            return Response(
                {'error': 'Cannot leave a group that is not forming.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Verify user is a member of the group
        fare_share = FareShare.objects.filter(group=group, passenger=request.user).first()
        if not fare_share:
            return Response(
                {'error': 'You are not a member of this group.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        is_owner = group.owner_id == request.user.id

        # Remove the member's fare share (soft delete via SoftDeleteModel)
        fare_share.delete()

        # Decrement matched seats
        if group.matched_seats > 0:
            group.matched_seats -= 1
            group.save(update_fields=['matched_seats'])

        if is_owner:
            if group.matched_seats > 0:
                # Transfer ownership to earliest-joined remaining member
                remaining = FareShare.objects.filter(group=group).order_by('created_at').first()
                if remaining:
                    group.owner = remaining.passenger
                    group.save(update_fields=['owner'])
                    serializer = self.get_serializer(group)
                    return Response({
                        'message': 'You left the group. Ownership transferred to another member.',
                        'group': serializer.data,
                    }, status=status.HTTP_200_OK)
            # No members remain — cancel the group and underlying ride
            group.group_status = PakyawanGroup.GroupStatus.CANCELLED
            group.save(update_fields=['group_status'])
            ride = group.ride
            ride.status = Ride.RideStatus.CANCELLED
            ride.save(update_fields=['status'])

            # Notify all group members that the ride was cancelled
            _broadcast_ride_status(ride, ride.status, group_id=group.id)

            serializer = self.get_serializer(group)
            return Response({
                'message': 'You left the group. Group cancelled as no members remain.',
                'group': serializer.data,
            }, status=status.HTTP_200_OK)

        serializer = self.get_serializer(group)
        return Response({
            'message': 'You left the pakyawan group.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def cancel_group(self, request, pk=None):
        """Owner cancels the pakyawan group and underlying ride."""
        group = get_object_or_404(PakyawanGroup, id=pk)

        if group.owner_id != request.user.id:
            return Response(
                {'error': 'Only the group owner can cancel the group.'},
                status=status.HTTP_403_FORBIDDEN
            )

        if group.group_status != PakyawanGroup.GroupStatus.FORMING:
            return Response(
                {'error': 'Cannot cancel a group that is not forming.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Cancel underlying ride
        ride = group.ride
        ride.status = Ride.RideStatus.CANCELLED
        ride.save(update_fields=['status'])

        # Notify all group members that the ride was cancelled
        _broadcast_ride_status(ride, ride.status, group_id=group.id)

        # Soft-delete unpaid fare shares
        FareShare.objects.filter(group=group, is_paid=False).delete()

        group.group_status = PakyawanGroup.GroupStatus.CANCELLED
        group.save(update_fields=['group_status'])

        serializer = self.get_serializer(group)
        return Response({
            'message': 'Pakyawan group cancelled.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def transfer_ownership(self, request, pk=None):
        """Transfer group ownership to another member."""
        group = get_object_or_404(PakyawanGroup, id=pk)

        if group.owner_id != request.user.id:
            return Response(
                {'error': 'Only the group owner can transfer ownership.'},
                status=status.HTTP_403_FORBIDDEN
            )

        new_owner_id = request.data.get('new_owner_id')
        if not new_owner_id:
            return Response(
                {'error': 'new_owner_id is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Verify target is a member of the group
        membership = FareShare.objects.filter(group=group, passenger_id=new_owner_id).first()
        if not membership:
            return Response(
                {'error': 'Target passenger is not a member of this group.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        group.owner_id = new_owner_id
        group.save(update_fields=['owner'])

        serializer = self.get_serializer(group)
        return Response({
            'message': 'Ownership transferred.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def decline(self, request, pk=None):
        """Driver declines a pakyawan group request.

        Removes the driver from the ride, returns the group to FORMING,
        and broadcasts ride_declined to all group members.
        """
        try:
            with transaction.atomic():
                group = PakyawanGroup.objects.select_for_update().get(id=pk)
                ride = Ride.objects.select_for_update().get(id=group.ride_id)

                # Only the assigned driver can decline
                if ride.driver_id != request.user.id:
                    return Response(
                        {'error': 'Only the assigned driver can decline this group.'},
                        status=status.HTTP_403_FORBIDDEN
                    )

                if group.group_status != PakyawanGroup.GroupStatus.MATCHED:
                    return Response(
                        {'error': 'Group is not in matched state.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                ride.driver = None
                ride.status = Ride.RideStatus.REQUESTED
                ride.save(update_fields=['driver', 'status'])

                group.group_status = PakyawanGroup.GroupStatus.FORMING
                group.save(update_fields=['group_status'])
        except PakyawanGroup.DoesNotExist:
            return Response(
                {'error': 'Group not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Broadcast ride_declined to all group members
        try:
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'ride.declined',
                        'ride_id': str(ride.id),
                        'group_id': str(group.id),
                        'driver_id': str(request.user.id),
                        'driver_name': getattr(request.user, 'full_name', ''),
                        'timestamp': timezone.now().isoformat(),
                    }
                )
        except Exception:
            pass

        serializer = self.get_serializer(group)
        return Response({
            'message': 'Driver declined the pakyawan group. Group returned to forming.',
            'group': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def pay_share(self, request, pk=None):
        """Passenger pays their fare share for a completed pakyawan group ride."""
        group = get_object_or_404(PakyawanGroup, id=pk)
        ride = group.ride

        # Only group members can pay their share
        fare_share = FareShare.objects.filter(group=group, passenger=request.user).first()
        if not fare_share:
            return Response(
                {'error': 'You are not a member of this pakyawan group.'},
                status=status.HTTP_403_FORBIDDEN
            )

        if fare_share.is_paid:
            return Response(
                {'error': 'Your fare share has already been paid.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if ride.status != Ride.RideStatus.COMPLETED:
            return Response(
                {'error': 'Payment is only available for completed rides.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        payment_method = request.data.get('payment_method', Payment.PaymentMethod.WALLET)

        with transaction.atomic():
            # Create payment record for this passenger's share
            payment = Payment.objects.create(
                user=request.user,
                ride=ride,
                payment_type=Payment.PaymentType.RIDE_FARE,
                payment_method=payment_method,
                amount=fare_share.share_amount,
                base_fare_amount=fare_share.base_fare_share,
                distance_fare_amount=fare_share.distance_fare_share,
                booking_fee_amount=fare_share.booking_fee_amount,
                surge_amount=fare_share.surge_amount,
                status=Payment.PaymentStatus.PROCESSING,
            )

            # Process wallet deduction
            if payment_method == Payment.PaymentMethod.WALLET:
                wallet = get_object_or_404(Wallet, user=request.user)
                share_amount = fare_share.share_amount
                if wallet.balance < share_amount:
                    payment.status = Payment.PaymentStatus.FAILED
                    payment.save()
                    return Response(
                        {'error': 'Insufficient wallet balance.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                wallet.balance -= share_amount
                wallet.last_transaction_at = timezone.now()
                wallet.save()

                # Credit driver's wallet (only if a driver is assigned to the ride)
                if ride.driver:
                    driver_wallet, _ = Wallet.objects.get_or_create(
                        user=ride.driver,
                        wallet_type=Wallet.WalletType.DRIVER,
                        defaults={'balance': Decimal('0.00'), 'currency': 'PHP'},
                    )
                    driver_wallet.balance += share_amount
                    driver_wallet.last_transaction_at = timezone.now()
                    driver_wallet.save()

                    # Create driver payout record
                    Payout.objects.create(
                        driver=ride.driver,
                        amount=share_amount,
                        status=Payout.PayoutStatus.COMPLETED,
                        period_start=timezone.now(),
                        period_end=timezone.now(),
                        payout_method=payment_method,
                        payout_account='',
                        payout_name='',
                        external_reference=payment.external_reference or f"PAY-{uuid.uuid4().hex[:8].upper()}",
                        gateway_response=payment.gateway_response,
                        processed_at=timezone.now(),
                    )

            external_ref = f"{payment_method.upper()}-{uuid.uuid4().hex[:8].upper()}"
            payment.external_reference = external_ref
            payment.gateway_response = {
                'transaction_id': external_ref,
                'status': 'success',
                'gateway': payment_method,
                'processed_at': timezone.now().isoformat(),
            }
            payment.status = Payment.PaymentStatus.COMPLETED
            payment.processed_at = timezone.now()
            payment.save()

            # Mark fare share as paid
            fare_share.is_paid = True
            fare_share.paid_at = timezone.now()
            fare_share.payment = payment
            fare_share.save()

            # Create receipt
            Receipt.objects.create(
                payment=payment,
                receipt_type=Receipt.ReceiptType.RIDE_FARE,
            )

        # Broadcast fare share paid to all group members
        try:
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f'ride_{ride.id}',
                    {
                        'type': 'fare_share_paid',
                        'ride_id': str(ride.id),
                        'group_id': str(group.id),
                        'passenger_id': str(request.user.id),
                        'passenger_name': getattr(request.user, 'full_name', ''),
                        'share_amount': str(fare_share.share_amount),
                        'timestamp': timezone.now().isoformat(),
                    }
                )
        except Exception:
            pass

        serializer = FareShareSerializer(fare_share)
        return Response({
            'message': 'Fare share paid successfully.',
            'fare_share': serializer.data,
        }, status=status.HTTP_200_OK)