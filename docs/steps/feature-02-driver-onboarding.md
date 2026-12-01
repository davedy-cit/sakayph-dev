# Feature #2: Driver Onboarding & Accreditation (Sertipikadong Manong) - Step-by-Step Implementation

## Overview
**Feature**: Driver registration, vehicle registration, LGU accreditation workflow with badge display
**Scope**: Backend (Django) + Frontend (React) + Tests
**Architecture**: SOLID-compliant, ACID-compliant database operations

## ✅ BACKEND COMPLETION STATUS (2025-11-30)

**Status**: ✅ **COMPLETE** - All backend implementation done and tested

| Component | Status | Tests |
|-----------|--------|-------|
| Models (7 models) | ✅ Complete | 9 model tests |
| Serializers | ✅ Complete | Integrated in API tests |
| Views/ViewSets | ✅ Complete | 10 API tests |
| Services | ✅ Complete | 6 service tests |
| Permissions | ✅ Complete | Integrated |
| URLs | ✅ Complete | Integrated |
| LGU Officer Portal | ✅ Complete | 4 LGU tests |
| Public Verification | ✅ Complete | Integrated |

**Total Tests**: 29 tests - **ALL PASSING** ✅

**Commits**: `4e2e09b` - Feature #2 backend implementation

---

## Next: Frontend Implementation
- [ ] Step 2.8-2.12: React frontend pages (DriverRegistration, Dashboard, AccreditationStatus, LGUOfficerPortal)
- [ ] Step 2.13-2.15: Frontend testing (unit, component, E2E with Playwright)

---

## Backend Implementation Steps

### Step 2.1: Driver & Vehicle Models (Extended)

**File**: `backend/drivers/models.py`

```python
# Models to implement/extend:
class Vehicle(TimeStampedUUIDModel, SoftDeleteModel):
    """Vehicle model for driver onboarding."""
    # Fields: plate_number (unique), vehicle_type, brand, model, color, year
    # seat_capacity, status (active/inactive/maintenance/retired)
    # is_primary, or_number, cr_number, or_expiry, cr_expiry, insurance_expiry
    # Documents: or_image, cr_image, insurance_image

class DriverAccreditation(TimeStampedUUIDModel, SoftDeleteModel):
    """LGU Accreditation for drivers (Sertipikadong Manong)."""
    # Fields: driver (OneToOne), lgu_unit (FK), badge_number (unique)
    # accreditation_status: pending/document_review/verified/expired/suspended/rejected
    # issued_at, expires_at, verified_by, verified_at
    # certificate_image, qr_code_image
    # lgu_officer_notes

class DriverDocument(TimeStampedUUIDModel, SoftDeleteModel):
    """Driver document management."""
    # Fields: driver (FK), document_type: license/accreditation/vehicle_inspection/franchise/training
    # file, status: pending/approved/rejected/expired, expiry_date
    # reviewed_by, reviewed_at, notes

class LGUUnit(TimeStampedUUIDModel):
    """LGU/Barangay unit for accreditation jurisdiction."""
    # Fields: code (unique, e.g., 'MM-MNL-001'), name, type: city/municipality/barangay
    # province, region, contact_email, contact_phone
    # is_active

class VehicleInspection(TimeStampedUUIDModel, SoftDeleteModel):
    """Annual vehicle inspection record."""
    # Fields: vehicle (FK), inspection_date, next_inspection_due
    # inspection_center, inspector_name, result: passed/failed/conditional
    # certificate_image, notes

class Franchise(TimeStampedUUIDModel, SoftDeleteModel):
    """Franchise/permit for public utility vehicle."""
    # Fields: vehicle (FK), franchise_number (unique), lgu_unit (FK)
    # issued_at, expires_at, status: active/expired/suspended/revoked
    # franchise_image, route_covered

class DriverTraining(TimeStampedUUIDModel, SoftDeleteModel):
    """Driver training certificates."""
    # Fields: driver (FK), training_type: defensive_driving/first_aid/customer_service/ev_driving
    # provider, certificate_number, issued_at, expires_at
    # certificate_image, is_verified
```

**SOLID Principles Applied**:
- **SRP**: Each model handles one domain concern
- **OCP**: Extensible via document_type, training_type enums
- **LSP**: All models inherit from base classes
- **ISP**: Separate models for Accreditation, Documents, Inspections
- **DIP**: Services depend on abstractions (IAccreditationService)

**ACID Compliance**:
- Atomic: Driver + Vehicle + Accreditation created in transaction
- Consistency: FK constraints, unique constraints on badge_number, plate_number
- Isolation: Row-level locking for document review
- Durability: MySQL InnoDB

---

### Step 2.2: Driver Serializers

**File**: `backend/drivers/serializers.py`

```python
# Serializers to implement:
VehicleSerializer               # CRUD for vehicles
VehicleRegistrationSerializer  # For initial vehicle registration
DriverAccreditationSerializer  # Accreditation workflow
DriverDocumentSerializer       # Document upload/management
LGUUnitSerializer              # LGU lookup
VehicleInspectionSerializer    # Inspection records
FranchiseSerializer            # Franchise management
DriverTrainingSerializer       # Training certificates
DriverProfileSerializer        # Extended driver profile with accreditation
```

**Key Validations**:
- Plate number format (Philippines: AAA-1234 or AA-1234)
- Badge number uniqueness per LGU
- Expiry dates not in past
- Document file types (PDF, JPG, PNG), max 10MB

---

### Step 2.3: Driver Views & API Endpoints

**File**: `backend/drivers/views.py`

```python
# ViewSets and endpoints:

class VehicleViewSet(viewsets.ModelViewSet):
    """Vehicle CRUD for drivers."""
    # GET    /api/v1/driver/vehicles/              # List driver's vehicles
    # POST   /api/v1/driver/vehicles/              # Register vehicle
    # GET    /api/v1/driver/vehicles/{id}/         # Get vehicle details
    # PUT    /api/v1/driver/vehicles/{id}/         # Update vehicle
    # DELETE /api/v1/driver/vehicles/{id}/         # Delete vehicle
    # POST   /api/v1/driver/vehicles/{id}/set-primary/

class DriverAccreditationViewSet(viewsets.ModelViewSet):
    """Driver accreditation workflow (Sertipikadong Manong)."""
    # GET    /api/v1/driver/accreditation/         # Get my accreditation status
    # POST   /api/v1/driver/accreditation/apply/   # Submit accreditation application
    # GET    /api/v1/driver/accreditation/badge/   # Get badge data (QR code, etc.)

class DriverDocumentViewSet(viewsets.ModelViewSet):
    """Document upload and management."""
    # GET    /api/v1/driver/documents/             # List documents
    # POST   /api/v1/driver/documents/             # Upload document
    # GET    /api/v1/driver/documents/{id}/        # Get document
    # DELETE /api/v1/driver/documents/{id}/        # Delete document

# LGU Officer endpoints (separate permission)
class LGUAccreditationViewSet(viewsets.ModelViewSet):
    """LGU Officer accreditation review."""
    # GET    /api/v1/lgu/accreditations/pending/   # List pending applications
    # GET    /api/v1/lgu/accreditations/{id}/      # Review application
    # POST   /api/v1/lgu/accreditations/{id}/approve/
    # POST   /api/v1/lgu/accreditations/{id}/reject/
    # POST   /api/v1/lgu/accreditations/{id}/request-more-docs/

class LGUUnitViewSet(viewsets.ReadOnlyModelViewSet):
    """LGU unit lookup."""
    # GET    /api/v1/lgu/units/                    # List active LGUs
    # GET    /api/v1/lgu/units/{id}/               # Get LGU details
```

**Permissions**:
- `IsDriver` for driver endpoints
- `IsLGUOfficer` (new) for LGU review endpoints
- `CanVerifyDocuments` (new) for document verification

---

### Step 2.4: Accreditation Service (Business Logic)

**File**: `backend/drivers/services.py`

```python
# Service implementation for IAccreditationService:

class AccreditationService(BaseService):
    """Handle LGU accreditation workflow."""

    def submit_application(self, driver_id: str, lgu_code: str, documents: List[dict]) -> dict:
        """Submit accreditation application with documents."""
        # 1. Validate driver exists and is active
        # 2. Validate LGU unit exists
        # 3. Create Accreditation record with PENDING status
        # 4. Create Document records for each uploaded file
        # 5. Notify LGU officer (async)
        # 6. Return application reference

    def review_application(self, accreditation_id: str, officer_id: str, 
                          action: str, notes: str = '') -> dict:
        """LGU officer reviews application."""
        # action: approve/reject/request_docs
        # 1. Validate officer has permission for this LGU
        # 2. Update accreditation status
        # 3. If approved: generate badge_number, QR code, set expiry
        # 4. Notify driver
        # 5. Log audit trail

    def generate_badge(self, accreditation) -> dict:
        """Generate digital badge with QR code."""
        # Badge includes: badge_number, driver_name, photo, vehicle_info
        # QR code links to verification page
        # Expiry date visible

    def verify_accreditation(self, driver_id: str, lgu_code: str, 
                            badge_number: str) -> dict:
        """Public verification endpoint."""
        # Returns: status, driver_name, vehicle_type, plate_number, expiry

    def renew_accreditation(self, driver_id: str) -> dict:
        """Process renewal (90 days before expiry)."""
        # 1. Check eligibility
        # 2. Create new application with previous data pre-filled
        # 3. Notify LGU

    def get_accreditation_status(self, driver_id: str) -> str:
        """Get current status for driver profile."""
        # Returns: pending/document_review/verified/expired/suspended/rejected
```

---

### Step 2.5: Permissions (Extended)

**File**: `backend/core/permissions.py` (additions)

```python
class IsLGUOfficer(permissions.BasePermission):
    """Allows access only to LGU officers."""
    message = 'Only LGU officers can access this resource.'
    
    def has_permission(self, request, view):
        return (
            request.user 
            and request.user.is_authenticated 
            and request.user.user_role == 'admin'  # or specific LGU role
            and hasattr(request.user, 'lgu_officer_profile')
        )

class CanVerifyDocuments(permissions.BasePermission):
    """Allows document verification."""
    message = 'You do not have permission to verify documents.'
    
    def has_permission(self, request, view):
        return (
            request.user 
            and request.user.is_authenticated 
            and (request.user.is_staff or request.user.is_superuser 
                 or hasattr(request.user, 'lgu_officer_profile'))
        )
```

---

### Step 2.6: Database Migrations

```bash
# Generate migrations
python manage.py makemigrations drivers

# Apply migrations
python manage.py migrate

# Create LGU units (seed data)
python manage.py shell -c "
from drivers.models import LGUUnit
LGUUnit.objects.get_or_create(code='MM-MNL-001', defaults={
    'name': 'Manila City', 'type': 'city', 'province': 'Metro Manila',
    'region': 'NCR', 'contact_email': 'transport@manila.gov.ph'
})
LGUUnit.objects.get_or_create(code='MM-QC-001', defaults={
    'name': 'Quezon City', 'type': 'city', 'province': 'Metro Manila',
    'region': 'NCR', 'contact_email': 'transport@quezoncity.gov.ph'
})
# Add more LGUs...
"
```

---

### Step 2.7: API Documentation (DRF Spectacular)

**Configure tags in settings.py**:
```python
'TAGS': [
    {'name': 'Driver', 'description': 'Driver onboarding, vehicles, accreditation'},
    {'name': 'LGU', 'description': 'LGU accreditation review and management'},
]
```

---

## Frontend Implementation Steps

### Step 2.8: React Project Setup (if not done)

```bash
cd frontend
npm create vite@latest . -- --template react-ts
npm install
npm install react-router-dom @tanstack/react-query axios
npm install @googlemaps/js-api-loader
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

### Step 2.9: Driver Onboarding Pages

**File**: `frontend/src/pages/DriverRegistrationPage.tsx`
```tsx
// Multi-step form:
// Step 1: Personal info (from auth profile)
// Step 2: License upload (front/back)
// Step 3: Vehicle registration
// Step 4: Document upload (OR/CR, Insurance, Franchise)
// Step 5: LGU selection & application submission
// Step 6: Confirmation & wait for review
```

**File**: `frontend/src/pages/DriverDashboardPage.tsx`
```tsx
// Dashboard with:
// - Online/Offline toggle (requires accreditation)
// - Accreditation status badge (Sertipikadong Manong)
// - Vehicle list with status
// - Earnings summary
// - Document expiration alerts
```

**File**: `frontend/src/pages/AccreditationStatusPage.tsx`
```tsx
// Show:
// - Badge with QR code
// - Accreditation details (LGU, badge number, expiry)
// - Verification link for passengers
// - Renewal notification (90 days before expiry)
```

### Step 2.10: LGU Officer Portal (Admin)

**File**: `frontend/src/pages/LGUOfficerDashboardPage.tsx`
```tsx
// For LGU officers:
// - Pending applications list with filters
// - Application review modal (view docs, approve/reject)
// - Bulk actions
// - Statistics (pending, approved, rejected this month)
```

### Step 2.11: Components

**File**: `frontend/src/components/Driver/VehicleCard.tsx`
**File**: `frontend/src/components/Driver/AccreditationBadge.tsx`
**File**: `frontend/src/components/Driver/DocumentUploader.tsx`
**File**: `frontend/src/components/LGU/ApplicationReviewModal.tsx`

### Step 2.12: API Integration

**File**: `frontend/src/services/driverApi.ts`
```typescript
// API calls for:
// - Vehicle CRUD
// - Accreditation application
// - Document upload
// - Badge generation/verification
```

---

## Testing Implementation Steps

### Step 2.13: Backend Unit Tests

**File**: `backend/drivers/tests.py`

```python
# Test classes:
class VehicleModelTest(TestCase):
    def test_create_vehicle()
    def test_vehicle_str()
    def test_primary_vehicle_constraint()
    def test_expiry_validation()

class DriverAccreditationModelTest(TestCase):
    def test_create_accreditation()
    def test_badge_number_generation()
    def test_expiry_calculation()
    def test_status_transitions()

class LGUUnitModelTest(TestCase):
    def test_create_lgu_unit()

class VehicleInspectionModelTest(TestCase):
    def test_inspection_due_date()

class DriverAPITest(TestCase):
    def test_register_vehicle()
    def test_submit_accreditation_application()
    def test_upload_document()
    def test_get_accreditation_status()
    def test_get_badge()

class LGUOfficerAPITest(TestCase):
    def test_list_pending_applications()
    def test_approve_application()
    def test_reject_application()
    def test_request_more_documents()

class AccreditationServiceTest(TestCase):
    def test_submit_application()
    def test_review_application_approve()
    def test_review_application_reject()
    def test_generate_badge()
    def test_verify_accreditation()
    def test_renew_accreditation()
```

### Step 2.14: Frontend Component Tests

```bash
npm install -D vitest @testing-library/react @testing-library/user-event jsdom
```

**File**: `frontend/src/pages/__tests__/DriverRegistrationPage.test.tsx`
**File**: `frontend/src/components/__tests__/AccreditationBadge.test.tsx`

### Step 2.15: E2E Tests with Playwright

**File**: `frontend/e2e/driver-onboarding.spec.ts`
```typescript
test.describe('Driver Onboarding', () => {
  test('complete driver registration to accreditation flow', async ({ page }) => {
    // 1. Login as driver
    // 2. Register vehicle
    // 3. Submit accreditation application with documents
    // 4. LGU officer reviews and approves
    // 5. Driver gets badge
    // 6. Badge verification works publicly
  })
  
  test('accreditation renewal flow', async ({ page }) => {
    // 1. Driver with expiring accreditation
    // 2. Renewal notification
    // 3. Submit renewal
    // 4. Approve
  })
})
```

---

## Database Verification

### Verify Tables Created

```sql
-- Check drivers tables
DESCRIBE vehicles;
DESCRIBE driver_accreditations;
DESCRIBE driver_documents;
DESCRIBE lgu_units;
DESCRIBE vehicle_inspections;
DESCRIBE franchises;
DESCRIBE driver_trainings;

-- Verify FK relationships
SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'sakayph' 
AND TABLE_NAME IN ('vehicles', 'driver_accreditations', 'driver_documents', 
                   'vehicle_inspections', 'franchises', 'driver_trainings')
AND REFERENCED_TABLE_NAME IS NOT NULL;

-- Check unique constraints
SHOW INDEX FROM vehicles WHERE Key_name = 'plate_number';
SHOW INDEX FROM driver_accreditations WHERE Key_name = 'badge_number';
```

### Verify Indexes

```sql
SHOW INDEX FROM vehicles;
SHOW INDEX FROM driver_accreditations;
SHOW INDEX FROM driver_documents;
```

---

## API Testing with curl

### Register Vehicle
```bash
curl -X POST http://localhost:8000/api/v1/driver/vehicles/ \
  -H "Authorization: Bearer DRIVER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "plate_number": "ABC-1234",
    "vehicle_type": "tricycle",
    "brand": "Honda",
    "model": "TMX",
    "color": "Red",
    "year": 2022,
    "seat_capacity": 4,
    "or_number": "OR123456",
    "cr_number": "CR789012",
    "or_expiry": "2025-12-31",
    "cr_expiry": "2025-12-31",
    "insurance_expiry": "2025-06-30"
  }'
```

### Submit Accreditation Application
```bash
curl -X POST http://localhost:8000/api/v1/driver/accreditation/apply/ \
  -H "Authorization: Bearer DRIVER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "lgu_code": "MM-QC-001",
    "documents": [
      {"document_type": "license", "file": "base64..."},
      {"document_type": "vehicle_inspection", "file": "base64..."},
      {"document_type": "franchise", "file": "base64..."}
    ]
  }'
```

### LGU Officer Approve
```bash
curl -X POST http://localhost:8000/api/v1/lgu/accreditations/ACC_ID/approve/ \
  -H "Authorization: Bearer LGU_OFFICER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"notes": "All documents verified"}'
```

### Get Driver Badge
```bash
curl -X GET http://localhost:8000/api/v1/driver/accreditation/badge/ \
  -H "Authorization: Bearer DRIVER_TOKEN"
```

### Public Badge Verification
```bash
curl -X GET http://localhost:8000/api/v1/public/verify-badge/?badge_number=MM-QC-001-2024-00123
```

---

## Deployment Checklist

- [ ] LGU units seeded in production
- [ ] Document storage configured (S3/local)
- [ ] QR code generation library installed (qrcode[pil])
- [ ] Email/SMS notifications for accreditation updates
- [ ] File upload size limits configured
- [ ] Document retention policy implemented
- [ ] LGU officer accounts created
- [ ] Monitoring for accreditation SLA

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| `Plate number format invalid` | Use regex: `^[A-Z]{2,3}-[0-9]{4}$` or `^[A-Z]{3}[0-9]{3}$` |
| `Badge number duplicate` | Ensure unique_together on (lgu_unit, badge_sequence) |
| `Document upload fails` | Check MEDIA_ROOT permissions, FILE_UPLOAD_MAX_MEMORY_SIZE |
| `QR code not generating` | Install `qrcode[pil]` and `pillow` |
| `LGU officer can't see applications` | Check LGU unit assignment on officer profile |

### Debug Commands

```bash
# Check driver accreditation status
python manage.py shell -c "
from drivers.models import DriverAccreditation
for a in DriverAccreditation.objects.all():
    print(f'{a.driver} - {a.badge_number} - {a.accreditation_status} - expires: {a.expires_at}')
"

# List pending applications
python manage.py shell -c "
from drivers.models import DriverAccreditation
pending = DriverAccreditation.objects.filter(accreditation_status='pending')
for a in pending:
    print(f'{a.driver} - {a.lgu_unit} - submitted: {a.created_at}')
"

# Generate badge for testing
python manage.py shell -c "
from drivers.services import AccreditationService
from drivers.models import DriverAccreditation
svc = AccreditationService()
acc = DriverAccreditation.objects.first()
print(svc.generate_badge(acc))
"
```

---

---

## Google Cloud & Google Maps API Setup Guide (for Feature #2 Frontend Integration)

This guide covers setting up Google Cloud and configuring Google Maps APIs required for:
- **Address Autocomplete** in Driver Registration (Vehicle address, LGU location)
- **Route Calculation** in Driver Dashboard (earnings, trip history)
- **Badge Verification** (map display for pickup/drop-off)
- **Real-time Tracking** (Future: Feature #3 - Ride Matching)

### Prerequisites
- Google Account
- Billing account (required for Maps APIs - $200/month free tier)
- Domain for production (localhost works for development)

---

### Step 1: Create Google Cloud Project

**Option A: Via Console (Recommended)**
1. Go to https://console.cloud.google.com/
2. Click "Select a project" → "New Project"
3. Project name: `sakay-ph` (or your choice)
4. Organization: Select yours or "No organization"
5. Click "Create"

**Option B: Via gcloud CLI**
```bash
gcloud projects create sakay-ph --name="Sakay.ph Ride Hailing"
gcloud config set project sakay-ph
```

---

### Step 2: Enable Billing (Required)

1. Go to **Billing** → **Link a billing account**
2. Create or select a billing account
3. **Important**: Google Maps APIs require billing enabled, but you get **$200/month free credit** (≈28,000 map loads/month)

---

### Step 3: Enable Required APIs

Go to **APIs & Services** → **Library** and enable these **8 APIs**:

| API | Purpose | Free Tier (Monthly) |
|-----|---------|---------------------|
| Maps JavaScript API | Interactive maps in frontend | 28,000 loads |
| Places API | Address autocomplete, place details | 28,000 requests |
| Geocoding API | Address ↔ Coordinates conversion | 40,000 requests |
| Directions API | Route calculation between points | 28,000 requests |
| Distance Matrix API | Travel time/distance between points | 28,000 elements |
| Roads API | Snap GPS points to roads (tracking) | 28,000 requests |
| Maps Static API | Static map images (fallback) | 28,000 loads |
| Street View Static API | Street view images | 28,000 panoramas |

**Via CLI:**
```bash
gcloud services enable \
  maps-backend.googleapis.com \
  places-backend.googleapis.com \
  geocoding-backend.googleapis.com \
  directions-backend.googleapis.com \
  distancematrix-backend.googleapis.com \
  roads.googleapis.com \
  static-maps-backend.googleapis.com \
  street-view-image-backend.googleapis.com \
  --project=sakay-ph
```

---

### Step 4: Create API Keys

1. Go to **APIs & Services** → **Credentials** → **Create Credentials** → **API Key**
2. Copy the key (you'll need it for frontend and backend)
3. **Immediately restrict the key** (see Step 5)

---

### Step 5: Restrict API Keys (Critical for Security)

Create **two separate keys** for different use cases:

#### Key 1: Frontend Key (Browser-restricted)

| Setting | Value |
|---------|-------|
| Name | `Sakay Frontend Maps Key` |
| Application restrictions | **HTTP referrers (web sites)** |
| Website restrictions | `http://localhost:3000/*`<br>`http://localhost:5173/*` (Vite default)<br>`https://yourdomain.com/*`<br>`https://www.yourdomain.com/*` |
| API restrictions | ✅ Maps JavaScript API<br>✅ Places API<br>✅ Geocoding API |

#### Key 2: Backend Key (Server-restricted)

| Setting | Value |
|---------|-------|
| Name | `Sakay Backend Maps Key` |
| Application restrictions | **IP addresses** |
| IP addresses | `YOUR_SERVER_IP/32`<br>`127.0.0.1` (for local dev) |
| API restrictions | ✅ Directions API<br>✅ Distance Matrix API<br>✅ Geocoding API<br>✅ Roads API<br>✅ Places API |

---

### Step 6: Configure in Django Backend

**Add to `backend/sakayph/settings.py`:**
```python
# Google Maps API Configuration
GOOGLE_MAPS_API_KEY = os.environ.get('GOOGLE_MAPS_API_KEY', '')
GOOGLE_MAPS_API_KEY_SERVER = os.environ.get('GOOGLE_MAPS_API_KEY_SERVER', '')

# API Endpoints (for reference)
GOOGLE_MAPS_BASE_URL = 'https://maps.googleapis.com/maps/api'
```

**Add to `backend/.env` (create if not exists):**
```env
# Google Maps API Keys
GOOGLE_MAPS_API_KEY=your_frontend_key_here
GOOGLE_MAPS_API_KEY_SERVER=your_backend_key_here
```

**Update `backend/requirements.txt`:**
```txt
googlemaps>=4.10.0
```

**Install:**
```bash
cd backend
pip install googlemaps>=4.10.0
```

---

### Step 7: Create Google Maps Service in Django

**Create `backend/core/google_maps.py`:**

```python
"""
Google Maps API Service for Sakay.ph
Handles: Geocoding, Directions, Distance Matrix, Roads API
"""
import os
import googlemaps
from django.conf import settings
from django.core.cache import cache
import logging

logger = logging.getLogger(__name__)


class GoogleMapsService:
    """Wrapper for Google Maps API with caching and error handling."""
    
    def __init__(self):
        api_key = getattr(settings, 'GOOGLE_MAPS_API_KEY_SERVER', '') or os.environ.get('GOOGLE_MAPS_API_KEY_SERVER')
        if not api_key:
            logger.warning("Google Maps API key not configured")
            self.client = None
        else:
            self.client = googlemaps.Client(key=api_key)
    
    def _cache_key(self, prefix: str, *args) -> str:
        """Generate cache key from arguments."""
        import hashlib
        key_string = f"{prefix}:{':'.join(str(a) for a in args)}"
        return hashlib.md5(key_string.encode()).hexdigest()
    
    # ==================== GEOCODING ====================
    
    def geocode(self, address: str, language: str = 'en') -> dict:
        """Convert address to coordinates."""
        if not self.client:
            return self._fallback_geocode(address)
        
        cache_key = self._cache_key('geocode', address, language)
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            result = self.client.geocode(address, language=language, region='PH')
            if result:
                location = result[0]['geometry']['location']
                data = {
                    'lat': location['lat'],
                    'lng': location['lng'],
                    'formatted_address': result[0]['formatted_address'],
                    'place_id': result[0]['place_id'],
                    'address_components': result[0].get('address_components', [])
                }
                cache.set(cache_key, data, 86400)  # Cache 24 hours
                return data
        except Exception as e:
            logger.error(f"Geocoding error for '{address}': {e}")
        
        return self._fallback_geocode(address)
    
    def reverse_geocode(self, lat: float, lng: float, language: str = 'en') -> dict:
        """Convert coordinates to address."""
        if not self.client:
            return {'formatted_address': f'{lat}, {lng}'}
        
        cache_key = self._cache_key('reverse_geocode', lat, lng, language)
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            result = self.client.reverse_geocode((lat, lng), language=language, region='PH')
            if result:
                data = {
                    'formatted_address': result[0]['formatted_address'],
                    'place_id': result[0]['place_id'],
                    'address_components': result[0].get('address_components', [])
                }
                cache.set(cache_key, data, 86400)
                return data
        except Exception as e:
            logger.error(f"Reverse geocoding error for ({lat}, {lng}): {e}")
        
        return {'formatted_address': f'{lat}, {lng}'}
    
    # ==================== DIRECTIONS ====================
    
    def get_directions(
        self,
        origin: tuple,
        destination: tuple,
        mode: str = 'driving',
        alternatives: bool = True,
        avoid: list = None,
        language: str = 'en'
    ) -> dict:
        """Get route directions between two points."""
        if not self.client:
            return self._fallback_directions(origin, destination)
        
        cache_key = self._cache_key('directions', origin, destination, mode)
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            result = self.client.directions(
                origin=origin,
                destination=destination,
                mode=mode,
                alternatives=alternatives,
                avoid=avoid or [],
                language=language,
                region='PH',
                units='metric'
            )
            
            if result:
                routes = []
                for route in result:
                    leg = route['legs'][0]
                    routes.append({
                        'distance_km': leg['distance']['value'] / 1000,
                        'duration_min': leg['duration']['value'] / 60,
                        'duration_traffic_min': leg.get('duration_in_traffic', leg['duration'])['value'] / 60,
                        'polyline': route['overview_polyline']['points'],
                        'start_address': leg['start_address'],
                        'end_address': leg['end_address'],
                        'steps': [
                            {
                                'instruction': step['html_instructions'],
                                'distance_m': step['distance']['value'],
                                'duration_s': step['duration']['value'],
                                'start_location': step['start_location'],
                                'end_location': step['end_location'],
                                'polyline': step['polyline']['points']
                            }
                            for step in leg['steps']
                        ]
                    })
                
                data = {'routes': routes}
                cache.set(cache_key, data, 3600)  # Cache 1 hour
                return data
        except Exception as e:
            logger.error(f"Directions error: {e}")
        
        return self._fallback_directions(origin, destination)
    
    # ==================== DISTANCE MATRIX ====================
    
    def get_distance_matrix(
        self,
        origins: list,
        destinations: list,
        mode: str = 'driving',
        language: str = 'en'
    ) -> dict:
        """Get travel time/distance between multiple points."""
        if not self.client:
            return self._fallback_distance_matrix(origins, destinations)
        
        cache_key = self._cache_key('dist_matrix', origins, destinations, mode)
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            result = self.client.distance_matrix(
                origins=origins,
                destinations=destinations,
                mode=mode,
                language=language,
                region='PH',
                units='metric',
                departure_time='now'
            )
            
            if result['status'] == 'OK':
                data = {
                    'rows': [
                        [
                            {
                                'distance_km': element['distance']['value'] / 1000 if element['status'] == 'OK' else None,
                                'duration_min': element['duration']['value'] / 60 if element['status'] == 'OK' else None,
                                'duration_traffic_min': element.get('duration_in_traffic', element['duration'])['value'] / 60 if element['status'] == 'OK' else None,
                                'status': element['status']
                            }
                            for element in row['elements']
                        ]
                        for row in result['rows']
                    ],
                    'origin_addresses': result['origin_addresses'],
                    'destination_addresses': result['destination_addresses']
                }
                cache.set(cache_key, data, 1800)  # Cache 30 min
                return data
        except Exception as e:
            logger.error(f"Distance Matrix error: {e}")
        
        return self._fallback_distance_matrix(origins, destinations)
    
    # ==================== PLACES AUTOCOMPLETE ====================
    
    def places_autocomplete(self, input_text: str, session_token: str = None) -> list:
        """Get place predictions for autocomplete."""
        if not self.client:
            return []
        
        try:
            result = self.client.places_autocomplete(
                input_text=input_text,
                session_token=session_token,
                language='en',
                components='country:PH',
                types=['geocode', 'establishment']
            )
            return [
                {
                    'place_id': p['place_id'],
                    'description': p['description'],
                    'structured_formatting': p.get('structured_formatting', {}),
                    'types': p.get('types', [])
                }
                for p in result
            ]
        except Exception as e:
            logger.error(f"Places autocomplete error: {e}")
            return []
    
    def get_place_details(self, place_id: str) -> dict:
        """Get detailed place information."""
        if not self.client:
            return {}
        
        cache_key = self._cache_key('place_details', place_id)
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            result = self.client.place(place_id=place_id, language='en')
            if result.get('status') == 'OK':
                place = result['result']
                data = {
                    'place_id': place_id,
                    'name': place.get('name'),
                    'formatted_address': place.get('formatted_address'),
                    'geometry': place.get('geometry', {}),
                    'types': place.get('types', []),
                    'address_components': place.get('address_components', []),
                    'phone': place.get('formatted_phone_number'),
                    'website': place.get('website'),
                    'rating': place.get('rating'),
                    'opening_hours': place.get('opening_hours', {}),
                }
                cache.set(cache_key, data, 86400)
                return data
        except Exception as e:
            logger.error(f"Place details error: {e}")
        
        return {}
    
    # ==================== ROADS API ====================
    
    def snap_to_roads(self, path: list) -> list:
        """Snap GPS points to roads (for driver tracking)."""
        if not self.client:
            return path
        
        try:
            result = self.client.snap_to_roads(path=path, interpolate=True)
            return [
                {
                    'lat': point['location']['latitude'],
                    'lng': point['location']['longitude'],
                    'original_index': point.get('originalIndex'),
                    'place_id': point.get('placeId')
                }
                for point in result
            ]
        except Exception as e:
            logger.error(f"Snap to roads error: {e}")
            return path
    
    # ==================== FALLBACK METHODS (Haversine) ====================
    
    def _fallback_geocode(self, address: str) -> dict:
        known_locations = {
            'manila': (14.5995, 120.9842),
            'quezon city': (14.6760, 121.0437),
            'makati': (14.5547, 121.0244),
            'pasig': (14.5764, 121.0851),
            'taguig': (14.5176, 121.0509),
            'paranaque': (14.4795, 121.0198),
            'las pinas': (14.4500, 120.9833),
            'muntinlupa': (14.3750, 121.0500),
        }
        
        addr_lower = address.lower()
        for name, (lat, lng) in known_locations.items():
            if name in addr_lower:
                return {'lat': lat, 'lng': lng, 'formatted_address': address, 'place_id': ''}
        
        return {'lat': 14.5995, 'lng': 120.9842, 'formatted_address': address, 'place_id': ''}
    
    def _fallback_directions(self, origin: tuple, destination: tuple) -> dict:
        distance_km = self.haversine_distance(origin, destination)
        duration_min = (distance_km / 30) * 60  # 30 km/h average
        
        return {
            'routes': [{
                'distance_km': distance_km,
                'duration_min': duration_min,
                'duration_traffic_min': duration_min * 1.5,
                'polyline': '',
                'start_address': f'{origin[0]}, {origin[1]}',
                'end_address': f'{destination[0]}, {destination[1]}',
                'steps': []
            }]
        }
    
    def _fallback_distance_matrix(self, origins: list, destinations: list) -> dict:
        rows = []
        for origin in origins:
            row = []
            for dest in destinations:
                dist_km = self.haversine_distance(origin, dest)
                row.append({
                    'distance_km': dist_km,
                    'duration_min': (dist_km / 30) * 60,
                    'duration_traffic_min': (dist_km / 20) * 60,
                    'status': 'OK'
                })
            rows.append(row)
        
        return {
            'rows': rows,
            'origin_addresses': [f'{o[0]}, {o[1]}' for o in origins],
            'destination_addresses': [f'{d[0]}, {d[1]}' for d in destinations]
        }
    
    @staticmethod
    def haversine_distance(origin: tuple, destination: tuple) -> float:
        """Calculate great-circle distance using Haversine formula (km)."""
        from math import radians, sin, cos, sqrt, atan2
        
        lat1, lon1 = radians(origin[0]), radians(origin[1])
        lat2, lon2 = radians(destination[0]), radians(destination[1])
        
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        
        a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
        c = 2 * atan2(sqrt(a), sqrt(1-a))
        
        return 6371.0 * c


# Singleton instance
google_maps = GoogleMapsService()
```

---

### Step 8: Add to Django Apps

**Update `backend/sakayph/settings.py`:**
```python
INSTALLED_APPS = [
    # ...
    'core',  # Ensure core is in INSTALLED_APPS
]

# Caching for Google Maps (use Redis in production)
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.redis.RedisCache',
        'LOCATION': 'redis://127.0.0.1:6379/1',
    }
}

# Google Maps settings
GOOGLE_MAPS_API_KEY = os.environ.get('GOOGLE_MAPS_API_KEY', '')
GOOGLE_MAPS_API_KEY_SERVER = os.environ.get('GOOGLE_MAPS_API_KEY_SERVER', '')
```

---

### Step 9: Create API Views for Frontend (Proxy Endpoints)

**Add to `backend/core/views.py`:**
```python
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from core.google_maps import google_maps


@api_view(['GET'])
@permission_classes([AllowAny])
def places_autocomplete(request):
    """Proxy for Places Autocomplete - hides server key from frontend."""
    input_text = request.GET.get('input', '')
    session_token = request.GET.get('session_token')
    
    if not input_text or len(input_text) < 2:
        return Response({'predictions': []})
    
    predictions = google_maps.places_autocomplete(input_text, session_token)
    return Response({'predictions': predictions})


@api_view(['GET'])
@permission_classes([AllowAny])
def place_details(request):
    """Get place details by place_id."""
    place_id = request.GET.get('place_id')
    if not place_id:
        return Response({'error': 'place_id required'}, status=400)
    
    details = google_maps.get_place_details(place_id)
    return Response(details)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def calculate_route(request):
    """Calculate route - for driver/ride matching."""
    data = request.data
    origin = data.get('origin')  # [lat, lng]
    destination = data.get('destination')
    mode = data.get('mode', 'driving')
    
    if not origin or not destination:
        return Response({'error': 'origin and destination required'}, status=400)
    
    result = google_maps.get_directions(
        origin=tuple(origin),
        destination=tuple(destination),
        mode=mode
    )
    return Response(result)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def distance_matrix(request):
    """Distance matrix for matching algorithm."""
    data = request.data
    origins = data.get('origins', [])
    destinations = data.get('destinations', [])
    mode = data.get('mode', 'driving')
    
    if not origins or not destinations:
        return Response({'error': 'origins and destinations required'}, status=400)
    
    result = google_maps.get_distance_matrix(
        origins=[tuple(o) for o in origins],
        destinations=[tuple(d) for d in destinations],
        mode=mode
    )
    return Response(result)


@api_view(['GET'])
@permission_classes([AllowAny])
def geocode(request):
    """Geocode address."""
    address = request.GET.get('address')
    if not address:
        return Response({'error': 'address required'}, status=400)
    
    result = google_maps.geocode(address)
    return Response(result)
```

**Add to `backend/core/urls.py`:**
```python
from django.urls import path
from . import views

urlpatterns = [
    # Google Maps proxy endpoints
    path('maps/autocomplete/', views.places_autocomplete, name='maps-autocomplete'),
    path('maps/place-details/', views.place_details, name='maps-place-details'),
    path('maps/calculate-route/', views.calculate_route, name='maps-calculate-route'),
    path('maps/distance-matrix/', views.distance_matrix, name='maps-distance-matrix'),
    path('maps/geocode/', views.geocode, name='maps-geocode'),
]
```

---

### Step 10: Test the Setup

**In Django shell:**
```bash
cd backend
python manage.py shell
```

```python
from core.google_maps import google_maps

# Test geocoding
result = google_maps.geocode("SM Megamall, Mandaluyong")
print(f"Geocode: {result}")

# Test directions
origin = (14.5995, 120.9842)  # Manila
dest = (14.5547, 121.0244)    # Makati
result = google_maps.get_directions(origin, dest)
print(f"Directions: {result['routes'][0]['distance_km']:.1f} km, {result['routes'][0]['duration_min']:.0f} min")

# Test distance matrix
origins = [origin]
destinations = [dest]
result = google_maps.get_distance_matrix(origins, destinations)
print(f"Matrix: {result}")

# Test Haversine fallback
dist = google_maps.haversine_distance(origin, dest)
print(f"Haversine: {dist:.1f} km")
```

---

### Step 11: Frontend Configuration

**Create `frontend/.env`:**
```env
# Frontend .env
VITE_GOOGLE_MAPS_API_KEY=your_frontend_key_here
VITE_GOOGLE_MAPS_MAP_ID=your_map_id_optional
```

**Frontend service (`frontend/src/services/googleMaps.ts`):**
```typescript
// Frontend calls backend proxy, NOT Google APIs directly
const API_BASE = '/api/v1/core/maps';

export const googleMapsApi = {
  autocomplete: (input: string, sessionToken?: string) =>
    fetch(`${API_BASE}/autocomplete/?input=${encodeURIComponent(input)}${sessionToken ? `&session_token=${sessionToken}` : ''}`)
      .then(res => res.json()),
  
  placeDetails: (placeId: string) =>
    fetch(`${API_BASE}/place-details/?place_id=${placeId}`).then(res => res.json()),
  
  calculateRoute: (origin: [number, number], destination: [number, number]) =>
    fetch(`${API_BASE}/calculate-route/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, destination })
    }).then(res => res.json()),
  
  geocode: (address: string) =>
    fetch(`${API_BASE}/geocode/?address=${encodeURIComponent(address)}`).then(res => res.json()),
};
```

---

### ✅ Verification Checklist

| Step | Status |
|------|--------|
| 1. Google Cloud Project created | ☐ |
| 2. Billing enabled | ☐ |
| 3. All 8 APIs enabled | ☐ |
| 4. Frontend API key created & restricted | ☐ |
| 5. Backend API key created & restricted | ☐ |
| 6. Keys added to .env | ☐ |
| 7. googlemaps package installed | ☐ |
| 8. core/google_maps.py created | ☐ |
| 9. Proxy API views created | ☐ |
| 10. Django shell tests pass | ☐ |

---

### 💰 Cost Estimation (Monthly)

| API | Free Tier | Est. Usage (1000 rides/day) | Cost |
|-----|-----------|------------------------------|------|
| Maps JS | 28,000 loads | ~5,000 | Free |
| Places | 28,000 req | ~10,000 | Free |
| Geocoding | 40,000 req | ~5,000 | Free |
| Directions | 28,000 req | ~15,000 | Free |
| Distance Matrix | 28,000 elem | ~20,000 | Free |
| Roads | 28,000 req | ~10,000 | Free |
| **Total** | | | **$0/month** (within free tier) |

---

### 🔒 Security Best Practices

1. **Never expose server key in frontend** - Use backend proxy endpoints
2. **Restrict keys by referrer/IP** - Prevent unauthorized usage
3. **Monitor usage** - Set up billing alerts at $50, $100, $200
4. **Use session tokens for Places Autocomplete** - Reduces cost
5. **Cache aggressively**:
   - Geocode results: 24h
   - Directions: 1h
   - Distance Matrix: 30min (traffic changes)
   - Place details: 24h

---

### 🚀 Next: Feature #3 - Ride Booking & Matching

Once Google Maps is configured, Feature #3 will use:
- **Distance Matrix API** for driver-passenger matching
- **Directions API** for route display
- **Roads API** for real-time GPS snapping
- **Maps JavaScript API** for live tracking map

*See `feature-03-ride-booking.md` for details.*

---

*Next: Feature #3 - Ride Booking & Matching (see feature-03-ride-booking.md)*