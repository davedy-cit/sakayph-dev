import os
import sys
import django

# Setup Django
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'sakayph.settings')
django.setup()

from django.contrib.auth import get_user_model
from drivers.models import DriverAccreditation, DriverDocument, LGUUnit
from rest_framework.request import Request
from django.test import RequestFactory

User = get_user_model()

# Get the LGU officer
user = User.objects.get(phone='+639181234567')
lgu_unit = user.lgu_officer_profile.lgu_unit

# Test the exact viewset code
print('--- Testing exact viewset code ---')

# Admin/staff branch (not taken)
# LGU officer branch
queryset = DriverDocument.objects.filter(
    status=DriverDocument.DocumentStatus.PENDING,
    driver__accreditation__lgu_unit=lgu_unit
).select_related('driver', 'reviewed_by', 'driver__accreditation', 'driver__accreditation__lgu_unit')

print('Queryset count:', queryset.count())
print('SQL:', str(queryset.query))

# Now test with the application filter
application_id = '680eea3c-f6ab-4b50-9bd9-eefcd67684b6'
queryset2 = queryset.filter(driver__accreditation_id=application_id)
print('\nWith application filter:', queryset2.count())
print('SQL:', str(queryset2.query))

# Test without select_related
print('\n--- Without select_related ---')
queryset3 = DriverDocument.objects.filter(
    status=DriverDocument.DocumentStatus.PENDING,
    driver__accreditation__lgu_unit=lgu_unit
)
print('Count:', queryset3.count())

# Test with select_related but only driver
queryset4 = DriverDocument.objects.filter(
    status=DriverDocument.DocumentStatus.PENDING,
    driver__accreditation__lgu_unit=lgu_unit
).select_related('driver')
print('With select_related(driver):', queryset4.count())

# Test with select_related driver and accreditation
queryset5 = DriverDocument.objects.filter(
    status=DriverDocument.DocumentStatus.PENDING,
    driver__accreditation__lgu_unit=lgu_unit
).select_related('driver', 'driver__accreditation')
print('With select_related(driver, driver__accreditation):', queryset5.count())

# Test with select_related driver, accreditation, lgu_unit
queryset6 = DriverDocument.objects.filter(
    status=DriverDocument.DocumentStatus.PENDING,
    driver__accreditation__lgu_unit=lgu_unit
).select_related('driver', 'driver__accreditation', 'driver__accreditation__lgu_unit')
print('With select_related(driver, driver__accreditation, driver__accreditation__lgu_unit):', queryset6.count())

# Test with select_related driver, reviewed_by, accreditation, lgu_unit
queryset7 = DriverDocument.objects.filter(
    status=DriverDocument.DocumentStatus.PENDING,
    driver__accreditation__lgu_unit=lgu_unit
).select_related('driver', 'reviewed_by', 'driver__accreditation', 'driver__accreditation__lgu_unit')
print('With all select_related:', queryset7.count())