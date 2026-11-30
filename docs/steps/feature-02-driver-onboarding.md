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

*Next: Feature #3 - Ride Booking & Matching (see feature-03-ride-booking.md)*