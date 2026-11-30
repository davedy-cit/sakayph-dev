# Error Log & Fixes - Sakay.ph Project

This document tracks all errors encountered during development and their resolutions for future reference.

---

## Backend Errors

### 1. Missing Python Dependencies

**Error**: `ModuleNotFoundError: No module named 'django_filters'`
**Error**: `ModuleNotFoundError: No module named 'phonenumber_field'`
**Error**: `ModuleNotFoundError: No module named 'pyotp'`
**Error**: `ModuleNotFoundError: No module named 'qrcode'`

**Fix**:
```bash
pip install django-filter django-phonenumber-field phonenumbers pyotp qrcode[pil]
```

**Files**: `backend/requirements.txt` (updated)

---

### 2. Missing URL Modules

**Error**: `ModuleNotFoundError: No module named 'rides.urls'`
**Error**: `ModuleNotFoundError: No module named 'drivers.urls'`
**Error**: `ModuleNotFoundError: No module named 'payments.urls'`
**Error**: `ModuleNotFoundError: No module named 'safety.urls'`
**Error**: `ModuleNotFoundError: No module named 'analytics.urls'`

**Fix**: Created placeholder `urls.py` files in each app:
```python
# rides/urls.py
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
# router.register(r'rides', views.RideViewSet, basename='ride')
# router.register(r'legs', views.RideLegViewSet, basename='rideleg')
# router.register(r'locations', views.LocationViewSet, basename='location')

urlpatterns = [
    path('', include(router.urls)),
]
```

**Files**: Created `backend/rides/urls.py`, `backend/drivers/urls.py`, `backend/payments/urls.py`, `backend/safety/urls.py`, `backend/analytics/urls.py`

---

### 3. Missing Import in rides/views.py

**Error**: `ImportError: cannot import name 'IsAccreditedDriver' from 'core.permissions'`

**Fix**: Added the import in `backend/rides/views.py`:
```python
from core.permissions import (
    IsAuthenticated, IsPassenger, IsDriver, IsAccreditedDriver,
    IsOnlineDriver, IsRideParticipant, IsRidePassenger, IsRideDriver,
    IsOwnerOrAdmin, CanManageRide
)
```

**Files**: `backend/rides/views.py`

---

### 4. MySQL Port Conflict (Host MySQL 8.4 running on 3306)

**Error**: Docker MySQL container fails to start - port 3306 already in use

**Fix**: Changed Docker port mapping in `docker-compose.yml`:
```yaml
services:
  mysql:
    ports:
      - "3307:3306"  # Host:Container - use 3307 on host
```

**Files**: `docker-compose.yml`

---

### 5. MySQL init.sql Errors

**Error**: `ERROR 1238 (HY000): Variable 'innodb_log_file_size' is a read only variable`
**Error**: `ERROR 1193 (HY000): Unknown system variable 'query_cache_type'`

**Fix**: Commented out problematic lines in `init.sql`:
```sql
-- SET GLOBAL innodb_log_file_size = 268435456;  -- Read-only in MySQL 8.0+
-- SET GLOBAL query_cache_type = OFF;  -- Removed in MySQL 8.0
```

**Files**: `docker/mysql/init.sql`

---

### 6. Django MySQL Version Check Failed

**Error**: `django.db.utils.NotSupportedError: MySQL 8.4 or later is required (found 8.0.46)`

**Fix**: Updated Docker image to MySQL 8.4 in `docker-compose.yml`:
```yaml
services:
  mysql:
    image: mysql:8.4  # Was mysql:8.0
```

**Files**: `docker-compose.yml`

---

### 7. User.gender Field max_length Too Small

**Error**: `ValueError: 'prefer_not_to_say' exceeds max_length of 10`

**Fix**: Increased max_length from 10 to 20 in `backend/accounts/models.py`:
```python
gender = models.CharField(
    _('gender'), max_length=20, blank=True, null=True, choices=[
        ('male', 'Male'),
        ('female', 'Female'),
        ('other', 'Other'),
        ('prefer_not_to_say', 'Prefer not to say'),  # 17 chars
    ]
)
```

**Files**: `backend/accounts/models.py`

---

### 8. Foreign Key References to Non-Existent Models

**Error**: `django.core.exceptions.ImproperlyConfigured: Could not find model 'payments.Payment'`
**Error**: `django.core.exceptions.ImproperlyConfigured: Could not find model 'drivers.Vehicle'`
**Error**: `django.core.exceptions.ImproperlyConfigured: Could not find model 'analytics.SurgePeriod'`

**Fix**: Created placeholder models in respective apps:

**backend/payments/models.py**:
```python
class Payment(TimeStampedUUIDModel, SoftDeleteModel):
    # ... fields including payment_type with max_length=20
```

**backend/drivers/models.py**:
```python
class Vehicle(TimeStampedUUIDModel, SoftDeleteModel):
    # ... fields
```

**backend/analytics/models.py**:
```python
class SurgePeriod(TimeStampedUUIDModel, SoftDeleteModel):
    # ... fields
```

**Files**: `backend/payments/models.py`, `backend/drivers/models.py`, `backend/analytics/models.py`

---

### 9. Payment.payment_type max_length Too Small

**Error**: `DataError: value too long for type character varying(14)` for 'cancellation_fee'

**Fix**: Increased max_length from 12 to 20 in `backend/payments/models.py`:
```python
payment_type = models.CharField(
    _('payment type'),
    max_length=20,  # Was 12, 'cancellation_fee' is 14 chars
    choices=PaymentType.choices,
    db_index=True
)
```

**Files**: `backend/payments/models.py`

---

### 10. Duplicate Key Error During Registration

**Error**: `IntegrityError: duplicate key value violates unique constraint "passengers_pkey"`

**Root Cause**: `Passenger` and `Driver` models inherited from `TimeStampedUUIDModel` which has `id = UUIDField(primary_key=True)`, but also had `id = OneToOneField(User, primary_key=True)`. This created a conflict.

**Fix**: Changed inheritance from `TimeStampedUUIDModel` to `TimeStampedModel` only:
```python
# Before (causing conflict):
class Passenger(TimeStampedUUIDModel, SoftDeleteModel):
    id = models.OneToOneField(User, primary_key=True, ...)

# After (fixed):
class Passenger(TimeStampedModel, SoftDeleteModel):
    id = models.OneToOneField(User, primary_key=True, ...)
```

**Files**: `backend/accounts/models.py` (both Passenger and Driver classes)

---

### 11. Signal vs Serializer Duplicate Profile Creation

**Error**: Passenger/Driver profiles created twice - once in serializer's `create()` method, once in `post_save` signal

**Fix**: Removed explicit profile creation from `UserRegistrationSerializer.create()`:
```python
def create(self, validated_data):
    validated_data.pop('password_confirm')
    user_role = validated_data.pop('user_role', User.UserRole.PASSENGER)

    user = User.objects.create_user(
        phone=validated_data['phone'],
        password=validated_data['password'],
        full_name=validated_data['full_name'],
        email=validated_data.get('email'),
        user_role=user_role,
        date_of_birth=validated_data.get('date_of_birth'),
        gender=validated_data.get('gender'),
    )

    # Passenger/Driver profile is created automatically via post_save signal
    # (see accounts/signals.py create_user_profile)

    return user
```

**Files**: `backend/accounts/serializers.py`, `backend/accounts/signals.py`

---

### 12. JWT USER_ID_FIELD Mismatch

**Error**: JWT token validation failing - `USER_ID_FIELD` set to `'user_id'` but model uses `'id'`

**Fix**: Updated `SIMPLE_JWT` settings in `backend/sakayph/settings.py`:
```python
SIMPLE_JWT = {
    'USER_ID_FIELD': 'id',  # Was 'user_id'
    'USER_ID_CLAIM': 'user_id',
}
```

**Files**: `backend/sakayph/settings.py`

---

### 13. Test URL Mismatches (404/405 Errors)

**Error**: Tests failing with 404/405 - URLs in tests don't match actual endpoints

**Fix**: Updated test URLs to match actual API endpoints:
```python
# Before (wrong):
response = self.client.get('/api/v1/auth/profile/me/')

# After (correct):
response = self.client.get('/api/v1/auth/profile/user/me/')

# Driver register endpoint:
# Before: /api/v1/auth/driver/register/ (expected 201)
# After:  /api/v1/auth/driver/register/ (expects 200 because signal creates profile)
```

**Files**: `backend/accounts/tests.py`

---

### 14. Test NameError: 'user' not defined

**Error**: `NameError: name 'user' is not defined` in `ProfileAPITest.setUp`

**Fix**: Fixed typo in test setup:
```python
# Before (wrong):
self.user = user.user  # 'user' not defined

# After (correct):
self.user = User.objects.create_user(...)
```

**Files**: `backend/accounts/tests.py`

---

### 15. Driver Test Expected 201 But Got 200

**Error**: `AssertionError: 200 != 201` in `DriverAPITest.test_register_driver_profile`

**Fix**: Updated test expectation - signal creates driver profile on user creation, so registration updates existing profile (returns 200):
```python
# Before:
self.assertEqual(response.status_code, status.HTTP_201_CREATED)

# After:
self.assertEqual(response.status_code, status.HTTP_200_OK)
```

**Files**: `backend/accounts/tests.py`

---

### 16. Missing whitenoise Package

**Error**: `ModuleNotFoundError: No module named 'whitenoise'`

**Fix**:
```bash
pip install whitenoise
```

**Files**: `backend/requirements.txt`

---

### 17. Missing Static Directory Warning

**Error**: `The STATICFILES_DIRS setting contains a path that doesn't exist: .../static`

**Fix**: Created static directory:
```bash
mkdir -p backend/static
```

**Files**: Created `backend/static/` directory

---

## Frontend Errors

*(None yet - frontend not started)*

---

## Docker/Infrastructure Errors

*(Covered above in MySQL errors)*

---

## Summary Statistics

| Category | Count |
|----------|-------|
| Missing Dependencies | 5 |
| Missing URL Modules | 5 |
| Import Errors | 1 |
| Port/Config Conflicts | 2 |
| Database Schema Issues | 4 |
| Model/Field Issues | 3 |
| Signal/Logic Conflicts | 2 |
| JWT/Auth Config | 1 |
| Test Fixes | 4 |
| **Total** | **27** |

---

## Lessons Learned

1. **Always check model inheritance** - Multiple inheritance with primary keys can cause conflicts
2. **Signals vs explicit creation** - Pick one approach for related object creation
3. **Test with actual endpoints** - Don't assume URL patterns; verify with `python manage.py show_urls` or DRF browsable API
4. **MySQL 8.0 vs 8.4** - Django 5.x requires MySQL 8.4+; use correct Docker image
5. **Port conflicts** - Check host ports before Docker compose
6. **Field lengths** - Plan for longest enum values (e.g., 'prefer_not_to_say' = 17 chars)
7. **FK references** - Create placeholder models early for cross-app references
8. **Debug mode OTP** - Return OTP in response only in DEBUG mode for testing

---

## Prevention Checklist for Future Features

- [ ] Run `python manage.py check` after model changes
- [ ] Run `python manage.py makemigrations --dry-run` before applying
- [ ] Test all new endpoints with curl before writing tests
- [ ] Verify JWT settings match User model field names
- [ ] Check max_length on all CharFields with choices
- [ ] Ensure signals don't duplicate serializer logic
- [ ] Add placeholder models for cross-app FK references
- [ ] Use `docker-compose config` to validate compose file
- [ ] Test with fresh database (`docker-compose down -v && docker-compose up`)

---

*Last updated: 2026-11-30*
*Feature #1: Authentication - Complete*