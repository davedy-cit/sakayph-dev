# Feature #1: Core Infrastructure & Authentication - Step-by-Step Implementation

## Overview
**Feature**: User authentication system with JWT tokens and OTP verification
**Scope**: Backend (Django) + Frontend (React) + Tests
**Architecture**: SOLID-compliant, ACID-compliant database operations

---

## Backend Implementation Steps

### Step 1.1: Project Setup & Configuration

```bash
# 1. Create project directory structure
mkdir -p backend/{sakayph,core,accounts,rides,drivers,payments,safety,analytics}

# 2. Create virtual environment
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Create .env from template
cp .env.example .env
# Edit .env with your configuration
```

**Files Created**:
- `backend/requirements.txt` - Python dependencies
- `backend/.env.example` - Environment template
- `backend/sakayph/settings.py` - Django settings
- `backend/sakayph/urls.py` - Root URL configuration
- `backend/manage.py` - Django management script

### Step 1.2: Core Models (SOLID Base Classes)

**File**: `backend/core/models.py`

```python
# Key classes implemented:
class TimeStampedModel(models.Model):      # created_at, updated_at
class UUIDModel(models.Model):             # UUID primary key
class TimeStampedUUIDModel(TimeStampedModel, UUIDModel):  # Combined
class SoftDeleteModel(models.Model):       # is_deleted, deleted_at, restore()
class StatusModel(models.Model):           # status field with transitions
class AuditModel(models.Model):            # created_by, updated_by
```

**SOLID Principles Applied**:
- **SRP**: Each base class has single responsibility
- **OCP**: Extensible without modification
- **LSP**: Subtypes can replace base types
- **ISP**: Small, focused interfaces
- **DIP**: High-level modules depend on abstractions

### Step 1.3: Custom User Model with Subtypes

**File**: `backend/accounts/models.py`

```python
# User (supertype) → Passenger, Driver (subtypes)
# Disjoint & Total specialization per EER diagram

class User(TimeStampedUUIDModel, SoftDeleteModel, AbstractBaseUser, PermissionsMixin):
    # Fields: phone (USERNAME_FIELD), full_name, email, password_hash
    # user_role: passenger/driver/admin (discriminator)
    # account_status: active/inactive/suspended/pending_verification/banned
    # OTP fields: otp_code, otp_created_at, otp_attempts
    
class Passenger(TimeStampedUUIDModel, SoftDeleteModel):
    id = OneToOneField(User, primary_key=True)  # PK = FK
    # home_address, gcash_number, rating_avg, preferences
    
class Driver(TimeStampedUUIDModel, SoftDeleteModel):
    id = OneToOneField(User, primary_key=True)  # PK = FK
    # license_number, accreditation_status, is_online, rating, total_trips
    # current_location, documents, payout details
```

**Database Compliance (ACID)**:
- **Atomicity**: User + subtype created in single transaction
- **Consistency**: FK constraints enforce referential integrity
- **Isolation**: Row-level locking for concurrent updates
- **Durability**: MySQL InnoDB with `innodb_flush_log_at_trx_commit=1`

### Step 1.4: Authentication Views & Serializers

**File**: `backend/accounts/serializers.py`
```python
# Serializers:
UserRegistrationSerializer    # phone, name, email, password, role
UserLoginSerializer          # phone + password
OTPRequestSerializer         # phone + purpose
OTPVerifySerializer          # phone + code + purpose
UserSerializer               # profile with subtype
CustomTokenObtainPairSerializer  # JWT with user claims
```

**File**: `backend/accounts/views.py`
```python
# AuthViewSet endpoints:
POST /api/v1/auth/register/     # Create user + send OTP
POST /api/v1/auth/login/        # Verify password + send OTP
POST /api/v1/auth/otp/request/  # Resend OTP
POST /api/v1/auth/otp/verify/   # Verify OTP + return JWT
POST /api/v1/auth/logout/       # Blacklist refresh token

# Profile endpoints:
GET  /api/v1/auth/profile/me/           # Current user profile
PATCH /api/v1/auth/profile/user/        # Update profile
POST /api/v1/auth/profile/change_password/
POST /api/v1/auth/profile/update_fcm_token/
```

### Step 1.5: OTP Implementation

**Security Features**:
```python
# In User model:
def set_otp(self, code: str):
    self.otp_code = code
    self.otp_created_at = timezone.now()
    self.otp_attempts = 0

def verify_otp(self, code: str, max_attempts=3, ttl_minutes=5) -> bool:
    # 1. Check OTP exists
    # 2. Check attempts < max_attempts
    # 3. Check not expired (TTL)
    # 4. Increment attempts
    # 5. Verify code matches
    # 6. Clear OTP on success
```

**Configuration** (in settings.py):
```python
OTP_LENGTH = 6
OTP_TTL_MINUTES = 5
OTP_MAX_ATTEMPTS = 3
```

### Step 1.6: JWT Token Configuration

**File**: `backend/sakayph/settings.py`
```python
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'USER_ID_FIELD': 'user_id',  # UUID field name
    'USER_ID_CLAIM': 'user_id',
    # Custom claims in token:
    # user_id, user_role, full_name, phone
}
```

### Step 1.7: Permissions (Role-Based Access Control)

**File**: `backend/core/permissions.py`
```python
# Permission classes:
IsPassenger           # user_role == 'passenger' + active
IsDriver              # user_role == 'driver' + active
IsAccreditedDriver    # driver + accreditation_status == 'verified'
IsOnlineDriver        # driver + is_online == True
IsRideParticipant     # passenger OR driver of the ride
IsRidePassenger       # only the booking passenger
IsRideDriver          # only the assigned driver
IsOwnerOrAdmin        # object owner or staff
CanManageRide         # state-based permissions
```

### Step 1.8: Database Migrations

```bash
# Generate migrations
python manage.py makemigrations accounts
python manage.py makemigrations core

# Apply migrations
python manage.py migrate

# Create superuser
python manage.py createsuperuser
```

### Step 1.9: API Documentation (DRF Spectacular)

**Access**: 
- Swagger UI: `http://localhost:8000/api/docs/`
- ReDoc: `http://localhost:8000/api/redoc/`
- Schema: `http://localhost:8000/api/schema/`

**Configured Tags**:
- Authentication
- Passenger
- Driver
- Rides
- Payments
- Safety
- Analytics

---

## Frontend Implementation Steps

### Step 1.10: React Project Setup

```bash
# Create React + TypeScript + Vite project
cd frontend
npm create vite@latest . -- --template react-ts
npm install

# Install dependencies
npm install react-router-dom @tanstack/react-query axios
npm install @googlemaps/js-api-loader
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

**Files Created**:
- `frontend/package.json`
- `frontend/vite.config.ts`
- `frontend/tailwind.config.js`
- `frontend/tsconfig.json`
- `frontend/src/main.tsx`
- `frontend/src/App.tsx`

### Step 1.11: Authentication Context & Hooks

**File**: `frontend/src/contexts/AuthContext.tsx`
```typescript
interface AuthContextType {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  login: (phone: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  verifyOTP: (phone: string, code: string, purpose: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
  isPassenger: boolean;
  isDriver: boolean;
}
```

**File**: `frontend/src/hooks/useAuth.ts`
```typescript
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
```

### Step 1.12: API Client with Interceptors

**File**: `frontend/src/services/api.ts`
```typescript
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor: Add auth header
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: Handle 401 with refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !error.config._retry) {
      error.config._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        error.config.headers.Authorization = `Bearer ${newToken}`;
        return api(error.config);
      }
    }
    return Promise.reject(error);
  }
);
```

### Step 1.13: Login & Registration Pages

**File**: `frontend/src/pages/LoginPage.tsx`
```tsx
// Features:
- Phone number input with Philippines format (+63)
- Password field with visibility toggle
- "Forgot password" link
- Loading states
- Error display (API errors)
- Redirect to OTP verification on success
```

**File**: `frontend/src/pages/RegisterPage.tsx`
```tsx
// Features:
- Role selection (Passenger/Driver)
- Full name, phone, email, password, confirm password
- Password strength indicator
- Terms & conditions checkbox
- OTP verification step after submission
```

**File**: `frontend/src/pages/OTPVerificationPage.tsx`
```tsx
// Features:
- 6-digit input with auto-focus
- Resend OTP with countdown timer (5 min)
- Purpose display (Registration/Login/Reset)
- Auto-submit on complete
- Error handling for invalid/expired/max attempts
```

### Step 1.14: Protected Routes

**File**: `frontend/src/components/ProtectedRoute.tsx`
```tsx
interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: ('passenger' | 'driver' | 'admin')[];
}

export const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  
  if (allowedRoles && user && !allowedRoles.includes(user.user_role)) {
    return <Navigate to="/unauthorized" replace />;
  }
  
  return <>{children}</>;
};
```

---

## Testing Implementation Steps

### Step 1.15: Backend Unit Tests

**File**: `backend/accounts/tests.py`

```python
# Test classes:
class UserModelTest(TestCase):
    def test_create_user()
    def test_create_superuser()
    def test_user_str()
    def test_is_passenger_property()
    def test_is_driver_property()
    def test_otp_generation_and_verification()

class PassengerModelTest(TestCase):
    def test_passenger_created_automatically()
    def test_passenger_fields()

class DriverModelTest(TestCase):
    def test_driver_created_automatically()
    def test_driver_fields()
    def test_driver_go_online_requires_accreditation()
    def test_driver_go_online_after_accreditation()

class AuthAPITest(TestCase):
    def test_register_passenger()
    def test_register_driver()
    def test_register_duplicate_phone()
    def test_register_password_mismatch()
    def test_login_success()
    def test_login_wrong_password()
    def test_verify_otp_success()
    def test_verify_otp_invalid()
    def test_verify_otp_max_attempts()

class ProfileAPITest(TestCase):
    def test_get_user_profile()
    def test_update_user_profile()
    def test_change_password()
    def test_passenger_profile()

class DriverAPITest(TestCase):
    def test_register_driver_profile()
    def test_driver_go_online_requires_accreditation()
    def test_driver_go_online_after_accreditation()
    def test_driver_update_location()

# Pytest integration test
@pytest.mark.django_db
class TestUserAuthenticationFlow:
    def test_complete_registration_to_login_flow(api_client)
```

### Step 1.16: Frontend Component Tests

```bash
# Install testing dependencies
npm install -D vitest @testing-library/react @testing-library/user-event jsdom
npm install -D @playwright/test
npx playwright install
```

**File**: `frontend/src/pages/__tests__/LoginPage.test.tsx`
```tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginPage } from '../LoginPage';
import { AuthProvider } from '../../contexts/AuthContext';

test('shows validation error for empty phone', async () => {
  render(<AuthProvider><LoginPage /></AuthProvider>);
  fireEvent.click(screen.getByRole('button', { name: /login/i }));
  await waitFor(() => {
    expect(screen.getByText(/phone number is required/i)).toBeInTheDocument();
  });
});

test('navigates to OTP page on successful login', async () => {
  // Mock API response
  render(<AuthProvider><LoginPage /></AuthProvider>);
  // Fill form, submit, verify navigation
});
```

### Step 1.17: E2E Tests with Playwright

**File**: `frontend/e2e/auth.spec.ts`
```typescript
import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  test('complete registration to login flow', async ({ page }) => {
    // 1. Register
    await page.goto('/register');
    await page.fill('[name="phone"]', '+639123456789');
    await page.fill('[name="fullName"]', 'Test User');
    await page.fill('[name="password"]', 'testpass123');
    await page.fill('[name="passwordConfirm"]', 'testpass123');
    await page.click('button:has-text("Register")');
    
    // 2. Verify OTP (get from test helper)
    const otp = await getTestOTP('+639123456789');
    await page.fill('[name="otp"]', otp);
    await page.click('button:has-text("Verify")');
    
    // 3. Login
    await page.goto('/login');
    await page.fill('[name="phone"]', '+639123456789');
    await page.fill('[name="password"]', 'testpass123');
    await page.click('button:has-text("Login")');
    
    // 4. Verify OTP again
    const loginOtp = await getTestOTP('+639123456789');
    await page.fill('[name="otp"]', loginOtp);
    await page.click('button:has-text("Verify")');
    
    // 5. Should be on dashboard
    await expect(page).toHaveURL('/dashboard');
  });
});
```

---

## Database Verification

### Verify Tables Created

```sql
-- Check users table
DESCRIBE users;

-- Check passengers table
DESCRIBE passengers;

-- Check drivers table
DESCRIBE drivers;

-- Verify FK relationships
SELECT 
    TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'sakayph' 
AND REFERENCED_TABLE_NAME IS NOT NULL;
```

### Verify Indexes

```sql
SHOW INDEX FROM users;
SHOW INDEX FROM passengers;
SHOW INDEX FROM drivers;
```

---

## API Testing with curl

### Register Passenger
```bash
curl -X POST http://localhost:8000/api/v1/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+639123456789",
    "full_name": "Juan Dela Cruz",
    "email": "juan@example.com",
    "password": "securepass123",
    "password_confirm": "securepass123",
    "user_role": "passenger"
  }'
```

### Login
```bash
curl -X POST http://localhost:8000/api/v1/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+639123456789",
    "password": "securepass123"
  }'
```

### Verify OTP
```bash
curl -X POST http://localhost:8000/api/v1/auth/otp/verify/ \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+639123456789",
    "code": "123456",
    "purpose": "login"
  }'
```

### Get Profile (with token)
```bash
curl -X GET http://localhost:8000/api/v1/auth/profile/me/ \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## Deployment Checklist

- [ ] Environment variables configured in production
- [ ] MySQL production tuning (buffer pool, connections)
- [ ] Redis for channels/caching
- [ ] SSL certificates (Let's Encrypt)
- [ ] Static/media file serving (nginx + CDN)
- [ ] Google Maps API restrictions set
- [ ] Monitoring (Sentry, Prometheus/Grafana)
- [ ] Backup strategy (daily DB, weekly full)
- [ ] CI/CD pipeline configured
- [ ] Health check endpoint responding

---

## Backend Test vs Production Comparison (2026-12-09)

Compared `backend/accounts/tests.py` against production code in `backend/accounts/views.py`, `backend/rides/views.py`, `backend/safety/views.py`, and `backend/drivers/views.py`. All response formats, status codes, and URL names match except for **one fix**:

### Fix: `register_driver` status code mismatch

**File**: `backend/accounts/views.py` — `DriverProfileViewSet.register_driver`

**Problem**: `register_driver` always returned `status.HTTP_201_CREATED`, but `test_register_driver_profile` in `backend/accounts/tests.py` expects `status.HTTP_200_OK` when the driver profile already exists (created by post_save signal on User creation).

**Fix**: Check if `Driver.objects.filter(id=user.id).exists()` before saving. Return `HTTP_200_OK` if the profile already exists (update case), `HTTP_201_CREATED` if creating new.

All other backend tests match production:
- **accounts**: register (201), login (200), verify_otp (200), go_online (200/400), update_location (200) ✅
- **rides**: PakyawanGroup CRUD (list/retrieve/create/join/match/start/complete), ride booking, accept/decline/start/end, rate ✅
- **safety**: SOS trigger/list/resolve, trusted contacts list/create ✅
- **drivers**: vehicle CRUD, accreditation, profile, LGU officer actions ✅
- **URL names**: all `reverse()` names match urlpatterns ✅

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| `ModuleNotFoundError: No module named 'django_filters'` | `pip install django-filter` |
| `ModuleNotFoundError: No module named 'phonenumber_field'` | `pip install django-phonenumber-field phonenumbers` |
| `ModuleNotFoundError: No module named 'pyotp'` | `pip install pyotp qrcode[pil]` |
| MySQL connection refused | Check Docker MySQL is running: `docker-compose up -d mysql` |
| OTP not received in production | Configure SMS provider (Twilio, Vonage) |
| CORS errors | Check `CORS_ALLOWED_ORIGINS` in .env |
| JWT token invalid | Verify `DJANGO_SECRET_KEY` matches across services |

### Debug Commands

```bash
# Check Django config
python manage.py check

# Show migrations
python manage.py showmigrations

# SQL for migration
python manage.py sqlmigrate accounts 0001

# Shell for testing
python manage.py shell

# Create test user
python manage.py shell -c "
from accounts.models import User
u = User.objects.create_user('+639123456789', 'Test User', 'pass123')
u.account_status = 'active'
u.save()
print('Created:', u.id)
"
```