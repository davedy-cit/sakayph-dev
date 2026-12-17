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
from drivers.models import Vehicle, LGUUnit, LGUOfficerProfile, DriverAccreditation, Franchise, VehicleInspection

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
        ('tricycle', 'Tricycle', Decimal('40.00'), Decimal('15.00'), 4, False, Decimal('10.00'), 1, 'private'),
        ('jeepney', 'Jeepney', Decimal('9.00'), Decimal('2.50'), 20, True, Decimal('5.00'), 2, 'public'),
        ('uv_express', 'UV Express', Decimal('50.00'), Decimal('4.00'), 18, False, Decimal('15.00'), 3, 'public'),
        ('habal_habal', 'Habal-habal', Decimal('30.00'), Decimal('12.00'), 2, False, Decimal('8.00'), 4, 'private'),
        ('etrike', 'E-Trike', Decimal('35.00'), Decimal('10.00'), 6, False, Decimal('10.00'), 5, 'private'),
        ('car', 'Car', Decimal('100.00'), Decimal('20.00'), 4, False, Decimal('20.00'), 6, 'private'),
    ]

    for mode_code, mode_name, base_fare, per_km_rate, seat_capacity, is_shared, booking_fee, display_order, category in modes:
        mode, created = RideMode.objects.update_or_create(
            mode_code=mode_code,
            defaults={
                'mode_name': mode_name,
                'base_fare': base_fare,
                'per_km_rate': per_km_rate,
                'seat_capacity': seat_capacity,
                'is_shared': is_shared,
                'category': category,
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


def create_lgu_test_data():
    """Create test data for LGU accreditation and franchise workflows."""
    print("\nSetting up LGU test data...")

    admin_user = User.objects.filter(user_role='admin').first()
    driver = User.objects.filter(phone='+639172222222').first()

    # Create LGU units
    qc_unit, created = LGUUnit.objects.get_or_create(
        code='MM-QC-001',
        defaults={
            'name': 'Quezon City',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Metro Manila',
            'region': 'National Capital Region',
            'contact_email': 'lgu@quezoncity.gov.ph',
            'contact_phone': '+63289884000',
            'address': 'Quezon City Hall, Elliptical Road, Diliman, Quezon City',
            'is_active': True,
        }
    )
    if created:
        print(f"Created LGU unit: {qc_unit.name}")

    mnl_unit, created = LGUUnit.objects.get_or_create(
        code='MM-MNL-001',
        defaults={
            'name': 'City of Manila',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Metro Manila',
            'region': 'National Capital Region',
            'contact_email': 'lgu@manila.gov.ph',
            'contact_phone': '+63285273366',
            'address': 'Manila City Hall, Ermita, Manila',
            'is_active': True,
        }
    )
    if created:
        print(f"Created LGU unit: {mnl_unit.name}")

    # Additional LGU units for driver registration Step 5 LGU Selection dropdown
    lgu_data = [
        {
            'code': 'MM-MKT-001',
            'name': 'City of Makati',
            'province': 'Metro Manila',
            'region': 'National Capital Region',
            'contact_email': 'lgu@makati.gov.ph',
            'contact_phone': '+6328890000',
            'address': 'Makati City Hall, J.P. Rizal Ave, Makati',
        },
        {
            'code': 'MM-PSG-001',
            'name': 'City of Pasig',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Metro Manila',
            'region': 'National Capital Region',
            'contact_email': 'lgu@pasig.gov.ph',
            'contact_phone': '+6326431111',
            'address': 'Pasig City Hall, Caruncho Ave, Pasig',
        },
        {
            'code': 'MM-TAG-001',
            'name': 'City of Taguig',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Metro Manila',
            'region': 'National Capital Region',
            'contact_email': 'lgu@taguig.gov.ph',
            'contact_phone': '+6328381111',
            'address': 'Taguig City Hall, Cayetano Blvd, Taguig',
        },
        {
            'code': 'CB-CEB-001',
            'name': 'Cebu City',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Cebu',
            'region': 'Region VII',
            'contact_email': 'lgu@cebucity.gov.ph',
            'contact_phone': '+63322555555',
            'address': 'Cebu City Hall, Osmena Blvd, Cebu City',
        },
        {
            'code': 'DS-DVO-001',
            'name': 'Davao City',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Davao del Sur',
            'region': 'Region XI',
            'contact_email': 'lgu@davaocity.gov.ph',
            'contact_phone': '+63822223333',
            'address': 'Davao City Hall, San Pedro St, Davao City',
        },
        {
            'code': 'NO-BCD-001',
            'name': 'Bacolod City',
            'lgu_type': LGUUnit.LGUType.CITY,
            'province': 'Negros Occidental',
            'region': 'Region VI',
            'contact_email': 'lgu@bacolod.gov.ph',
            'contact_phone': '+63344334444',
            'address': 'Bacolod City Hall, Araneta St, Bacolod',
        },
    ]

    for lgu_info in lgu_data:
        lgu_unit, created = LGUUnit.objects.get_or_create(
            code=lgu_info['code'],
            defaults={
                'name': lgu_info['name'],
                'lgu_type': lgu_info.get('lgu_type', LGUUnit.LGUType.CITY),
                'province': lgu_info['province'],
                'region': lgu_info['region'],
                'contact_email': lgu_info['contact_email'],
                'contact_phone': lgu_info['contact_phone'],
                'address': lgu_info['address'],
                'is_active': True,
            }
        )
        if created:
            print(f"Created LGU unit: {lgu_unit.name}")

    # Create LGU officer user (+639210000008 - used in E2E tests)
    lgu_officer, created = User.objects.get_or_create(
        phone='+639210000008',
        defaults={
            'full_name': 'LGU Officer Quezon City',
            'email': 'officer@quezoncity.gov.ph',
            'user_role': 'lgu_officer',
            'account_status': 'active',
            'is_staff': False,
            'is_superuser': False,
        }
    )
    if created:
        lgu_officer.set_password('LGUOfficerPass123!')
        lgu_officer.save()
        print(f"Created LGU officer: {lgu_officer.phone}")
    else:
        print(f"LGU officer already exists: {lgu_officer.phone}")

    # Link LGU officer to Quezon City unit
    officer_profile, created = LGUOfficerProfile.objects.get_or_create(
        user=lgu_officer,
        defaults={
            'lgu_unit': qc_unit,
            'position': 'Transport Regulation Officer',
            'is_active': True,
        }
    )
    if created:
        print(f"Created LGU officer profile: {officer_profile.user.full_name} -> {officer_profile.lgu_unit.code}")

    # Create a vehicle for the driver (needed for Franchise)
    if driver:
        vehicle, created = Vehicle.objects.get_or_create(
            plate_number='ABC-1234',
            defaults={
                'driver': driver,
                'vehicle_type': Vehicle.VehicleType.TRICYCLE,
                'brand': 'Yamaha',
                'model': 'Mio Sporty',
                'color': 'Black',
                'year': 2023,
                'seat_capacity': 3,
                'status': Vehicle.VehicleStatus.ACTIVE,
                'is_primary': True,
                'or_number': 'OR-2023-001234',
                'cr_number': 'CR-2023-001234',
                'or_expiry': timezone.now().date() + timedelta(days=365),
                'cr_expiry': timezone.now().date() + timedelta(days=365),
                'insurance_expiry': timezone.now().date() + timedelta(days=365),
            }
        )
        if created:
            print(f"Created vehicle: {vehicle.plate_number} for driver {driver.full_name}")

        # Create driver accreditation
        accreditation, created = DriverAccreditation.objects.get_or_create(
            driver=driver,
            defaults={
                'lgu_unit': qc_unit,
                'badge_number': 'MM-QC-2026-00001',
                'accreditation_status': DriverAccreditation.AccreditationStatus.VERIFIED,
                'issued_at': timezone.now() - timedelta(days=30),
                'expires_at': timezone.now() + timedelta(days=335),
                'verified_by': lgu_officer,
                'verified_at': timezone.now() - timedelta(days=30),
                'lgu_officer_notes': 'Accredited after document review.',
            }
        )
        if created:
            print(f"Created driver accreditation: {accreditation.badge_number} for {driver.full_name}")

        # Create vehicle inspection
        inspection, created = VehicleInspection.objects.get_or_create(
            vehicle=vehicle,
            inspection_date=timezone.now().date() - timedelta(days=30),
            defaults={
                'next_inspection_due': timezone.now().date() + timedelta(days=335),
                'inspection_center': 'Quezon City MVIS Center',
                'inspector_name': 'Maria Santos',
                'result': VehicleInspection.InspectionResult.PASSED,
                'notes': 'Vehicle passed annual inspection.',
            }
        )
        if created:
            print(f"Created vehicle inspection: {inspection.vehicle.plate_number} - {inspection.result}")

        # Create franchise
        franchise, created = Franchise.objects.get_or_create(
            franchise_number='FR-2026-QC-001234',
            defaults={
                'vehicle': vehicle,
                'lgu_unit': qc_unit,
                'issued_at': timezone.now().date() - timedelta(days=60),
                'expires_at': timezone.now().date() + timedelta(days=290),
                'status': Franchise.FranchiseStatus.ACTIVE,
                'route_covered': 'Quezon City - Cubao to Fairview route',
                'notes': 'Active franchise for tricycle operation.',
            }
        )
        if created:
            print(f"Created franchise: {franchise.franchise_number} for vehicle {vehicle.plate_number}")

    print("LGU test data setup complete!")


if __name__ == '__main__':
    create_test_data()
    create_pagasa_test_data()
    create_lgu_test_data()
