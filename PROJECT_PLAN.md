# Sakay.ph Ride-Hailing App - Comprehensive Development Plan

## Project Overview

**Sakay.ph** is a Philippines-focused ride-hailing platform inspired by Uber/Grab but tailored for local transportation modes (tricycle, jeepney, UV Express, habal-habal, e-trike, car). Key differentiators:
- **Isang Biyahe**: Multi-leg trip chains (e.g., tricycle → UV Express → e-trike) with single fare/receipt
- **Pakyawan**: Formalized share-ride matching with automatic fare splitting
- **Sertipikadong Manong**: LGU/barangay driver accreditation with visible badges
- **Bagyo Mode**: Weather/LGU-declared surge pricing during typhoons
- **SOS Bantay**: Emergency alert system with trusted contacts

---

## Technology Stack

| Layer | Technology |
|-------|------------|
| Backend | Django 5.x, Django REST Framework |
| Database | MySQL 8.0+ |
| Frontend | React 18+ with Vite, Tailwind CSS |
| Maps | OpenStreetMap / Leaflet (primary), Google Maps JavaScript API (optional, future scale-up) |
| Auth | JWT (djangorestframework-simplejwt) |
| Real-time | Django Channels + Redis |
| Payments | GCash/Maya API integration |
| Deployment | Docker, Docker Compose |
| Testing | pytest, factory_boy, Playwright (E2E) |

---

### Map Provider Decision

**Primary (Current):** OpenStreetMap / Leaflet with Nominatim geocoding and OSRM routing — completely free, no API key required, suitable for development and production use.

**Future Scale-Up:** Google Maps JavaScript API is kept as an optional integration for production-scale needs (e.g., advanced place autocomplete, Street View, traffic layers). It is not required for local development or initial deployment. Enable by setting `GOOGLE_MAPS_API_KEY` in `.env` and switching `MAP_PROVIDER=google` in settings.


## Database Schema (ER Diagram)

The complete EER diagram is in `uml/er-diagram/eer_development.puml`. Key entities:

### Core Tables
- **USER** (supertype) → **PASSENGER**, **DRIVER** (subtypes)
- **RIDE** → **RIDE_LEG** (weak entity, multi-leg support)
- **VEHICLE**, **ACCREDITATION**, **LGU_UNIT**
- **WALLET**, **WALLET_TXN**, **PAYMENT**, **RECEIPT**, **DRIVER_PAYOUT**
- **PAKYAWAN_GROUP**, **FARE_SHARE** (share-ride)
- **SOS_ALERT**, **TRUSTED_CONTACT**, **SOS_NOTIFICATION**, **TRIP_TRACKING**
- **RATING**, **CANCELLATION**, **SURGE_PERIOD**, **RIDE_MODE**, **PAYMENT_METHOD**

### Key Relationships
- User specialization: disjoint & total (every user is passenger OR driver)
- Ride ↔ RideLeg: identifying relationship (weak entity)
- FareShare: associative entity resolving M:N between Payment and Passenger
- Recursive Rating: rater_user_id + ratee_user_id both FK to USER

---

## UML Diagrams (All in `uml/` directory)

| Diagram | Files |
|---------|-------|
| Use Case | `usecase_development.puml`, `usecase_overview.puml` |
| Sequence | `sequence_development.puml`, `sequence_overview.puml` |
| Activity | `activity_development.puml`, `activity_overview.puml` |
| Class | `class_development.puml`, `class_overview.puml` |
| ER/EER | `eer_development.puml` |

---

## ACID Compliance Design

| Principle | Implementation |
|-----------|----------------|
| **Atomicity** | Database transactions for ride booking, payment processing, payout creation. All-or-nothing via Django's `transaction.atomic()` |
| **Consistency** | Foreign keys, unique constraints, check constraints (e.g., `rating_avg` 1-5), triggers for derived fields |
| **Isolation** | Row-level locking (`select_for_update()`) for driver matching, wallet operations. Serializable isolation for payment processing |
| **Durability** | MySQL InnoDB with `innodb_flush_log_at_trx_commit=1`, binary logging, regular backups |

---

## SOLID Compliance Design

| Principle | Application |
|-----------|-------------|
| **Single Responsibility** | Separate services: `MatchingEngine`, `FareCalculator`, `PaymentService`, `NotificationService`, `AccreditationService` |
| **Open/Closed** | Strategy pattern for fare calculation (per mode), payment methods (GCash/Maya/Cash), surge triggers |
| **Liskov Substitution** | `User` abstract base → `Passenger`/`Driver` subtypes; `PaymentMethod` enum with consistent interface |
| **Interface Segregation** | Small interfaces: `IRideMatcher`, `IFareCalculator`, `IPaymentProcessor`, `INotificationSender` |
| **Dependency Inversion** | High-level modules (views) depend on abstractions (services), not concrete implementations. DI via constructor injection |

---

## Feature Breakdown & Implementation Order

### Feature #1: Core Infrastructure & Authentication
- [x] Django project setup with MySQL
- [x] User model (custom) with Passenger/Driver subtypes
- [x] JWT authentication (register, login, OTP verification)
- [x] Basic API structure & permissions

### Feature #2: Driver Onboarding & Accreditation
- [x] Driver registration flow
- [x] Vehicle registration
- [x] LGU accreditation workflow
- [x] Badge display (verified: badge shows driver name, LGU info, verification URL)

### Feature #3: Ride Booking & Matching
- [x] Location/geocoding (OpenStreetMap/Nominatim primary; Google Maps optional for future scale-up)
- [x] Ride mode selection
- [x] Fare estimation
- [x] Driver matching algorithm
- [x] Booking confirmation
- [x] Road-following map routes: pickup→dropoff polylines now use OSRM-calculated driving geometry instead of straight lines; Vite proxies WebSocket (`/ws`) to Django on port 8000 for real-time tracking; fixed double `/api/v1` prefix in `maps.ts` that caused all map API calls to return 404

### Feature #4: Trip Execution & Tracking
- [x] Trip start/end
- [x] Real-time location tracking (WebSocket)
- [x] Isang Biyahe (multi-leg) support
- [x] SOS Bantay emergency alerts

### Feature #5: Pakyawan Share-Ride
- [x] Group matching algorithm (`match_pakyawan_group` in `core/services.py` — filters REQUESTED shared rides, proximity match, driver matching, creates PakyawanGroup)
- [x] Fare splitting (FareShare model, `calculate_pakyawan_share` in `core/services.py`, `group.split_fare()` in `rides/models.py`, fare share creation in `PakyawanGroupViewSet`)
- [x] Group status management (`PakyawanGroup.GroupStatus`: FORMING/MATCHED/ONGOING/COMPLETED/CANCELLED, viewset actions: join, create_group, match_driver, start, complete)
- [x] RideBookingPage Pakyawan/Share-Ride option (toggle, direction, max seats inputs, `is_shared` field, route to Pakyawan page after shared booking)
- [x] Ride model `is_shared` field + migration
- [x] RideCreateSerializer `is_shared` field
- [x] RideCreateRequest type `is_shared` field
- [x] PakyawanPage pre-fills ride_id from query params

### Feature #6: Payment & Wallet
- [x] Digital wallet (GCash/Maya integration)
- [x] Cash payment handling
- [x] Receipt generation
- [x] Driver payout system
- [x] Refactored driver wallet pages: split into simple `DriverWalletPage` (balance + top-up) and `DriverEarningsPayoutsPage` (balance + payout request + payout history + receipts); fixed backend wallet balance to filter by `wallet_type=DRIVER`; added `ComingSoonPage` with "Go Back to Dashboard" for remaining placeholder routes

### Feature #7: Passenger Dashboard
- [x] Centralized passenger dashboard (`frontend/src/pages/passenger/PassengerDashboardPage.tsx`)
- [x] Route `/passenger/dashboard` added under PassengerRoute in `frontend/src/App.tsx`
- [x] Wallet overview, recent rides, pending payments, pakyawan groups
- [x] Quick actions linking to all passenger features (book, top up, payment, receipts, pakyawan, SOS)
- [x] Ride statistics and reporting section
- [x] Navigation buttons ("Back to Dashboard") added to all passenger pages: RideBookingPage, PakyawanPage, PassengerWalletPage, PaymentPage, ReceiptPage, PassengerRideTrackingPage
- [x] Navigation buttons ("Back to Dashboard") added to all driver pages: DriverWalletPage, PakyawanDashboardPage (DriverRideTrackingPage, AccreditationStatusPage, DriverRegistrationPage already had navigation)
- [x] Navigation buttons ("Pakyawan Groups" → `/driver/pakyawan`, "Driver Wallet" → `/driver/wallet`) added to DriverDashboardPage Quick Actions
- [x] Passenger name displayed in dashboard welcome section via `useAuth` (`user.full_name`)
- [x] Vitest unit tests — `frontend/src/pages/passenger/PassengerDashboardPage.test.tsx` (20 tests, all passing)
- [x] Playwright E2E tests — `frontend/e2e/passenger-dashboard.spec.ts` (4 tests, all passing)
- [x] Documentation — `docs/steps/feature-07-passenger-dashboard.md`
- [x] Errors & fixes: Wallet/Receipt type naming conflicts resolved via type aliases (commits `d23bd0b`, `6c54fbd`)
- [x] Errors & fixes: Missing navigation buttons on passenger and driver pages resolved (navigation buttons commit)
- [x] Errors & fixes: Welcome section missing user name resolved (welcome name commit)

### Feature #8: Bagyo Mode & Surge Pricing
- [x] Surge period management — SurgePeriod model (`analytics/models.py`) with SurgePeriodViewSet CRUD API (`analytics/views.py`), active/applicable custom actions, admin-only writes; URLs under `api/v1/analytics/surge-periods/`
- [x] LGU advisory integration — PAGASA weather API integration, WeatherAlert, AutoSurgeTrigger, SurgeNotification models implemented in `analytics/models.py`; PAGASAWeatherService and AutoSurgeTriggerService in `analytics/services.py`; `fetch_pagasa_alerts` management command; WeatherAlertViewSet, AutoSurgeTriggerViewSet, SurgeNotificationViewSet in `analytics/views.py`; URLs under `api/v1/analytics/weather-alerts/`, `api/v1/analytics/auto-surge-triggers/`, `api/v1/analytics/surge-notifications/`
- [x] Dynamic fare multipliers — Surge dynamically applied during fare estimation (`estimate_fare`) and booking (`create`) in `PassengerBookingViewSet`; active SurgePeriod checked at pickup location, highest multiplier applied, surge FK saved on RideLeg; `FareCalculatorService.calculate_fare()` accepts surge_multiplier
- [x] Playwright E2E tests — `frontend/e2e/feature8-surge-pricing.spec.ts` (5 tests, all passing): admin surge period CRUD (load, create, edit, delete) and passenger surge fare estimate
- [x] Errors & fixes: `Select.Option` undefined — custom Select renders native `<select>`, replaced with `options` prop
- [x] Errors & fixes: `showToast` called with multiple string arguments instead of single Toast object — changed all 6 calls to `showToast({ type, title, message })` format
- [x] Errors & fixes: ConfirmModal `isLoading={deletingId !== null}` disabled confirm button immediately on modal open — separated `deleting` state from `deletingId`
- [x] Errors & fixes: Backend soft-delete — `SurgePeriod` inherits `SoftDeleteModel`, `get_queryset` returned soft-deleted records — changed to `filter(is_deleted=False)`

### Feature #9: Ratings, History & Admin
- [x] Bidirectional ratings — Rating model (`analytics/models.py`) with DRIVER/PASSENGER/RIDE types; RideRateSerializer accepts rating_type; `rate()` view (`PassengerRideViewSet`) handles all three types with proper permission checks; `rate_passenger()` action on `DriverRideViewSet` (driver → passenger); RatingViewSet with rate_ride, my_ratings, received_ratings actions
- [x] Ride history — PassengerHistoryViewSet.list() returns serialized RideListSerializer data with count; URLs under `api/v1/rides/passenger/history/`
- [x] Cancellation policies — Ride.cancel() implemented for both passenger and driver; cancellation_reason, cancellation_fee, refund_amount, cancelled_by, cancelled_at fields exist
- [x] Admin dashboard — AdminDashboardViewSet (`analytics/views.py`) with list (system metrics), driver_performance, surge_summary, pending_accreditations actions; URLs under `api/v1/analytics/admin/dashboard/`
- [x] Playwright E2E tests — `frontend/e2e/feature9-ratings-history-admin.spec.ts` (5 tests, all passing): ratings CRUD, ride history, admin dashboard (driver performance, pending accreditations)

---

## Step-by-Step Build Instructions

### Prerequisites
```bash
# System requirements
- Python 3.11+
- MySQL 8.0+
- Node.js 18+
- Docker & Docker Compose (optional)
- Google Maps API Key (optional - only needed for production Google Maps integration)
```

### Phase 1: Backend Setup (Feature #1)
```bash
# 1. Create virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# 2. Install dependencies
pip install django djangorestframework djangorestframework-simplejwt \
    django-cors-headers mysqlclient python-dotenv \
    django-filter drf-spectacular channels redis

# 3. Create Django project
django-admin startproject sakayph .
python manage.py startapp core
python manage.py startapp accounts
python manage.py startapp rides
python manage.py startapp payments
python manage.py startapp drivers
python manage.py startapp safety
python manage.py startapp analytics

# 4. Configure settings (MySQL, JWT, CORS, DRF)
# 5. Create custom User model with subtypes
# 6. Run migrations
# 7. Create superuser
```

### Phase 2: Frontend Setup (Feature #1)
```bash
# 1. Create React app
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install react-router-dom @tanstack/react-query axios \
    @googlemaps/js-api-loader tailwindcss postcss autoprefixer
npx tailwindcss init -p

# 2. Configure Tailwind, API client, auth context
# 3. Create base layout, login/register pages
```

### Phase 3: Testing (Feature #1)
```bash
# Backend tests
pip install pytest pytest-django factory-boy
# Write unit tests for auth, models, serializers

# Frontend tests
npm install -D vitest @testing-library/react playwright
# Write component tests, E2E tests
```

---

## Project Structure

```
ride-hailing/
├── backend/
│   ├── sakayph/           # Django project settings
│   ├── core/              # Shared utilities, base classes
│   ├── accounts/          # User auth, profiles, OTP
│   ├── rides/             # Ride, RideLeg, Location, Matching
│   ├── drivers/           # Driver, Vehicle, Accreditation
│   ├── payments/          # Wallet, Payment, Payout, Receipt
│   ├── safety/            # SOS, TrustedContact, Tracking
│   ├── analytics/         # Ratings, Reports, SurgePeriod
│   ├── manage.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/    # Reusable UI components
│   │   ├── pages/         # Page components
│   │   ├── services/      # API clients
│   │   ├── hooks/         # Custom React hooks
│   │   ├── contexts/      # Auth, WebSocket contexts
│   │   ├── types/         # TypeScript interfaces
│   │   └── utils/         # Helpers
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── Dockerfile
├── uml/                   # All UML diagrams (existing)
├── docker-compose.yml
├── PROJECT_PLAN.md
└── README.md
```

---

## API Endpoints Overview

| Module | Endpoints |
|--------|-----------|
| Auth | `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/verify-otp/`, `POST /api/auth/refresh/` |
| Passenger | `GET /api/passenger/profile/`, `POST /api/passenger/rides/`, `GET /api/passenger/rides/`, `POST /api/passenger/rides/{id}/cancel/`, `POST /api/passenger/rides/{id}/rate/` |
| Driver | `POST /api/driver/register/`, `PUT /api/driver/vehicle/`, `POST /api/driver/go-online/`, `POST /api/driver/rides/{id}/accept/`, `POST /api/driver/rides/{id}/start/`, `POST /api/driver/rides/{id}/end/`, `GET /api/driver/earnings/` |
| Rides | `GET /api/rides/{id}/track/`, `POST /api/rides/{id}/sos/`, `GET /api/rides/{id}/legs/` |
| Payments | `POST /api/payments/process/`, `GET /api/wallet/balance/`, `POST /api/wallet/topup/`, `GET /api/payments/{id}/receipt/` |
| Admin | `GET /api/admin/dashboard/`, `GET /api/admin/drivers/pending/`, `POST /api/admin/surge/` |

---

## WebSocket Events (Real-time)

| Event | Direction | Payload |
|-------|-----------|---------|
| `ride.request` | Server → Driver | `{ride_id, pickup, dropoff, fare, mode}` |
| `ride.accepted` | Server → Passenger | `{driver_id, vehicle, plate, eta, badge}` |
| `ride.driver_location` | Driver → Server → Passenger | `{lat, lng, bearing}` |
| `ride.status_changed` | Server → Both | `{ride_id, status}` |
| `sos.triggered` | Server → Contacts/Safety | `{alert_id, location, ride_id}` |

---

## Mockup Descriptions (Key Screens)

### Passenger App
1. **Home/Map Screen**: Google Map centered on user location, ride mode selector (tricycle/jeep/UV/habal/e-trike/car), "Where to?" search, Pakyawan toggle, Isang Biyahe multi-stop button
2. **Booking Confirmation**: Fare estimate, ETA, driver details (photo, plate, LGU badge), payment method selector
3. **Active Trip**: Live map with driver location, "Share Trip" & "SOS" buttons, trip details, driver contact
4. **Payment/Receipt**: Fare breakdown (base + distance + surge + booking fee), Pakyawan split if applicable, receipt download
5. **History**: List of past rides with ratings, receipts, rebook option

### Driver App
1. **Dashboard**: Online/offline toggle, earnings summary, accreditation status badge
2. **Ride Request**: Incoming request card with pickup/dropoff, fare, passenger rating, accept/decline buttons (15s timeout)
3. **Active Trip**: Navigation to pickup, start/end trip buttons, passenger contact
4. **Earnings**: Daily/weekly/monthly breakdown, payout request, payout history
5. **Profile**: Vehicle info, accreditation badge, documents upload

---

## Development Workflow

```bash
# Feature branch workflow
git checkout -b feature/1-auth
# ... implement backend auth
git commit -m "feat(auth): implement JWT auth with OTP verification"
# ... implement frontend auth
git commit -m "feat(frontend): login/register pages with OTP flow"
# ... write tests
git commit -m "test(auth): add unit and E2E tests for auth flow"
git push origin feature/1-auth
# Create PR, review, merge to main

# Repeat for each feature
```

---

## Deployment Checklist

- [ ] Environment variables configured (`.env.production`)
- [ ] SSL certificates (Let's Encrypt)
- [ ] MySQL production tuning
- [ ] Redis for channels/caching
- [ ] Static/media file serving (nginx + CDN)
- [ ] Google Maps API restrictions (referrer, quota)
- [ ] Payment gateway webhook endpoints
- [ ] Monitoring (Sentry, Prometheus/Grafana)
- [ ] Backup strategy (daily DB, weekly full)
- [ ] CI/CD pipeline (GitHub Actions)

---

## Next Steps

**Features #1–#9 are complete and verified:**

- [x] Feature #1: Core Infrastructure & Authentication
- [x] Feature #2: Driver Onboarding & Accreditation
- [x] Feature #3: Ride Booking & Matching
- [x] Feature #4: Trip Execution & Tracking (WebSocket, SOS Bantay, RideTrackingMap)
- [x] Feature #5: Pakyawan Share-Ride
- [x] Feature #6: Payment & Wallet
- [x] Feature #7: Passenger Dashboard
- [x] Feature #8: Bagyo Mode & Surge Pricing (surge CRUD API, dynamic fare multipliers; LGU/PAGASA advisory integration complete)
- [x] Feature #9: Ratings, History & Admin (bidirectional ratings, ride history, admin dashboard)

**All features complete.** No remaining work items.
