"""
Setup reference test data for Sakay.ph — EXCLUDING all user accounts.

Creates ONLY reference/master data needed for features to function:
- Ride modes (tricycle, jeepney, uv_express, habal_habal, etrike, car)
- Surge periods (weather and holiday)
- Locations (Philippine cities/barangays with coordinates)
- LGU units (for driver accreditation jurisdiction)
- PAGASA weather alerts
- Auto-surge triggers (linked to weather alert types)

Does NOT create:
- User accounts (admin, passenger, driver, lgu_officer)
- Passenger/Driver profiles
- Vehicles
- Rides, ride legs, or ratings
- Pakyawan groups or fare shares
- Wallets, payments, receipts

Uses update_or_create() so it is safe to re-run without duplicating records.

Usage:
    cd backend
    python setup_test_data_no_users.py
"""

import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'sakayph.settings')
django.setup()

from django.utils import timezone
from datetime import timedelta
from decimal import Decimal

from rides.models import RideMode, Location
from analytics.models import SurgePeriod, WeatherAlert, AutoSurgeTrigger
from drivers.models import LGUUnit


def create_ride_modes():
    """Create the standard Philippine ride modes."""
    print("Creating ride modes...")

    modes = [
        # (mode_code, mode_name, base_fare, per_km_rate, seat_capacity, is_shared, category, booking_fee, display_order)
        # --- Public Utility Vehicles (PUV) — franchise required, regulated fares ---
        ('tricycle', 'Tricycle', Decimal('8.00'), Decimal('2.50'), 6, False, 'public', Decimal('5.00'), 1),
        ('jeepney', 'Jeepney', Decimal('9.00'), Decimal('2.50'), 20, True, 'public', Decimal('5.00'), 2),
        ('uv_express', 'UV Express', Decimal('50.00'), Decimal('4.00'), 18, False, 'public', Decimal('15.00'), 3),
        ('habal_habal', 'Habal-habal', Decimal('50.00'), Decimal('10.00'), 2, False, 'public', Decimal('8.00'), 4),
        ('etrike', 'E-Trike', Decimal('10.00'), Decimal('3.00'), 6, True, 'public', Decimal('5.00'), 5),
        # --- Private (ride-hailing) — no franchise required ---
        ('car', 'Car', Decimal('100.00'), Decimal('20.00'), 4, False, 'private', Decimal('20.00'), 6),
    ]

    for mode_code, mode_name, base_fare, per_km_rate, seat_capacity, is_shared, category, booking_fee, display_order in modes:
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
        action = "Created" if created else "Updated"
        print(f"  {action} ride mode: {mode_name} ({mode_code})")

    print(f"  Total: {RideMode.objects.count()} ride modes\n")


def create_locations():
    """Create common Philippine pickup/dropoff locations."""
    print("Creating locations...")

    locations = [
        # (street, barangay, city, province, lat, lng, formatted_address)
        ('Quezon City Hall', 'Central', 'Quezon City', 'Metro Manila', 14.6760, 121.0437, 'Quezon City Hall, Quezon City, Metro Manila'),
        ('Manila City Hall', 'Ermita', 'Manila', 'Metro Manila', 14.5901, 120.9839, 'Manila City Hall, Ermita, Manila, Metro Manila'),
        ('Makati City Hall', 'Poblacion', 'Makati City', 'Metro Manila', 14.5543, 121.0244, 'Makati City Hall, Poblacion, Makati City, Metro Manila'),
        ('Bonifacio Global City', 'Fort Bonifacio', 'Taguig City', 'Metro Manila', 14.5506, 121.0520, 'Bonifacio Global City, Taguig City, Metro Manila'),
        ('Cubao Araneta Center', 'Socorro', 'Quezon City', 'Metro Manila', 14.6183, 121.0541, 'Araneta Center, Cubao, Quezon City, Metro Manila'),
        ('Alabang Town Center', 'Alabang', 'Muntinlupa City', 'Metro Manila', 14.4451, 121.0238, 'Alabang Town Center, Alabang, Muntinlupa City, Metro Manila'),
        ('SM Mall of Asia', 'Pasay', 'Pasay City', 'Metro Manila', 14.5359, 120.9839, 'SM Mall of Asia, Pasay City, Metro Manila'),
        ('NAIA Terminal 3', 'Pasay', 'Pasay City', 'Metro Manila', 14.5086, 121.0106, 'NAIA Terminal 3, Pasay City, Metro Manila'),
        ('Eastwood City', 'Libis', 'Quezon City', 'Metro Manila', 14.5958, 121.0667, 'Eastwood City, Libis, Quezon City, Metro Manila'),
        ('Ortigas Center', 'San Antonio', 'Pasig City', 'Metro Manila', 14.5854, 121.0691, 'Ortigas Center, Pasig City, Metro Manila'),
    ]

    for street, barangay, city, province, lat, lng, formatted_address in locations:
        location, created = Location.objects.update_or_create(
            street=street,
            city=city,
            defaults={
                'barangay': barangay,
                'province': province,
                'latitude': lat,
                'longitude': lng,
                'formatted_address': formatted_address,
            }
        )
        action = "Created" if created else "Updated"
        print(f"  {action} location: {formatted_address}")

    print(f"  Total: {Location.objects.count()} locations\n")


def create_lgu_units():
    """Create LGU (Local Government Unit) records for driver accreditation jurisdiction."""
    print("Creating LGU units...")

    lgu_units = [
        # (code, name, lgu_type, province, region, contact_email, contact_phone, address)
        ('MM-MNL-001', 'City of Manila', 'city', 'Metro Manila', 'NCR', 'lgu@manila.gov.ph', '+632 8524 1511', 'Manila City Hall, Ermita, Manila, Metro Manila'),
        ('MM-QC-002', 'Quezon City Government', 'city', 'Metro Manila', 'NCR', 'lgu@quezoncity.gov.ph', '+632 8988 4242', 'Quezon City Hall, Quezon City, Metro Manila'),
        ('MM-MAK-003', 'City of Makati', 'city', 'Metro Manila', 'NCR', 'lgu@makati.gov.ph', '+632 8898 2530', 'Makati City Hall, Makati City, Metro Manila'),
        ('MM-TAG-004', 'Taguig City Government', 'city', 'Metro Manila', 'NCR', 'lgu@taguig.gov.ph', '+632 8838 1731', 'Taguig City Hall, Taguig City, Metro Manila'),
        ('MM-MNL-BRGY-005', 'Barangay Ermita', 'barangay', 'Metro Manila', 'NCR', '', '', 'Barangay Ermita, Manila, Metro Manila'),
        ('MM-QC-BRGY-006', 'Barangay Central', 'barangay', 'Metro Manila', 'NCR', '', '', 'Barangay Central, Quezon City, Metro Manila'),
        ('MM-MAK-BRGY-007', 'Barangay Poblacion', 'barangay', 'Metro Manila', 'NCR', '', '', 'Barangay Poblacion, Makati City, Metro Manila'),
        ('MM-PAS-008', 'City of Pasay', 'city', 'Metro Manila', 'NCR', 'lgu@pasay.gov.ph', '+632 8831 2101', 'Pasay City Hall, Pasay City, Metro Manila'),
    ]

    for code, name, lgu_type, province, region, contact_email, contact_phone, address in lgu_units:
        lgu, created = LGUUnit.objects.update_or_create(
            code=code,
            defaults={
                'name': name,
                'lgu_type': lgu_type,
                'province': province,
                'region': region,
                'contact_email': contact_email,
                'contact_phone': contact_phone,
                'address': address,
                'is_active': True,
            }
        )
        action = "Created" if created else "Updated"
        print(f"  {action} LGU unit: {lgu.code} - {lgu.name}")

    print(f"  Total: {LGUUnit.objects.count()} LGU units\n")


def create_surge_periods():
    """Create surge pricing periods (Bagyo Mode / demand surge)."""
    print("Creating surge periods...")

    now = timezone.now()

    surge_periods = [
        # (name, surge_type, multiplier, start_offset, end_offset, is_active)
        ('Typhoon Surge - Metro Manila', 'weather', Decimal('2.0'), -1, 23, True),
        ('Holiday Demand Surge', 'holiday', Decimal('1.5'), -1, 168, True),
    ]

    for name, surge_type, multiplier, start_hours, end_hours, is_active in surge_periods:
        surge, created = SurgePeriod.objects.update_or_create(
            name=name,
            defaults={
                'surge_type': surge_type,
                'multiplier': multiplier,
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
                'start_time': now + timedelta(hours=start_hours),
                'end_time': now + timedelta(hours=end_hours),
                'is_active': is_active,
                # created_by intentionally left NULL — no user accounts in this seed
            }
        )
        action = "Created" if created else "Updated"
        print(f"  {action} surge period: {surge.name} ({multiplier}x)")

    print(f"  Total: {SurgePeriod.objects.count()} surge periods\n")


def create_weather_alerts():
    """Create PAGASA weather alert test data."""
    print("Creating PAGASA weather alerts...")

    now = timezone.now()

    alerts = [
        # (alert_id, alert_type, severity, title, description, area_geojson, issued_offset, expires_offset, is_active)
        (
            'PAGASA-2024-TY-001',
            WeatherAlert.AlertType.TYPHOON,
            WeatherAlert.Severity.CRITICAL,
            'Typhoon Carina - Severe Weather Warning',
            'Typhoon Carina expected to bring heavy rains and strong winds to Metro Manila and surrounding areas.',
            {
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
            -2, 48, True
        ),
        (
            'PAGASA-2024-HR-002',
            WeatherAlert.AlertType.HEAVY_RAIN,
            WeatherAlert.Severity.WARNING,
            'Heavy Rainfall Advisory - Metro Manila',
            'Heavy rainfall expected within the next 6 hours. Possible flooding in low-lying areas.',
            {},
            -1, 6, True
        ),
    ]

    for alert_id, alert_type, severity, title, description, area_geojson, issued_offset, expires_offset, is_active in alerts:
        alert, created = WeatherAlert.objects.update_or_create(
            alert_id=alert_id,
            defaults={
                'alert_type': alert_type,
                'severity': severity,
                'title': title,
                'description': description,
                'area_geojson': area_geojson,
                'issued_at': now + timedelta(hours=issued_offset),
                'expires_at': now + timedelta(hours=expires_offset),
                'is_active': is_active,
                'source': 'PAGASA',
                'raw_data': {},
            }
        )
        action = "Created" if created else "Updated"
        print(f"  {action} weather alert: {alert.alert_type} - {alert.severity} - {alert.title}")

    print(f"  Total: {WeatherAlert.objects.count()} weather alerts\n")


def create_auto_surge_triggers():
    """Create auto-surge trigger rules that match PAGASA weather alerts."""
    print("Creating auto-surge triggers...")

    now = timezone.now()

    triggers = [
        # (name, alert_type, min_severity, surge_multiplier, duration_hours, is_active)
        ('Typhoon Auto-Surge', WeatherAlert.AlertType.TYPHOON, WeatherAlert.Severity.WARNING, Decimal('2.5'), 24, True),
        ('Heavy Rain Auto-Surge', WeatherAlert.AlertType.HEAVY_RAIN, WeatherAlert.Severity.WARNING, Decimal('1.5'), 6, True),
    ]

    for name, alert_type, min_severity, surge_multiplier, duration_hours, is_active in triggers:
        trigger, created = AutoSurgeTrigger.objects.update_or_create(
            name=name,
            defaults={
                'alert_type': alert_type,
                'min_severity': min_severity,
                'surge_multiplier': surge_multiplier,
                'duration_hours': duration_hours,
                'area_geojson': {},
                'is_active': is_active,
                # created_by intentionally left NULL — no user accounts in this seed
            }
        )
        action = "Created" if created else "Updated"
        print(f"  {action} auto-surge trigger: {trigger.name} ({surge_multiplier}x for {alert_type} >= {min_severity})")

    print(f"  Total: {AutoSurgeTrigger.objects.count()} auto-surge triggers\n")


def create_test_data():
    """Run all reference data creation functions."""
    print("=" * 60)
    print("Sakay.ph Reference Data Setup (NO USER ACCOUNTS)")
    print("=" * 60)
    print()

    create_ride_modes()
    create_locations()
    create_lgu_units()
    create_surge_periods()
    create_weather_alerts()
    create_auto_surge_triggers()

    print("=" * 60)
    print("Reference data setup complete!")
    print()
    print("What was created (no users):")
    print(f"  - Ride modes:    {RideMode.objects.count()}")
    print(f"  - Locations:     {Location.objects.count()}")
    print(f"  - LGU units:     {LGUUnit.objects.count()}")
    print(f"  - Surge periods: {SurgePeriod.objects.count()}")
    print(f"  - Weather alerts: {WeatherAlert.objects.count()}")
    print(f"  - Auto-surge triggers: {AutoSurgeTrigger.objects.count()}")
    print()
    print("What was NOT created (by design):")
    print("  - User accounts (admin, passenger, driver, lgu_officer)")
    print("  - Passenger/Driver profiles")
    print("  - Vehicles")
    print("  - Rides, ride legs, ratings")
    print("  - Pakyawan groups, fare shares")
    print("  - Wallets, payments, receipts")
    print()
    print("To create users, register through the frontend at /register.")
    print("To create rides, use the booking flow after login.")
    print("=" * 60)


if __name__ == '__main__':
    create_test_data()
