# Feature #3: Ride Booking & Matching - Step-by-Step Implementation

## Overview
**Feature**: Ride booking, driver matching, fare estimation, ride mode selection, booking confirmation
**Scope**: Backend (Django) + Frontend (React) + Tests
**Architecture**: SOLID-compliant, ACID-compliant database operations
**Maps**: OpenStreetMap / Leaflet (primary), Google Maps optional future scale-up

## Current State (as of 2026-12-03)

| Component | Status | Notes |
|-----------|--------|-------|
| Maps (OSM/Nominatim/OSRM/Leaflet) | ✅ Complete | Backend views + frontend maps.ts service |
| Ride Models (Ride, RideLeg, RideMode, Location, PakyawanGroup, FareShare) | ✅ Defined + migrations | In `backend/rides/models.py` |
| URL Patterns (book, estimate, modes, accept/decline, start/end, etc.) | ✅ Defined | In `backend/rides/urls/` |
| RideMode Seed Data | ✅ Seeded | 6 modes: tricycle, jeepney, uv_express, habal_habal, etrike, car |
| Serializers | ✅ Complete | `backend/rides/serializers.py` created |
| Fare Calculator Service | ✅ Complete | `FareCalculatorService` in `core/services.py` |
| Driver Matching Service | ✅ Complete | `OSRMDriverMatchingService` in `core/services.py` |
| Ride Booking View | ✅ Complete | `PassengerBookingViewSet.create()` implemented |
| Fare Estimation View | ✅ Complete | `PassengerBookingViewSet.estimate_fare()` implemented |
| Driver Accept/Decline Views | ✅ Complete | `DriverRideViewSet.accept()` / `decline()` implemented |
| Ride Start/End Views | ✅ Complete | `DriverRideViewSet.start()` / `end()` implemented |
| Ride Cancel/Rate Views | ✅ Complete | Passenger cancel + rate with Rating model |
| Frontend Ride Booking UI | ✅ Complete | `RideBookingPage.tsx`, `RideModeSelector.tsx`, `FareEstimate.tsx` |
| Frontend Ride API Service | ✅ Complete | `rideApi.ts` with all ride endpoints |
| Driver Ride Request UI | ✅ Complete | `RideRequestCard.tsx`, `DriverDashboardPage.tsx` |
| Backend Unit Tests | ✅ Complete | `backend/rides/tests.py` |
| Frontend Component Tests | ✅ Complete | vitest 10/10 passing |
| E2E Tests with Playwright | ✅ Complete | `frontend/e2e/ride-booking.spec.ts` all passing |

**Commits**: `6aa7e42` - Feature #2 documentation complete

**Errors & Fixes Log**:

### Feature #3 Development Errors & Fixes

- **Error**: PowerShell `&&` operator not supported — **Fix**: Used `;` to chain commands
- **Error**: `BaseService` not defined when `FareCalculatorService` imported — **Fix**: Moved `FareCalculatorService` class after `BaseService` class definition
- **Error**: Circular import risk (`core/services.py` importing `RideMode` from `rides.models`) — **Fix**: Used lazy import inside methods
- **Error**: Django settings not configured — **Fix**: Used `python manage.py shell` context for testing
- **Error**: `Ride.RideStatus.ACCEPTED` and `Ride.RideStatus.STARTED` do not exist — **Fix**: Ride statuses are REQUESTED/MATCHED/DRIVER_EN_ROUTE/ONGOING/COMPLETED/CANCELLED; Accept→MATCHED, Start→ONGOING, End→COMPLETED
- **Error**: `RideLeg.LegStatus.ACCEPTED` and `RideLeg.LegStatus.IN_PROGRESS` do not exist — **Fix**: Leg statuses are PENDING/DRIVER_ASSIGNED/DRIVER_EN_ROUTE/ONGOING/COMPLETED/CANCELLED; Accept→DRIVER_ASSIGNED, Start→ONGOING
- **Error**: `driver.id` on Driver model returns User object (OneToOneField PK), not UUID — **Fix**: Used `driver.pk` for UUID strings and `driver.id.full_name` for User's full_name
- **Error**: `Rating.score` not `rating`, `rating_type` required — **Fix**: Used `score=` for value, `rating_type=Rating.RatingType.DRIVER` for type
- **Error**: `driver.total_trips` doesn't exist on User — **Fix**: Used `driver.driver_profile.total_trips` to access Driver subtype
- **Error**: E2E test 2 (fare estimate): autocomplete selector `.autocomplete-suggestion, [role="option"]` didn't match rendered `<button>` elements — **Fix**: Changed to `page.locator('button', { hasText: 'Philippines' })`
- **Error**: E2E test 4 (validation error): Book button is `disabled={!isFormValid}` so clicking does nothing; actual hint text is "Please enter pickup and dropoff locations, then select a ride mode." — **Fix**: Fixed test to check for correct hint text
- **Error**: Strict mode violation: `text=Fare Estimate` matched 2 elements — **Fix**: Added `.first()`
- **Error**: Vite build errors: import paths (RideModeSelector, FareEstimate), default import for api, Motorcycle→Motorbike icon — **Fix**: Corrected import paths and icon names
- **Error**: OSMMap useFullscreenMap throwing error causing React not to mount — **Fix**: Changed to return default value when context is null
- **Error**: **Registration returns `{"success": true, "message": "If the phone number is registered, an OTP has been sent."}` instead of registering** — **Root cause**: Frontend `RegisterPage.tsx` used a broken two-step flow: Step 1 called `sendOtp` → `request_otp` endpoint (`/auth/otp/request/`) which for new users returns that generic message but creates NO user and stores NO OTP (security feature to prevent phone enumeration). Step 2 called `register` → `/auth/register/` which created the user and generated a NEW OTP but IGNORED the OTP code the user entered (the `UserRegistrationSerializer` has no `otp_code` field). After registration, there was no OTP verification step, so the account stayed `PENDING_VERIFICATION` and the user couldn't log in. — **Fix**: Changed RegisterPage to a clean one-step register + verify flow matching the backend design and E2E test pattern: Step 1 calls `register()` → POST `/auth/register/` → creates user (PENDING_VERIFICATION), generates OTP, returns OTP (DEBUG mode). Step 2 calls `verifyOTP()` → POST `/auth/otp/verify/` → verifies OTP, activates account (`ACTIVE`), sets JWT tokens, navigates to `/passenger/book`. Removed `sendOtp`/`request_otp` step entirely.
- **Error**: Map not interactive — `wrong listener type: undefined` from Leaflet — **Root cause**: `MapEventsHandler` in `OSMMap.tsx` passed `click: undefined` to Leaflet's `useMapEvents` when no `onClick` prop was provided. Leaflet rejects `undefined` event listeners, breaking map panning, zooming, and clicking. — **Fix**: Changed to `...(onClick ? { click: onClick } : {})` so undefined handlers are omitted.
- **Error**: Autocomplete for pickup/dropoff locations returns no results — **Root cause**: Backend `OSMGeocodingService.autocomplete()` calls Nominatim (`nominatim.openstreetmap.org`) which returns Varnish 629 Unknown Error from this environment (unreachable). The method had no fallback, returning `[]` (empty predictions), so no autocomplete suggestions ever appeared. — **Fix**: Added a fallback in `autocomplete()` that matches the input against the existing `KNOWN_LOCATIONS` dictionary (Manila, Quezon City, Makati, Pasig, Taguig, and 16 other Philippine locations) when Nominatim fails. Partial matches work (e.g., "que" matches "quezon city").
- **Error**: VS Code reports "there is a problem in this file" for RideBookingPage.tsx — **Root cause**: `Badge` and `Car` components were used in JSX but never imported. `Badge` from `../../components/ui/Badge` and `Car` from `lucide-react` were missing. — **Fix**: Added both missing imports.


---

## Backend Implementation Steps

### Step 3.1: Seed RideMode Data

**File**: `backend/rides/migrations/` (data migration) or shell script

The `RideMode` model exists but has no data. You need to insert Philippine ride modes into the database. Follow the VS Code walkthrough below.

---

#### VS Code Walkthrough (Beginner-Friendly)

**Step 1: Open VS Code**

1. Open **VS Code** (if not already open)
2. Click **File → Open Folder** (or press `Ctrl + K`, then `Ctrl + O`)
3. Navigate to and select this folder:
   ```
   C:\Users\MCC IT Admin\Downloads\MIT\CCS670-Object-Orented Software Development\Project\ride-hailing\backend
   ```
4. Click **Select Folder**

You should now see the backend project files in the Explorer sidebar on the left.

---

**Step 2: Open the Terminal**

1. In VS Code, click **Terminal → New Terminal** (or press `` Ctrl + ` ``)
2. A terminal panel opens at the bottom of VS Code
3. Make sure it's using PowerShell (you should see `PS` at the start of the prompt)

---

**Step 3: Activate the Virtual Environment**

Type this in the terminal and press Enter:

```powershell
.\venv\Scripts\Activate.ps1
```

**What to expect:** Your prompt should change to show `(venv)` at the beginning, like:
```
(venv) PS C:\...\backend>
```

If you get an error about script execution, run this first:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```
Then try the activate command again.

---

**Step 4: Check if RideMode Data Already Exists (Optional)**

Type this and press Enter:

```powershell
python manage.py shell -c "from rides.models import RideMode; print('Count:', RideMode.objects.count())"
```

**What to expect:** It should print `Count: 0` (meaning no data yet). If it prints a number greater than 0, the data is already seeded.

---

**Step 5: Seed the RideMode Data**

Copy and paste this entire block into the terminal, then press Enter:

```powershell
python manage.py shell -c "
from rides.models import RideMode

modes = [
    {'mode_code': 'tricycle', 'mode_name': 'Tricycle', 'base_fare': 20.00, 'per_km_rate': 15.00, 'seat_capacity': 4, 'booking_fee': 5.00, 'is_shared': False, 'display_order': 1},
    {'mode_code': 'jeepney', 'mode_name': 'Jeepney', 'base_fare': 12.00, 'per_km_rate': 8.00, 'seat_capacity': 16, 'booking_fee': 3.00, 'is_shared': True, 'display_order': 2},
    {'mode_code': 'uv_express', 'mode_name': 'UV Express', 'base_fare': 50.00, 'per_km_rate': 12.00, 'seat_capacity': 18, 'booking_fee': 10.00, 'is_shared': True, 'display_order': 3},
    {'mode_code': 'habal_habal', 'mode_name': 'Habal-habal', 'base_fare': 30.00, 'per_km_rate': 15.00, 'seat_capacity': 2, 'booking_fee': 5.00, 'is_shared': False, 'display_order': 4},
    {'mode_code': 'etrike', 'mode_name': 'E-Trike', 'base_fare': 15.00, 'per_km_rate': 10.00, 'seat_capacity': 6, 'booking_fee': 5.00, 'is_shared': False, 'display_order': 5},
    {'mode_code': 'car', 'mode_name': 'Car', 'base_fare': 50.00, 'per_km_rate': 15.00, 'seat_capacity': 4, 'booking_fee': 10.00, 'is_shared': False, 'display_order': 6},
]

created = 0
for m in modes:
    obj, was_created = RideMode.objects.get_or_create(mode_code=m['mode_code'], defaults=m)
    if was_created:
        created += 1
        print(f'Created: {obj.mode_name} (₱{obj.base_fare} + ₱{obj.per_km_rate}/km)')

print(f'\nDone! {created} new ride modes added.')
"
```

**What to expect:** You should see output like:
```
Created: Tricycle (₱20.00 + ₱15.00/km)
Created: Jeepney (₱12.00 + ₱8.00/km)
Created: UV Express (₱50.00 + ₱12.00/km)
Created: Habal-habal (₱30.00 + ₱15.00/km)
Created: E-Trike (₱15.00 + ₱10.00/km)
Created: Car (₱50.00 + ₱15.00/km)

Done! 6 new ride modes added.
```

If you run it again, it will say `Done! 0 new ride modes added.` because `get_or_create` won't duplicate existing records.

---

**Step 6: Verify the Data Was Seeded**

Type this and press Enter:

```powershell
python manage.py shell -c "
from rides.models import RideMode
for m in RideMode.objects.all().order_by('display_order'):
    shared = 'Shared' if m.is_shared else 'Private'
    print(f'{m.mode_name} - ₱{m.base_fare} base + ₱{m.per_km_rate}/km - {m.seat_capacity} seats - {shared}')
"
```

**What to expect:** You should see all 6 ride modes listed with their fares and capacities.

---

**Step 7: Deactivate the Virtual Environment (Optional)**

When you're done, type:

```powershell
deactivate
```

---

**Quick Summary of Seeded Ride Modes:**

| Mode | Base Fare | Per KM | Seats | Shared? |
|------|-----------|--------|-------|---------|
| Tricycle | ₱20.00 | ₱15.00 | 4 | No |
| Jeepney | ₱12.00 | ₱8.00 | 16 | Yes |
| UV Express | ₱50.00 | ₱12.00 | 18 | Yes |
| Habal-habal | ₱30.00 | ₱15.00 | 2 | No |
| E-Trike | ₱15.00 | ₱10.00 | 6 | No |
| Car | ₱50.00 | ₱15.00 | 4 | No |

---

**SOLID Principles Applied**:
- **OCP**: New ride modes added via data, not code changes
- **SRP**: RideMode handles fare parameters only

---

### Step 3.2: Ride Serializers

**File**: `backend/rides/serializers.py` (new file)

Serializers needed:
- `RideModeSerializer` — Read ride modes
- `LocationSerializer` — Pickup/dropoff locations
- `RideSerializer` — Full ride with legs
- `RideCreateSerializer` — Booking input validation
- `RideLegSerializer` — Individual leg details
- `FareEstimateSerializer` — Fare calculation response
- `PakyawanGroupSerializer` — Share-ride group
- `FareShareSerializer` — Fare shares in Pakyawan groups
- `RideAcceptSerializer` — Driver accepting a ride request
- `RideCancelSerializer` — Cancelling a ride
- `RideRateSerializer` — Rating a completed ride

**Key Validations**:
- Pickup and dropoff must be different locations
- Ride mode must be active
- Passenger must be authenticated
- Fare estimate must be positive

---

### Step 3.3: Fare Estimation Service

**File**: `backend/core/services.py` — Implement `IFareCalculator`

Interface already imported in `rides/views.py`:
```python
from core.services import IFareCalculator, IDriverMatchingService, IGeocodingService
```

Fare calculation logic:
```
total_fare = base_fare + (distance_km * per_km_rate) + booking_fee + surge_multiplier
```

- Use OSRM for distance/duration calculation
- Apply RideMode rates
- Support surge pricing (Feature #7 dependency)
- Return breakdown: base, distance, booking_fee, surge, total

**Endpoint**: `POST /api/v1/core/estimate-fare/` or `POST /api/v1/passenger/book/estimate/`

---

### Step 3.4: Ride Booking View

**File**: `backend/rides/views.py` — `PassengerBookingViewSet.create()`

Implement booking flow:
1. Validate passenger is authenticated
2. Geocode pickup/dropoff addresses if coordinates not provided
3. Calculate route using OSRM (distance, duration)
4. Calculate fare using RideMode rates
5. Create `Location` records for pickup/dropoff
6. Create `Ride` with status=REQUESTED, fare_estimate
7. Create `RideLeg` for single-leg or multi-leg (Isang Biyahe)
8. Return ride details with fare estimate and ETA

**Endpoint**: `POST /api/v1/passenger/book/`

**ACID Compliance**: All in `transaction.atomic()` — rollback on any failure

---

### Step 3.5: Driver Matching Service

**File**: `backend/core/services.py` — Implement `IDriverMatchingService`

Implemented `OSRMDriverMatchingService(BaseService, IDriverMatchingService)` with:

- `find_nearby_drivers(pickup_location, ride_mode, radius_km, limit)` — Finds online accredited drivers within radius, filters by ride mode capability, ranks by distance + rating + trip count
- `match_driver(ride_id, search_radius_km)` — Matches a ride with the best available driver, returns RideMatchResult with fare estimate
- `match_pakyawan_group(ride_requests, max_group_size)` — TODO: Pakyawan group matching (Feature #5)

Matching algorithm:
1. Get online accredited drivers (is_online=True, accreditation_status='verified')
2. Filter by ride mode capability (preferred_modes)
3. Calculate distance from driver's current location to pickup using Haversine formula
4. Rank by distance (closest first), then rating (desc), then total_trips (desc)
5. Return top N drivers within MAX_SEARCH_RADIUS_KM

**Configuration** (in settings.py):
- `DEFAULT_SEARCH_RADIUS_KM = 5.0`
- `MAX_SEARCH_RADIUS_KM = 20.0`
- `DRIVER_REQUEST_TIMEOUT_SECONDS = 30`
- `MAX_DRIVER_REQUESTS = 5`

---

### Step 3.6: Driver Accept/Decline Views

**File**: `backend/rides/views.py` — `DriverRideViewSet.accept()` / `decline()`

Flow:
1. Driver receives ride request (WebSocket)
2. Driver accepts → Ride status REQUESTED → MATCHED, driver and vehicle assigned
3. Driver declines → No state change (driver wasn't assigned yet)
4. Timeout (15s) → Auto-decline, move to next driver
5. If all drivers decline → Ride status CANCELLED, notify passenger

**Endpoints**:
- `POST /api/v1/driver/requests/{ride_id}/accept/`
- `POST /api/v1/driver/requests/{ride_id}/decline/`

**ACID Compliance**: `select_for_update()` on ride to prevent race conditions

---

### Step 3.7: Ride Start/End Views

**File**: `backend/rides/views.py` — `DriverRideViewSet.start()` / `end()`

Flow:
1. Driver starts ride → status MATCHED → ONGOING, started_at set
2. Driver ends ride → status ONGOING → COMPLETED, final_fare set, ended_at set
3. Driver total_trips incremented

**Endpoints**:
- `POST /api/v1/driver/rides/{ride_id}/start/`
- `POST /api/v1/driver/rides/{ride_id}/end/`

**ACID Compliance**: `select_for_update()` on ride to prevent race conditions

---

### Step 3.8: Ride Cancel/Rate Views

**File**: `backend/rides/views.py` — Passenger cancel and rate

Flow:
1. Passenger cancels → status CANCELLED, cancellation_reason set
2. Passenger rates completed ride → 1-5 stars, optional comment
3. Rating stored in analytics.Rating model with rating_type=DRIVER
4. Driver's average rating recalculated from all ratings

**Endpoints**:
- `POST /api/v1/passenger/rides/{ride_id}/cancel/`
- `POST /api/v1/passenger/rides/{ride_id}/rate/`

**Rating Model**: `analytics.Rating` (ride, rater, ratee, rating_type, score, comment)
- `unique_together = ['ride', 'rater', 'rating_type']`
- `score` field (1-5), not `rating`

---

### Step 3.9: Database Migrations

```bash
cd backend
python manage.py makemigrations rides
python manage.py migrate

# Seed ride modes
python manage.py shell -c "
from rides.models import RideMode
modes = [...]
for m in modes:
    RideMode.objects.get_or_create(mode_code=m['mode_code'], defaults=m)
"
```

---

### Step 3.10: API Documentation (DRF Spectacular)

Tags already configured in settings.py:
```python
'TAGS': [
    {'name': 'Rides', 'description': 'Ride management, tracking, multi-leg trips'},
]
```

---

## Frontend Implementation Steps

### Step 3.11: Ride Booking Page

**File**: `frontend/src/pages/RideBookingPage.tsx`

Components:
- Map with Leaflet (pickup/dropoff markers)
- Ride mode selector (tricycle, jeepney, UV Express, habal-habal, e-trike, car)
- Fare estimate display (base + distance + booking fee)
- "Book Ride" button
- Loading states for route calculation

Hooks to use: `useGeocode`, `useRoute`, `mapsService.calculateRoute`

---

### Step 3.12: Ride Mode Selection Component

**File**: `frontend/src/components/Ride/RideModeSelector.tsx`

- Display all active ride modes with icon, name, base fare, per-km rate, capacity
- Select one mode, show fare impact
- Shared vs private indicator

---

### Step 3.13: Fare Estimate Component

**File**: `frontend/src/components/Ride/FareEstimate.tsx`

- Breakdown: base fare, distance fare, booking fee, surge (if applicable), total
- ETA display
- Distance display

---

### Step 3.14: API Integration

**File**: `frontend/src/services/rideApi.ts` (new file)

API calls:
- `getRideModes()` — GET /api/v1/passenger/modes/
- `estimateFare(origin, destination, mode)` — POST /api/v1/passenger/book/estimate/
- `bookRide(pickup, dropoff, mode, notes)` — POST /api/v1/passenger/book/
- `getRide(ride_id)` — GET /api/v1/passenger/rides/{id}/
- `cancelRide(ride_id, reason)` — POST /api/v1/passenger/rides/{id}/cancel/
- `rateRide(ride_id, rating, comment)` — POST /api/v1/passenger/rides/{id}/rate/

---

### Step 3.15: Driver Ride Request UI

**File**: `frontend/src/components/Driver/RideRequestCard.tsx`

- Incoming ride request with pickup/dropoff, fare, passenger rating
- Accept/Decline buttons with 15s countdown
- Sound notification (optional)

**File**: `frontend/src/pages/DriverDashboardPage.tsx` (extend existing)

- Show incoming ride requests
- Online/Offline toggle (requires accreditation from Feature #2)
- Active ride status

---

## Testing Implementation Steps

### Step 3.16: Backend Unit Tests

**File**: `backend/rides/tests.py`

```python
# Test classes:
class RideModeModelTest(TestCase):
    def test_create_ride_mode()
    def test_ride_mode_str()
    def test_fare_calculation()

class LocationModelTest(TestCase):
    def test_create_location()
    def test_distance_to()

class RideModelTest(TestCase):
    def test_create_ride()
    def test_status_transitions()
    def test_calculate_total_fare()
    def test_get_valid_transitions()

class RideLegModelTest(TestCase):
    def test_create_ride_leg()
    def test_leg_status_transitions()

class FareEstimateAPITest(TestCase):
    def test_estimate_fare_success()
    def test_estimate_fare_invalid_location()
    def test_estimate_fare_different_modes()

class RideBookingAPITest(TestCase):
    def test_book_ride_success()
    def test_book_ride_unauthenticated()
    def test_book_ride_same_location()
    def test_book_ride_trip_chain()

class RideCancelAPITest(TestCase):
    def test_cancel_ride()
    def test_cancel_ride_already_completed()

class RideRateAPITest(TestCase):
    def test_rate_ride()
    def test_rate_ride_invalid_rating()

class DriverMatchingServiceTest(TestCase):
    def test_find_nearby_drivers()
    def test_match_by_mode()
    def test_match_by_rating()
    def test_match_timeout()

class DriverAcceptAPITest(TestCase):
    def test_accept_ride_request()
    def test_decline_ride_request()
    def test_accept_twice_conflict()

class DriverStartEndAPITest(TestCase):
    def test_start_ride()
    def test_end_ride()
    def test_start_not_matched_ride()
```

---

### Step 3.17: Frontend Component Tests

```bash
npm install -D vitest @testing-library/react @testing-library/user-event jsdom
```

**Files**:
- `frontend/src/pages/__tests__/RideBookingPage.test.tsx`
- `frontend/src/components/__tests__/RideModeSelector.test.tsx`
- `frontend/src/components/__tests__/FareEstimate.test.tsx`

---

### Step 3.18: E2E Tests with Playwright

**File**: `frontend/e2e/ride-booking.spec.ts`

```typescript
test.describe('Ride Booking & Matching', () => {
  test('complete ride booking flow', async ({ page }) => {
    // 1. Login as passenger
    // 2. Go to booking page
    // 3. Select pickup and dropoff on map
    // 4. Select ride mode
    // 5. See fare estimate
    // 6. Book ride
    // 7. Driver accepts
    // 8. Track driver en route
    // 9. Ride starts and ends
  })

  test('driver matching with multiple modes', async ({ page }) => {
    // 1. Login as passenger
    // 2. Try different ride modes
    // 3. Verify fare changes per mode
    // 4. Book and verify driver match
  })

  test('ride cancellation flow', async ({ page }) => {
    // 1. Book a ride
    // 2. Cancel before driver accepts
    // 3. Verify cancellation
  })
})
```

---

## Database Verification

### Verify Tables

```sql
DESCRIBE ride_modes;
DESCRIBE locations;
DESCRIBE rides;
DESCRIBE ride_legs;
DESCRIBE pakyawan_groups;
DESCRIBE fare_shares;
```

### Verify RideMode Seed Data

```sql
SELECT mode_code, mode_name, base_fare, per_km_rate, seat_capacity, is_shared FROM ride_modes ORDER BY display_order;
```

### Verify FK Relationships

```sql
SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'sakayph'
AND TABLE_NAME IN ('rides', 'ride_legs', 'locations')
AND REFERENCED_TABLE_NAME IS NOT NULL;
```

---

## API Testing with curl

### Get Available Ride Modes
```bash
curl -X GET http://localhost:8000/api/v1/passenger/modes/ \
  -H "Authorization: Bearer PASSENGER_TOKEN"
```

### Estimate Fare
```bash
curl -X POST http://localhost:8000/api/v1/passenger/book/estimate/ \
  -H "Authorization: Bearer PASSENGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "pickup_lat": 14.5995,
    "pickup_lng": 120.9842,
    "dropoff_lat": 14.5547,
    "dropoff_lng": 121.0244,
    "mode": "tricycle"
  }'
```

### Book a Ride
```bash
curl -X POST http://localhost:8000/api/v1/passenger/book/ \
  -H "Authorization: Bearer PASSENGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "pickup_address": "SM Megamall, Mandaluyong",
    "dropoff_address": "Greenbelt, Makati",
    "mode": "tricycle",
    "passenger_notes": "Please wait at entrance"
  }'
```

### Driver Accept Ride
```bash
curl -X POST http://localhost:8000/api/v1/driver/requests/{ride_id}/accept/ \
  -H "Authorization: Bearer DRIVER_TOKEN"
```

### Cancel Ride
```bash
curl -X POST http://localhost:8000/api/v1/passenger/rides/{ride_id}/cancel/ \
  -H "Authorization: Bearer PASSENGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason": "changed_mind"}'
```

---

## Deployment Checklist

- [ ] RideMode data seeded in production
- [ ] OSRM routing endpoint accessible (self-hosted or public demo)
- [ ] Nominatim rate limits monitored
- [ ] WebSocket server running for ride requests
- [ ] Ride status transitions validated
- [ ] Cancellation fee logic tested
- [ ] Surge pricing configured (Feature #7)
- [ ] Payment webhook endpoints ready (Feature #6)

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| `No ride modes available` | Seed RideMode data (Step 3.1) |
| `Route calculation failed` | Check OSRM_BASE_URL in settings, try fallback Haversine |
| `Driver not found` | Check driver is_online=true and IsAccreditedDriver permission |
| `Ride booking fails` | Ensure pickup != dropoff, mode is active |
| `WebSocket not connecting` | Check Redis channel layer, ASGI config |

### Debug Commands

```bash
# List ride modes
python manage.py shell -c "
from rides.models import RideMode
for m in RideMode.objects.all():
    print(f'{m.mode_code} - {m.mode_name} - ₱{m.base_fare} + ₱{m.per_km_rate}/km')
"

# Check recent rides
python manage.py shell -c "
from rides.models import Ride
for r in Ride.objects.all().order_by('-request_time')[:10]:
    print(f'{r.id} - {r.status} - {r.mode.mode_code} - ₱{r.fare_estimate}')
"

# Test driver matching
python manage.py shell -c "
from core.services import IDriverMatchingService
# Test matching logic
"
```

---

## Google Maps (Optional Future Scale-Up)

Google Maps is NOT required for Feature #3. All mapping uses OpenStreetMap/Nominatim/OSRM.

If Google Maps is enabled later (set `MAP_PROVIDER=google` in `.env`):
- Replace Nominatim geocoding with Google Geocoding API
- Replace OSRM routing with Google Directions API
- Replace Leaflet with Google Maps JavaScript API
- Enable `GOOGLE_MAPS_API_KEY` in settings

---

## Pending Steps & Next Steps

### Feature #3: All Steps Complete ✅

All 18 steps (3.1 through 3.18) for Feature #3 are implemented, tested, and verified:

| Step | Description | Status |
|------|-------------|--------|
| 3.1 | Seed RideMode data | ✅ Complete |
| 3.2 | Ride Serializers | ✅ Complete |
| 3.3 | Fare Estimation Service | ✅ Complete |
| 3.4 | Ride Booking View | ✅ Complete |
| 3.5 | Driver Matching Service | ✅ Complete |
| 3.6 | Driver Accept/Decline Views | ✅ Complete |
| 3.7 | Ride Start/End Views | ✅ Complete |
| 3.8 | Ride Cancel/Rate Views | ✅ Complete |
| 3.9 | Database Migrations | ✅ Complete |
| 3.10 | API Documentation | ✅ Complete |
| 3.11 | Ride Booking Page | ✅ Complete |
| 3.12 | Ride Mode Selection Component | ✅ Complete |
| 3.13 | Fare Estimate Component | ✅ Complete |
| 3.14 | API Integration | ✅ Complete |
| 3.15 | Driver Ride Request UI | ✅ Complete |
| 3.16 | Backend Unit Tests | ✅ Complete |
| 3.17 | Frontend Component Tests | ✅ Complete |
| 3.18 | E2E Tests with Playwright | ✅ Complete |

### Next: Feature #4 — Trip Execution & Tracking

Once Feature #3 is committed, proceed to:

**Feature #4: Trip Execution & Tracking**
- Real-time location tracking (WebSocket)
- SOS Bantay emergency alerts
- Isang Biyahe multi-leg support

**Feature #6: Payment & Wallet** (before #4 in some orderings)
- Digital wallet (GCash/Maya)
- Payment processing for completed rides

**Feature #7: Bagyo Mode & Surge Pricing**
- Dynamic fare multipliers
- Weather-based surge

---

*See feature-04-trip-execution.md for Feature #4 details.*

Google Maps is NOT required for Feature #3. All mapping uses OpenStreetMap/Nominatim/OSRM.

If Google Maps is enabled later (set `MAP_PROVIDER=google` in `.env`):
- Replace Nominatim geocoding with Google Geocoding API
- Replace OSRM routing with Google Directions API
- Replace Leaflet with Google Maps JavaScript API
- Enable `GOOGLE_MAPS_API_KEY` in settings

---

## Next Steps After Feature #3

Once Feature #3 is complete:

**Feature #4: Trip Execution & Tracking**
- Real-time location tracking (WebSocket)
- SOS Bantay emergency alerts
- Isang Biyahe multi-leg support

**Feature #6: Payment & Wallet** (before #4 in some orderings)
- Digital wallet (GCash/Maya)
- Payment processing for completed rides

**Feature #7: Bagyo Mode & Surge Pricing**
- Dynamic fare multipliers
- Weather-based surge

---

*Next: Feature #4 - Trip Execution & Tracking (see feature-04-trip-execution.md)*