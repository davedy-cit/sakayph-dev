import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'sakayph.settings')
django.setup()

from accounts.models import User
from drivers.models import LGUUnit, LGUOfficerProfile

# Get the user
user = User.objects.get(phone='+639181234567')
print(f'Before: {user.full_name}, role: {user.user_role}')

# Update role to lgu_officer
user.user_role = 'lgu_officer'
user.save()
print(f'After role update: {user.user_role}')

# Get first LGU unit
lgu_unit = LGUUnit.objects.filter(is_active=True).first()
print(f'LGU Unit: {lgu_unit.code} - {lgu_unit.name}')

# Create or update LGUOfficerProfile
profile, created = LGUOfficerProfile.objects.update_or_create(
    user=user,
    defaults={
        'lgu_unit': lgu_unit,
        'position': 'LGU Officer',
        'is_active': True
    }
)
print(f'LGUOfficerProfile: {"Created" if created else "Updated"} - {profile.lgu_unit.code}')