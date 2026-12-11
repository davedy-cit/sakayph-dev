"""
Setup test data for Features 8 and 9 E2E testing.
Creates:
- Staff/admin user
- Passenger user
- Driver user
- Surge periods
- A completed ride between passenger and driver
"""

import os
import django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'sakayph.settings')
django.setup()

from django.contrib.auth import get_user_model
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
from rides.models import Ride, RideMode, Location, RideLeg
from analytics.models import SurgePeriod, Rating, WeatherAlert, AutoSurgeTrigger, SurgeNotification

User = get_user_model()

def create_test_data():
    print("Setting up test data for Features 8 and 9...")

    # Create staff/admin user
    admin_user, created = User.objects.get_or_create(
        phone='+639000000000',
        defaults={
            'full_name': 'Admin User',
            'email': 'admin@sakay.ph',
            'user_role': 'admin',
            'account_status': 'active',
            'is_staff': True,
            'is_superuser': True,
        }
    )
    if created:
        admin_user.set_password('AdminPass123!')
        admin_user.save()
        print(f"Created admin user: {admin_user.phone}")
    else:
        print(f"Admin user already exists: {admin_user.phone}")

    # Create passenger user
    passenger, created = User.objects.get_or_create(
        phone='+639171111111',
        defaults={
            'full_name': 'Test Passenger',
            'email': 'passenger@test.com',
            'user_role': 'passenger',
            'account_status': 'active',
        }
    )
    if created:
        passenger.set_password('TestPass123!')
        passenger.save()
        print(f"Created passenger: {passenger.phone}")
    else:
        print(f"Passenger already exists: {passenger.phone}")

    # Create driver user
    driver, created = User.objects.get_or_create(
        phone='+639172222222',
        defaults={
            'full_name': 'Test Driver',
            'email': 'driver@test.com',
            'user_role': 'driver',
            'account_status': 'active',
        }
    )
    if created:
        driver.set_password('TestPass123!')
        driver.save()
        print(f"Created driver: {driver.phone}")
    else:
        print(f"Driver already exists: {driver.phone}")

    # Create ride modes if they don't exist
    modes = [
        ('tricycle', 'Tricycle', Decimal('40.00'), Decimal('15.00'), 4, False, Decimal('10.00'), 1),
        ('jeepney', 'Jeepney', Decimal('9.00'), Decimal('2.50'), 20, False, Decimal('5.00'), 2),
        ('uv_express', 'UV Express', Decimal('50.00'), Decimal('4.00'), 18, False, Decimal('15.00'), 3),
        ('habal_habal', 'Habal-habal', Decimal('30.00'), Decimal('12.00'), 2, False, Decimal('8.00'), 4),
        ('etrike', 'E-Trike', Decimal('35.00'), Decimal('10.00'), 6, False, Decimal('10.00'), 5),
        ('car', 'Car', Decimal('100.00'), Decimal('20.00'), 4, False, Decimal('20.00'), 6),
    ]

    for mode_code, mode_name, base_fare, per_km_rate, seat_capacity, is_shared, booking_fee, display_order in modes:
        mode, created = RideMode.objects.update_or_create(
            mode_code=mode_code,
            defaults={
                'mode_name': mode_name,
                'base_fare': base_fare,
                'per_km_rate': per_km_rate,
                'seat_capacity': seat_capacity,
                'is_shared': is_shared,
                'booking_fee': booking_fee,
                'is_active': True,
                'display_order': display_order,
            }
        )
        if created:
            print(f"Created ride mode: {mode_name}")

    # Create surge periods
    now = timezone.now()

    surge1, created = SurgePeriod.objects.get_or_create(
        name='Typhoon Surge - Metro Manila',
        defaults={
            'surge_type': 'weather',
            'multiplier': Decimal('2.0'),
            'area_geojson': {
                'type': 'FeatureCollection',
                'features': [{
                    'type': 'Feature',
                    'geometry': {
                        'type': 'Polygon',
                        'coordinates': [[[120.9, 14.5], [121.1, 14.5], [121.1, 14.7], [120.9, 14.7], [120.9, 14.5]]]
                    },
                    'properties': {}
                }]
            },
            'start_time': now - timedelta(hours=1),
            'end_time': now + timedelta(hours=23),
            'is_active': True,
            'created_by': admin_user,
        }
    )
    if created:
        print(f"Created surge period: {surge1.name}")

    surge2, created = SurgePeriod.objects.get_or_create(
        name='Holiday Demand Surge',
        defaults={
            'surge_type': 'holiday',
            'multiplier': Decimal('1.5'),
            'area_geojson': {},
            'start_time': now - timedelta(days=1),
            'end_time': now + timedelta(days=6),
            'is_active': True,
            'created_by': admin_user,
        }
    )
    if created:
        print(f"Created surge period: {surge2.name}")

    # Create locations for a completed ride
    pickup_location, _ = Location.objects.get_or_create(
        street='Quezon City Hall',
        barangay='Central',
        city='Quezon City',
        province='Metro Manila',
        latitude=14.6760,
        longitude=121.0437,
        formatted_address='Quezon City Hall, Quezon City, Metro Manila',
    )

    dropoff_location, _ = Location.objects.get_or_create(
        street='Manila City Hall',
        barangay='Ermita',
        city='Manila',
        province='Metro Manila',
        latitude=14.5901,
        longitude=120.9839,
        formatted_address='Manila City Hall, Manila, Metro Manila',
    )

    # Get tricycle mode
    tricycle_mode = RideMode.objects.get(mode_code='tricycle')

    # Create a completed ride between passenger and driver
    ride, created = Ride.objects.get_or_create(
        passenger=passenger,
        driver=driver,
        mode=tricycle_mode,
        pickup_location=pickup_location,
        dropoff_location=dropoff_location,
        defaults={
            'status': Ride.RideStatus.COMPLETED,
            'fare_estimate': Decimal('150.00'),
            'final_fare': Decimal('150.00'),
            'is_trip_chain': False,
            'is_shared': False,
            'leg_count': 1,
            'request_time': now - timedelta(days=2),
            'matched_at': now - timedelta(days=2, hours=23),
            'started_at': now - timedelta(days=2, hours=22),
            'ended_at': now - timedelta(days=2, hours=21),
            'passenger_notes': 'E2E test ride',
            'driver_notes': 'E2E test ride',
        }
    )
    if created:
        print(f"Created completed ride: {ride.id}")

    # Create ride leg for the completed ride
    leg, created = RideLeg.objects.get_or_create(
        ride=ride,
        leg_no=1,
        defaults={
            'mode': tricycle_mode,
            'origin_location': pickup_location,
            'destination_location': dropoff_location,
            'fare': Decimal('150.00'),
            'distance_km': Decimal('10.00'),
            'eta_minutes': 30,
            'surge': surge1,
            'status': RideLeg.LegStatus.COMPLETED,
            'started_at': now - timedelta(days=2, hours=22),
            'completed_at': now - timedelta(days=2, hours=21),
        }
    )
    if created:
        print(f"Created ride leg for ride: {ride.id}")

    # Create a rating (passenger -> driver)
    rating, created = Rating.objects.get_or_create(
        ride=ride,
        rater=passenger,
        rating_type=Rating.RatingType.DRIVER,
        defaults={
            'ratee': driver,
            'score': 5,
            'comment': 'Great ride, safe driver!',
            'tags': ['safe_driving', 'clean_vehicle'],
        }
    )
    if created:
        print(f"Created rating: passenger -> driver (5 stars)")

    print("\nTest data setup complete!")
    print(f"Admin: +639000000000 / AdminPass123!")
    print(f"Passenger: +639171111111 / TestPass123!")
    print(f"Driver: +639172222222 / TestPass123!")


def create_pagasa_test_data():
    """Create test data for PAGASA weather alert integration."""
    print("\nSetting up PAGASA weather alert test data...")

    now = timezone.now()
    admin_user = User.objects.filter(user_role='admin').first()

    # Create weather alerts
    alert1, created = WeatherAlert.objects.get_or_create(
        alert_id='PAGASA-2024-TY-001',
        defaults={
            'alert_type': WeatherAlert.AlertType.TYPHOON,
            'severity': WeatherAlert.Severity.CRITICAL,
            'title': 'Typhoon Carina - Severe Weather Warning',
            'description': 'Typhoon Carina expected to bring heavy rains and strong winds to Metro Manila and surrounding areas.',
            'area_geojson': {
                'type': 'FeatureCollection',
                'features': [{
                    'type': 'Feature',
                    'geometry': {
                        'type': 'Polygon',
                        'coordinates': [[[120.9, 14.5], [121.1, 14.5], [121.1, 14.7], [120.9, 14.7], [120.9, 14.5]]]
                    },
                    'properties': {}
                }]
            },
            'issued_at': now - timedelta(hours=2),
            'expires_at': now + timedelta(hours=48),
            'is_active': True,
            'source': 'PAGASA',
            'raw_data': {},
        }
    )
    if created:
        print(f"Created weather alert: {alert1.title}")

    alert2, created = WeatherAlert.objects.get_or_create(
        alert_id='PAGASA-2024-HR-002',
        defaults={
            'alert_type': WeatherAlert.AlertType.HEAVY_RAIN,
            'severity': WeatherAlert.Severity.WARNING,
            'title': 'Heavy Rainfall Advisory - Metro Manila',
            'description': 'Heavy rainfall expected within the next 6 hours. Possible flooding in low-lying areas.',
            'area_geojson': {},
            'issued_at': now - timedelta(hours=1),
            'expires_at': now + timedelta(hours=6),
            'is_active': True,
            'source': 'PAGASA',
            'raw_data': {},
        }
    )
    if created:
        print(f"Created weather alert: {alert2.title}")

    # Create auto-surge triggers
    trigger1, created = AutoSurgeTrigger.objects.get_or_create(
        name='Typhoon Auto-Surge',
        defaults={
            'alert_type': WeatherAlert.AlertType.TYPHOON,
            'min_severity': WeatherAlert.Severity.WARNING,
            'surge_multiplier': Decimal('2.5'),
            'duration_hours': 24,
            'area_geojson': {},
            'is_active': True,
            'created_by': admin_user,
        }
    )
    if created:
        print(f"Created auto-surge trigger: {trigger1.name}")

    trigger2, created = AutoSurgeTrigger.objects.get_or_create(
        name='Heavy Rain Auto-Surge',
        defaults={
            'alert_type': WeatherAlert.AlertType.HEAVY_RAIN,
            'min_severity': WeatherAlert.Severity.WARNING,
            'surge_multiplier': Decimal('1.5'),
            'duration_hours': 6,
            'area_geojson': {},
            'is_active': True,
            'created_by': admin_user,
        }
    )
    if created:
        print(f"Created auto-surge trigger: {trigger2.name}")

    # Create surge notification
    surge = SurgePeriod.objects.filter(surge_type='weather').first()
    if surge:
        notification, created = SurgeNotification.objects.get_or_create(
            surge_period=surge,
            notification_type=SurgeNotification.NotificationType.WEATHER_SURGE,
            defaults={
                'recipient_type': SurgeNotification.RecipientType.ALL,
                'title': f'Bagyo Mode Activated: {surge.name}',
                'message': f'A weather alert has triggered automatic surge pricing. Multiplier: {surge.multiplier}x.',
                'read_count': 0,
            }
        )
        if created:
            print(f"Created surge notification: {notification.title}")

    print("PAGASA test data setup complete!")


if __name__ == '__main__':
    create_test_data()
    create_pagasa_test_data()
