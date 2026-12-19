"""
Views for analytics app - Surge Period, Ratings, Admin Dashboard (Features #8 & #9).
"""
import logging
from decimal import Decimal
from django.db import models
from django.utils import timezone
from django.db.models import Avg, Count, Sum, Q
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404

from analytics.models import SurgePeriod, Rating, DriverEarnings, PassengerSpending, WeatherAlert, AutoSurgeTrigger, SurgeNotification
from analytics.serializers import (
    SurgePeriodSerializer,
    RatingSerializer,
    SystemMetricsSerializer,
    DriverPerformanceSerializer,
    SurgePeriodSummarySerializer,
    WeatherAlertSerializer,
    AutoSurgeTriggerSerializer,
    SurgeNotificationSerializer,
    DriverEarningsSerializer,
    DriverEarningsSummarySerializer,
    DriverEarningsHistorySerializer,
    PassengerReportSummarySerializer,
    RatingBreakdownSerializer,
    PassengerSpendingSerializer,
)
from accounts.models import User, Driver
from rides.models import Ride
from payments.models import Payment
from core.permissions import IsAdminUser, IsDriver, IsPassenger, IsRideParticipant

logger = logging.getLogger('analytics')


# ==================== Surge Period ViewSet ====================

class SurgePeriodViewSet(viewsets.ModelViewSet):
    """
    ViewSet for SurgePeriod management (Bagyo Mode / Surge Pricing).

    Provides CRUD operations for surge periods. Only admin/staff users
    can create, update, or delete surge periods. All authenticated users
    can view active surge periods.
    """
    queryset = SurgePeriod.objects.all()
    serializer_class = SurgePeriodSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Filter surge periods based on query params."""
        queryset = SurgePeriod.objects.filter(is_deleted=False)

        # Filter by active status
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')

        # Filter by surge type
        surge_type = self.request.query_params.get('surge_type')
        if surge_type:
            queryset = queryset.filter(surge_type=surge_type)

        # Filter currently active surge periods
        currently_active = self.request.query_params.get('currently_active')
        if currently_active is not None and currently_active.lower() == 'true':
            now = timezone.now()
            queryset = queryset.filter(
                is_active=True,
                start_time__lte=now,
                end_time__gte=now,
            )

        return queryset.order_by('-start_time')

    def get_permissions(self):
        """Admin-only for write operations, authenticated for read."""
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated(), IsAdminUser()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        """Set the created_by field to the current user."""
        serializer.save(created_by=self.request.user)

    @action(detail=False, methods=['get'])
    def active(self, request):
        """Get all currently active surge periods."""
        now = timezone.now()
        active = SurgePeriod.objects.filter(
            is_active=True,
            start_time__lte=now,
            end_time__gte=now,
        )
        serializer = self.get_serializer(active, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def applicable(self, request):
        """
        Get applicable surge multiplier for a given location and time.

        Query params: lat, lng, ride_mode
        Returns the highest applicable surge multiplier for the location.
        """
        lat = request.query_params.get('lat')
        lng = request.query_params.get('lng')

        now = timezone.now()
        active_surges = SurgePeriod.objects.filter(
            is_active=True,
            start_time__lte=now,
            end_time__gte=now,
        )

        # If area_geojson is provided, check if point is within the area
        applicable = []
        for surge in active_surges:
            if surge.area_geojson:
                # Simple bounding box check (in production, use proper GeoJSON point-in-polygon)
                try:
                    area = surge.area_geojson
                    if area.get('type') == 'FeatureCollection':
                        for feature in area.get('features', []):
                            coords = feature.get('geometry', {}).get('coordinates', [])
                            if coords and lat and lng:
                                # Bounding box check
                                lons = [c[0] for c in coords]
                                lats = [c[1] for c in coords]
                                if (min(lons) <= float(lng) <= max(lons) and
                                        min(lats) <= float(lat) <= max(lats)):
                                    applicable.append(surge)
                                    break
                    elif area.get('type') == 'Polygon':
                        coords = area.get('coordinates', [[]])[0]
                        if coords and lat and lng:
                            lons = [c[0] for c in coords]
                            lats = [c[1] for c in coords]
                            if (min(lons) <= float(lng) <= max(lons) and
                                    min(lats) <= float(lat) <= max(lats)):
                                applicable.append(surge)
                except (ValueError, TypeError, KeyError):
                    continue
            else:
                # No area restriction - applies everywhere
                applicable.append(surge)

        if applicable:
            max_multiplier = max(s.multiplier for s in applicable)
            serializer = self.get_serializer(applicable, many=True)
            return Response({
                'applicable_surges': serializer.data,
                'max_multiplier': str(max_multiplier),
            })

        return Response({
            'applicable_surges': [],
            'max_multiplier': '1.0',
        })


# ==================== Rating ViewSet ====================

class RatingViewSet(viewsets.ModelViewSet):
    """
    ViewSet for Rating management.

    Supports bidirectional ratings:
    - DRIVER rating: passenger rates driver (existing)
    - PASSENGER rating: driver rates passenger (new)
    - RIDE rating: overall ride experience
    """
    queryset = Rating.objects.all()
    serializer_class = RatingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Users can see ratings they gave or received."""
        queryset = Rating.objects.all()
        user = self.request.user

        # Filter by role
        rating_type = self.request.query_params.get('rating_type')
        if rating_type:
            queryset = queryset.filter(rating_type=rating_type)

        # Users see ratings they gave or ratings about them
        queryset = queryset.filter(
            Q(rater=user) | Q(ratee=user)
        ).order_by('-created_at')
        return queryset

    def get_permissions(self):
        """Anyone authenticated can create a rating. Owners can update/delete."""
        if self.action == 'create':
            return [IsAuthenticated()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        """Set the rater to the current user."""
        serializer.save(rater=self.request.user)

    @action(detail=False, methods=['post'])
    def rate_ride(self, request):
        """
        Rate a completed ride (passenger → driver) or rate a passenger (driver → passenger).

        Request body:
        {
            "ride_id": "<uuid>",
            "rating_type": "driver" | "passenger" | "ride",
            "score": 1-5,
            "comment": "optional"
        }
        """
        from rides.serializers import RideRateSerializer

        serializer = RideRateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        user = request.user
        rating_type = data.get('rating_type', 'driver')
        score = data['rating']
        comment = data.get('comment', '')
        ride_id = data.get('ride_id')

        if not ride_id:
            return Response(
                {'error': 'ride_id is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            ride = Ride.objects.get(id=ride_id)
        except Ride.DoesNotExist:
            return Response(
                {'error': 'Ride not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Verify user is a participant in the ride
        is_participant = user == ride.passenger or user == ride.driver
        if not is_participant:
            # Check if user is a Pakyawan group member for this ride
            try:
                from rides.models import PakyawanGroup
                group = PakyawanGroup.objects.get(ride=ride)
                is_participant = group.fare_shares.filter(passenger=user).exists()
            except PakyawanGroup.DoesNotExist:
                pass

        if not is_participant:
            return Response(
                {'error': 'You are not a participant in this ride.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Determine ratee based on rating_type
        if rating_type == Rating.RatingType.DRIVER:
            # Only passengers (including Pakyawan group members) can rate drivers
            if user != ride.passenger:
                # Check if user is a Pakyawan group member
                try:
                    from rides.models import PakyawanGroup
                    group = PakyawanGroup.objects.get(ride=ride)
                    is_group_member = group.fare_shares.filter(passenger=user).exists()
                except PakyawanGroup.DoesNotExist:
                    is_group_member = False
                if not is_group_member:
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
            ratee = ride.driver  # Ride experience rated against driver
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

        # Create or update rating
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
            'rating': RatingSerializer(rating).data,
            'created': created,
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=False, methods=['get'])
    def my_ratings(self, request):
        """Get ratings given by the current user."""
        ratings = Rating.objects.filter(rater=request.user).order_by('-created_at')
        serializer = self.get_serializer(ratings, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def received_ratings(self, request):
        """Get ratings received by the current user."""
        ratings = Rating.objects.filter(ratee=request.user).order_by('-created_at')
        serializer = self.get_serializer(ratings, many=True)
        return Response(serializer.data)


# ==================== Admin Dashboard ViewSet ====================

class AdminDashboardViewSet(viewsets.ViewSet):
    """
    ViewSet for Admin Dashboard - system metrics, driver performance, surge overview.

    Only accessible by admin/staff users.
    """
    permission_classes = [IsAuthenticated, IsAdminUser]

    def list(self, request):
        """Get overall system metrics."""
        total_users = User.objects.count()
        total_drivers = Driver.objects.count()
        total_passengers = User.objects.filter(
            Q(id__in=User.objects.exclude(id__in=Driver.objects.values_list('id', flat=True)))
        ).count()
        total_rides = Ride.objects.count()
        completed_rides = Ride.objects.filter(status=Ride.RideStatus.COMPLETED).count()
        cancelled_rides = Ride.objects.filter(status=Ride.RideStatus.CANCELLED).count()
        active_surge_periods = SurgePeriod.objects.filter(
            is_active=True,
            start_time__lte=timezone.now(),
            end_time__gte=timezone.now(),
        ).count()

        total_revenue = (
            Ride.objects.filter(status=Ride.RideStatus.COMPLETED)
            .aggregate(total=Sum('final_fare'))['total'] or Decimal('0.00')
        )
        platform_fee_revenue = (
            Ride.objects.filter(status=Ride.RideStatus.COMPLETED)
            .aggregate(total=Sum('cancellation_fee'))['total'] or Decimal('0.00')
        )

        metrics = SystemMetricsSerializer({
            'total_users': total_users,
            'total_drivers': total_drivers,
            'total_passengers': total_passengers,
            'total_rides': total_rides,
            'completed_rides': completed_rides,
            'cancelled_rides': cancelled_rides,
            'active_surge_periods': active_surge_periods,
            'total_revenue': total_revenue,
            'platform_fee_revenue': platform_fee_revenue,
        })

        return Response(metrics.data)

    @action(detail=False, methods=['get'])
    def driver_performance(self, request):
        """Get driver performance metrics."""
        drivers = Driver.objects.all()
        data = []
        for driver in drivers:
            total_trips = Ride.objects.filter(driver=driver.id, status=Ride.RideStatus.COMPLETED).count()
            avg_rating = Rating.objects.filter(
                ratee=driver.id, rating_type=Rating.RatingType.DRIVER
            ).aggregate(avg=Avg('score'))['avg']
            total_earnings = (
                Ride.objects.filter(driver=driver.id, status=Ride.RideStatus.COMPLETED)
                .aggregate(total=Sum('final_fare'))['total'] or Decimal('0.00')
            )

            data.append(DriverPerformanceSerializer({
                'driver_id': driver.pk,
                'driver_name': driver.id.full_name,
                'total_trips': total_trips,
                'average_rating': round(avg_rating, 2) if avg_rating else Decimal('0.00'),
                'total_earnings': total_earnings,
                'online_hours': Decimal('0.00'),  # TODO: track online hours
                'accreditation_status': driver.accreditation_status,
            }).data)

        return Response(data)

    @action(detail=False, methods=['get'])
    def surge_summary(self, request):
        """Get surge period summary by type."""
        surge_types = SurgePeriod.SurgeType.choices
        data = []
        for surge_type_code, surge_type_label in surge_types:
            surges = SurgePeriod.objects.filter(surge_type=surge_type_code)
            active_count = surges.filter(
                is_active=True,
                start_time__lte=timezone.now(),
                end_time__gte=timezone.now(),
            ).count()
            avg_multiplier = surges.aggregate(avg=Avg('multiplier'))['avg']
            total_affected = Ride.objects.filter(
                legs__surge__surge_type=surge_type_code,
                status=Ride.RideStatus.COMPLETED,
            ).distinct().count()

            data.append(SurgePeriodSummarySerializer({
                'surge_type': surge_type_label,
                'active_count': active_count,
                'average_multiplier': round(avg_multiplier, 1) if avg_multiplier else Decimal('1.0'),
                'total_affected_rides': total_affected,
            }).data)

        return Response(data)


# ==================== Passenger Reports ViewSet ====================

class PassengerReportsViewSet(viewsets.ViewSet):
    """
    ViewSet for Passenger Reports & Analytics.

    Provides ride statistics, spending breakdown, and rating history
    for the authenticated passenger.
    """
    permission_classes = [IsAuthenticated, IsPassenger]

    def list(self, request):
        """Get full passenger report summary (combined endpoint)."""
        user = request.user
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')

        rides = Ride.objects.filter(passenger=user).exclude(status=Ride.RideStatus.DECLINED)
        if start_date:
            rides = rides.filter(request_time__date__gte=start_date)
        if end_date:
            rides = rides.filter(request_time__date__lte=end_date)

        total_rides = rides.count()
        completed_rides = rides.filter(status=Ride.RideStatus.COMPLETED).count()
        cancelled_rides = rides.filter(status=Ride.RideStatus.CANCELLED).count()

        total_spent = (
            rides.filter(status=Ride.RideStatus.COMPLETED)
            .aggregate(total=Sum('final_fare'))['total'] or 0
        )
        average_fare = (
            total_spent / completed_rides if completed_rides > 0 else 0
        )

        # Active ride check
        active_ride = rides.filter(
            status__in=[
                Ride.RideStatus.REQUESTED,
                Ride.RideStatus.MATCHED,
                Ride.RideStatus.DRIVER_EN_ROUTE,
                Ride.RideStatus.ONGOING,
            ]
        ).exists()

        # Pending payments
        pending_payments_qs = Payment.objects.filter(
            user=user,
            status__in=['pending', 'processing'],
        )
        if start_date:
            pending_payments_qs = pending_payments_qs.filter(created_at__date__gte=start_date)
        if end_date:
            pending_payments_qs = pending_payments_qs.filter(created_at__date__lte=end_date)
        pending_payments = pending_payments_qs.count()

        # Rides by status
        rides_by_status = []
        for status_code, status_label in Ride.RideStatus.choices:
            count = rides.filter(status=status_code).count()
            rides_by_status.append({
                'status': status_code,
                'status_label': status_label,
                'count': count,
            })

        # Rides by mode
        rides_by_mode = []
        for mode in rides.values('mode__mode_code', 'mode__mode_name').annotate(count=Count('id')):
            rides_by_mode.append({
                'mode_code': mode['mode__mode_code'],
                'mode_name': mode['mode__mode_name'],
                'count': mode['count'],
            })

        # Ratings given (passenger -> driver)
        ratings_given = Rating.objects.filter(rater=user, rating_type=Rating.RatingType.DRIVER)
        if start_date:
            ratings_given = ratings_given.filter(created_at__date__gte=start_date)
        if end_date:
            ratings_given = ratings_given.filter(created_at__date__lte=end_date)
        ratings_given_breakdown = []
        for score in range(1, 6):
            count = ratings_given.filter(score=score).count()
            ratings_given_breakdown.append({
                'score': score,
                'count': count,
                'label': f'{score} star{"s" if score > 1 else ""}',
            })

        # Ratings received (driver -> passenger)
        ratings_received = Rating.objects.filter(ratee=user, rating_type=Rating.RatingType.PASSENGER)
        if start_date:
            ratings_received = ratings_received.filter(created_at__date__gte=start_date)
        if end_date:
            ratings_received = ratings_received.filter(created_at__date__lte=end_date)
        ratings_received_breakdown = []
        for score in range(1, 6):
            count = ratings_received.filter(score=score).count()
            ratings_received_breakdown.append({
                'score': score,
                'count': count,
                'label': f'{score} star{"s" if score > 1 else ""}',
            })

        data = PassengerReportSummarySerializer({
            'total_rides': total_rides,
            'completed_rides': completed_rides,
            'cancelled_rides': cancelled_rides,
            'total_spent': total_spent,
            'average_fare': average_fare,
            'active_ride': active_ride,
            'pending_payments': pending_payments,
            'rides_by_status': rides_by_status,
            'rides_by_mode': rides_by_mode,
            'ratings_given': ratings_given_breakdown,
            'ratings_received': ratings_received_breakdown,
        })

        return Response(data.data)

    @action(detail=False, methods=['get'])
    def history(self, request):
        """Get passenger ride history with fares and ratings."""
        user = request.user
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')

        rides = Ride.objects.filter(passenger=user).exclude(
            status=Ride.RideStatus.DECLINED
        )
        if start_date:
            rides = rides.filter(request_time__date__gte=start_date)
        if end_date:
            rides = rides.filter(request_time__date__lte=end_date)
        rides = rides.order_by('-request_time')

        data = []
        for ride in rides:
            # Check if passenger rated this ride
            passenger_rating = Rating.objects.filter(
                ride=ride, rater=user, rating_type=Rating.RatingType.DRIVER
            ).first()
            driver_rating = Rating.objects.filter(
                ride=ride, ratee=user, rating_type=Rating.RatingType.PASSENGER
            ).first()

            data.append({
                'id': str(ride.id),
                'pickup': ride.pickup_location.formatted_address,
                'dropoff': ride.dropoff_location.formatted_address,
                'status': ride.status,
                'status_display': ride.get_status_display(),
                'mode': ride.mode.mode_name,
                'fare': str(ride.final_fare or ride.fare_estimate),
                'request_time': ride.request_time,
                'ended_at': ride.ended_at,
                'driver_name': ride.driver.full_name if ride.driver else None,
                'vehicle_plate': ride.vehicle.plate_number if ride.vehicle else None,
                'is_shared': ride.is_shared,
                'passenger_rated': passenger_rating is not None,
                'passenger_rating_score': passenger_rating.score if passenger_rating else None,
                'driver_rated': driver_rating is not None,
                'driver_rating_score': driver_rating.score if driver_rating else None,
            })

        return Response({'history': data})

    @action(detail=False, methods=['get'])
    def spending(self, request):
        """Get passenger spending breakdown by payment method and period."""
        user = request.user
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')

        # Spending by payment method
        payments = Payment.objects.filter(
            user=user,
            payment_type='ride_fare',
            status='completed',
        )
        if start_date:
            payments = payments.filter(created_at__date__gte=start_date)
        if end_date:
            payments = payments.filter(created_at__date__lte=end_date)

        by_method = []
        for method_code, method_label in Payment.PaymentMethod.choices:
            total = payments.filter(payment_method=method_code).aggregate(
                total=Sum('amount')
            )['total'] or 0
            count = payments.filter(payment_method=method_code).count()
            by_method.append({
                'method': method_code,
                'method_label': method_label,
                'total': str(total),
                'count': count,
            })

        # Daily spending (filtered by date range)
        daily = PassengerSpending.objects.filter(passenger=user)
        if start_date:
            daily = daily.filter(date__gte=start_date)
        if end_date:
            daily = daily.filter(date__lte=end_date)
        daily = daily.order_by('date')

        daily_data = PassengerSpendingSerializer(daily, many=True).data

        return Response({
            'by_payment_method': by_method,
            'daily_spending': daily_data,
        })


# ==================== Weather Alert ViewSet ====================

class WeatherAlertViewSet(viewsets.ModelViewSet):
    """
    ViewSet for WeatherAlert management (PAGASA weather alerts).

    Provides CRUD operations for weather alerts. Only admin/staff users
    can create, update, or delete weather alerts. All authenticated users
    can view active weather alerts.
    """
    queryset = WeatherAlert.objects.filter(is_deleted=False)
    serializer_class = WeatherAlertSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = WeatherAlert.objects.filter(is_deleted=False)

        # Filter by active status
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')

        # Filter by alert type
        alert_type = self.request.query_params.get('alert_type')
        if alert_type:
            queryset = queryset.filter(alert_type=alert_type)

        # Filter by severity
        severity = self.request.query_params.get('severity')
        if severity:
            queryset = queryset.filter(severity=severity)

        # Filter currently active alerts
        currently_active = self.request.query_params.get('currently_active')
        if currently_active is not None and currently_active.lower() == 'true':
            now = timezone.now()
            queryset = queryset.filter(
                is_active=True,
                issued_at__lte=now,
            ).filter(
                models.Q(expires_at__isnull=True) | models.Q(expires_at__gte=now)
            )

        return queryset.order_by('-issued_at')

    def get_permissions(self):
        """Admin-only for write operations, authenticated for read."""
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated(), IsAdminUser()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        serializer.save()

    @action(detail=False, methods=['get'])
    def active(self, request):
        """Get all currently active weather alerts."""
        now = timezone.now()
        active = WeatherAlert.objects.filter(
            is_active=True,
            issued_at__lte=now,
        ).filter(
            models.Q(expires_at__isnull=True) | models.Q(expires_at__gte=now),
            is_deleted=False,
        )
        serializer = self.get_serializer(active, many=True)
        return Response(serializer.data)


# ==================== AutoSurgeTrigger ViewSet ====================

class AutoSurgeTriggerViewSet(viewsets.ModelViewSet):
    """
    ViewSet for AutoSurgeTrigger management.

    Provides CRUD operations for auto-surge trigger rules that automatically
    create SurgePeriod records when matching PAGASA weather alerts are active.
    Only admin/staff users can manage triggers.
    """
    queryset = AutoSurgeTrigger.objects.filter(is_deleted=False)
    serializer_class = AutoSurgeTriggerSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        """Admin-only for write operations, authenticated for read."""
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated(), IsAdminUser()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=['post'])
    def test_trigger(self, request, pk=None):
        """Manually test this trigger against current active weather alerts."""
        trigger = self.get_object()
        active_alerts = WeatherAlert.objects.filter(
            is_active=True,
            is_deleted=False,
        )
        matching = []
        for alert in active_alerts:
            if trigger.matches_alert(alert):
                matching.append(alert)
        serializer = WeatherAlertSerializer(matching, many=True)
        return Response({
            'trigger': trigger.name,
            'matching_alerts_count': len(matching),
            'matching_alerts': serializer.data,
        })


# ==================== SurgeNotification ViewSet ====================

class SurgeNotificationViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for SurgeNotification management (read-only).

    Notifications are created automatically when surge periods are activated.
    Users can view notifications relevant to them.
    """
    queryset = SurgeNotification.objects.all()
    serializer_class = SurgeNotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = SurgeNotification.objects.all()
        user = self.request.user

        # Filter by recipient type - drivers see driver/all notifications,
        # passengers see passenger/all notifications
        user_role = getattr(user, 'user_role', None)
        if user_role == 'driver':
            queryset = queryset.filter(
                models.Q(recipient_type='driver') | models.Q(recipient_type='all')
            )
        elif user_role == 'passenger':
            queryset = queryset.filter(
                models.Q(recipient_type='passenger') | models.Q(recipient_type='all')
            )

        # Filter by surge period if provided
        surge_period = self.request.query_params.get('surge_period')
        if surge_period:
            queryset = queryset.filter(surge_period_id=surge_period)

        return queryset.order_by('-sent_at')

    @action(detail=False, methods=['get'])
    def pending_accreditations(self, request):
        """Get drivers with pending accreditation."""
        from drivers.models import DriverAccreditation  # lazy import
        pending = DriverAccreditation.objects.filter(
            accreditation_status=DriverAccreditation.AccreditationStatus.PENDING
        ).select_related('driver', 'lgu_unit')
        data = [
            {
                'id': str(a.id),
                'driver_name': a.driver.full_name,
                'lgu_code': a.lgu_unit.code if a.lgu_unit else None,
                'badge_number': a.badge_number,
                'submitted_at': a.created_at,
            }
            for a in pending
        ]
        return Response(data)