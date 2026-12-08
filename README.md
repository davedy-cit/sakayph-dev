# Sakay.ph

> **Student capstone project** — a web-based ride-hailing project for learning and demonstrating Object-Oriented Software Design (OOSD), UML modeling, REST API development, relational database design, and full-stack integration.

Sakayph is inspired by services such as Uber, Grab, and Angkas. It is an academic project, not an affiliation with those services. The project focuses on the end-to-end ride lifecycle, role-based access, driver and vehicle administration, and payment records. Live maps, production payment processing, and real-time tracking are optional enhancements, not assumed to exist in the initial build.

## Table of Contents

- [Project Overview](#project-overview)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Getting Started (Setup & Execution)](#getting-started-setup--execution)
- [Database E-ERD and UML Diagrams](#database-e-erd-and-uml-diagrams)
- [Database Design Summary](#database-design-summary)
- [Testing Strategy](#testing-strategy)
- [Future Security Considerations](#future-security-considerations)
- [Future Enhancements](#future-enhancements)
- [Project Status and Academic Use](#project-status-and-academic-use)

---

## Project Overview

### 1. Project Title

**Sakay.ph** — Sakayph Ride-Hailing App

### 2. Project Description

Sakay.ph is a Philippines-focused ride-hailing platform inspired by Uber, Grab, and Angkas but tailored for local transportation modes such as tricycle, jeepney, UV Express, habal-habal, e-trike, and car. It is built as a student capstone project for the CCS670 Object-Oriented Software Development course, demonstrating full-stack integration from relational database design through REST API development to a React-based frontend.

The platform supports the complete ride lifecycle — from booking and driver matching to ride execution, tracking, cancellation, rating, and emergency SOS alerts. Role-based access separates passengers, drivers, LGU officers, and administrators, each with dedicated views and capabilities.

### 3. Problem Being Addressed

Ride-hailing services in the Philippines must account for local transportation modes, regulatory driver accreditation (LGU-level), and varied connectivity conditions. Many global platforms do not natively support tricycle or jeepney dispatch, nor do they integrate LGU driver accreditation workflows. Sakay.ph addresses these gaps by modeling local modes as first-class ride types, embedding driver accreditation into the onboarding flow, and providing role-specific dashboards for passengers, drivers, and LGU officers.

### 4. Target Users / Stakeholders

| Stakeholder | Role | Key Responsibilities |
|-------------|------|---------------------|
| **Passenger** | Rider | Book rides, select ride modes, view fare estimates, track rides, rate drivers, cancel rides, trigger SOS alerts |
| **Driver** | Service provider | Go online/offline, accept or decline ride requests, start/end/complete rides, update location, manage vehicle and accreditation |
| **LGUOfficer** | Regulator | Review and approve driver accreditation applications, manage LGU units and driver badges |
| **Administrator** | System operator | Manage users, monitor rides, configure surge periods, view reports and analytics |

### 5. Objectives

- Demonstrate object-oriented design principles (SOLID, dependency inversion, interface segregation) across backend services.
- Implement a normalized relational database (MySQL) with Django ORM models and migrations.
- Build a REST API with Django REST Framework and JWT authentication.
- Deliver real-time ride tracking via Django Channels/WebSockets.
- Create a responsive React + TypeScript frontend with Vite.
- Validate functionality with unit, integration, and E2E tests.
- Produce UML diagrams (use case, class, sequence, activity) and an E-ERD for academic documentation.

### 6. Key Features

#### Passenger
- Register and authenticate via JWT (login, OTP verification)
- View available ride modes (tricycle, jeepney, UV Express, habal-habal, e-trike, car)
- Book rides with pickup and dropoff locations
- Receive fare estimates before booking
- Track assigned driver in real time
- Cancel rides and provide cancellation reasons
- Rate completed rides
- Trigger SOS emergency alerts with trusted contacts

#### Driver
- Register as a driver and submit vehicle details
- Complete LGU accreditation workflow
- Go online/offline to receive ride requests
- Accept or decline incoming ride requests (validated against vehicle type)
- Start, update location during, and complete rides
- View earnings summary and ride history
- Manage vehicle information and accreditation badge

#### LGUOfficer
- View pending driver accreditation applications
- Approve or reject driver accreditation
- Manage LGU units and driver badges
- Access LGU officer dashboard

#### Administrator
- Manage system users and roles
- Monitor ride statuses and system activity
- Configure surge periods and fare rules
- View analytics and reports

#### System-wide
- JWT-based authentication with refresh tokens
- Role-based access control on API endpoints
- WebSocket-based real-time ride status broadcasting
- SOS alert broadcasting to trusted contacts and safety team
- Fare calculation with base fare, distance rate, surge multiplier, and booking fee
- Multi-leg trip support (Isang Biyahe) foundation

**Project boundary:** The initial build covers booking, driver matching, ride execution, tracking, SOS alerts, and accreditation. Live production maps (Google Maps), real e-wallet payment processing, and mobile native clients are future enhancements, not part of the initial scope.

---

## Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Backend | Django 5.x, Django REST Framework | REST API, ORM, business logic |
| Database | MySQL 8.0+ | Relational data storage |
| Real-time | Django Channels + Redis / Daphne | WebSocket ride tracking |
| Auth | djangorestframework-simplejwt (JWT) | Authentication and authorization |
| Frontend | React 18 + TypeScript + Vite | SPA UI |
| Styling | Tailwind CSS | Component styling |
| Maps | OpenStreetMap / Leaflet | Map rendering (optional future: Google Maps) |
| Routing/Geocoding | OSRM + Nominatim (OpenStreetMap) | Distance and ETA estimation |
| Testing | pytest, Vitest, Playwright | Backend unit tests, frontend component tests, E2E |
| Containerization | Docker, Docker Compose | Deployment packaging |

| Optional future APIs | Google Maps API, browser Geolocation API | Mapping, geocoding, and location acquisition with consent |

---

## Project Structure

```
ride-hailing/
├── backend/
│   ├── sakayph/           # Django project settings, ASGI/WSGI, URLs
│   ├── core/              # Shared services, exceptions, permissions, base models
│   ├── accounts/          # User auth, profiles, OTP, signals
│   ├── drivers/           # Driver, Vehicle, Accreditation models and views
│   ├── rides/             # Ride, RideLeg, Location, RideMode, matching, views, consumers
│   ├── payments/          # Wallet, Payment, Payout, Receipt models
│   ├── safety/            # SOS Alert, TrustedContact models and views
│   ├── analytics/         # Ratings, Reports, SurgePeriod models
│   ├── manage.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── docker-compose.yml
├── frontend/
│   ├── src/
│   │   ├── components/    # Reusable UI components (Badge, Button, Card, Modal, etc.)
│   │   ├── pages/         # Page components (Login, Register, Dashboards, Tracking, SOS, etc.)
│   │   ├── services/      # API clients (api, maps, rideApi, safetyApi)
│   │   ├── hooks/         # Custom React hooks
│   │   ├── contexts/      # AuthContext, ToastContext
│   │   ├── types/         # TypeScript interfaces (User, Ride, Vehicle, etc.)
│   │   └── utils/         # Helpers
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── playwright.config.ts
│   └── Dockerfile
├── docs/
│   ├── architecture/      # distance_calculator.md, osm_implementation.md, github_repo_analysis.md
│   ├── progress/          # sprint-1.md
│   ├── steps/             # feature-01-auth.md, feature-02-driver-onboarding.md, feature-03-ride-booking.md, feature-04-trip-execution.md, feature-05-pakyawan-share-ride.md, github-setup.md
│   ├── ERROR_LOG.md
│   └── git_implementation.md
├── uml/                   # UML diagrams (use case, class, sequence, activity, ER/EER)
├── docker-compose.yml
├── PROJECT_PLAN.md
└── README.md
```

---

## Getting Started (Setup & Execution Instructions)

### Prerequisites

| Requirement | Version |
|-------------|---------|
| Python | 3.11+ |
| MySQL | 8.0+ |
| Node.js | 18+ |
| npm | Bundled with Node |
| Docker & Docker Compose | Optional (for containerized deployment) |
| Google Maps API Key | Optional (only for production Google Maps integration) |

### Clone the Repository

```bash
git clone https://github.com/davedy-cit/sakayph-dev.git
cd sakayph-dev
```

### Backend Setup

```bash
# 1. Navigate to backend
cd backend

# 2. Create virtual environment
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment variables
cp .env.example .env
# Edit .env with your MySQL credentials, secret key, etc.

# 5. Run migrations
python manage.py makemigrations
python manage.py migrate

# 6. Create superuser (for admin access)
python manage.py createsuperuser

# 7. Run development server
python manage.py runserver 127.0.0.1:8000
```

### Database Setup

The project uses MySQL. Ensure MySQL 8.0+ is running and create a database:

```sql
CREATE DATABASE sakayph CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Then update `.env` with your database credentials:

```
DB_NAME=sakayph
DB_USER=your_username
DB_PASSWORD=your_password
DB_HOST=127.0.0.1
DB_PORT=3306
```

### Frontend Setup

```bash
# 1. Navigate to frontend
cd ../frontend

# 2. Install dependencies
npm install

# 3. Run development server
npm run dev
```

The frontend will be available at `http://localhost:5173` by default.

### Environment Variables

Backend (`.env`):
- `SECRET_KEY` — Django secret key
- `DEBUG` — True/False
- `ALLOWED_HOSTS` — Comma-separated list
- `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` — MySQL credentials
- `REDIS_URL` — Redis connection for Channels (e.g., `redis://localhost:6379/0`)
- `JWT_SECRET_KEY` — JWT signing key
- `GOOGLE_MAPS_API_KEY` — Optional, for Google Maps integration

### Setup / Execution Checklist

- [ ] Python 3.11+ installed
- [ ] MySQL 8.0+ running with `sakayph` database created
- [ ] Node.js 18+ and npm installed
- [ ] Backend virtual environment created and activated
- [ ] Backend dependencies installed (`pip install -r requirements.txt`)
- [ ] Frontend dependencies installed (`npm install`)
- [ ] Backend migrations applied (`python manage.py migrate`)
- [ ] Backend superuser created (`python manage.py createsuperuser`)
- [ ] Backend server running (`python manage.py runserver`)
- [ ] Frontend dev server running (`npm run dev`)
- [ ] WebSocket/Redis running for real-time tracking (optional but recommended)

---

## Database E-ERD and UML Diagrams

UML diagrams and the E-ERD are located in the `uml/` directory:

| Diagram | File | Description |
|---------|------|-------------|
| Use Case Diagram | `uml/usecase_development.puml` | Actor interactions with the system |
| Use Case Overview | `uml/usecase_overview.puml` | High-level use case summary |
| Sequence Diagram | `uml/sequence_development.puml` | Message flow between components |
| Sequence Overview | `uml/sequence_overview.puml` | High-level sequence summary |
| Activity Diagram | `uml/activity_development.puml` | Workflow modeling |
| Activity Overview | `uml/activity_overview.puml` | High-level activity summary |
| Class Diagram | `uml/class_development.puml` | Object model and relationships |
| Class Overview | `uml/class_overview.puml` | High-level class summary |
| ER/EER Diagram | `uml/eer_development.puml` | Crow's Foot database schema |

Refer to the `docs/` folder for detailed implementation documentation:

| Document | Path | Description |
|----------|------|-------------|
| Distance Calculator | `docs/architecture/distance_calculator.md` | Distance and fare calculation logic |
| OSM Implementation | `docs/architecture/osm_implementation.md` | OpenStreetMap integration notes |
| GitHub Repo Analysis | `docs/architecture/github_repo_analysis.md` | Repository structure analysis |
| Git Implementation | `docs/git_implementation.md` | Git workflow and branching strategy |
| Sprint 1 Progress | `docs/progress/sprint-1.md` | Sprint 1 tracking |
| Feature #1 Auth | `docs/steps/feature-01-auth.md` | Authentication implementation steps |
| Feature #2 Driver Onboarding | `docs/steps/feature-02-driver-onboarding.md` | Driver accreditation steps |
| Feature #3 Ride Booking | `docs/steps/feature-03-ride-booking.md` | Ride booking implementation |
| Feature #4 Trip Execution | `docs/steps/feature-04-trip-execution.md` | Trip execution and tracking |
| Feature #5 Pakyawan Share-Ride | `docs/steps/feature-05-pakyawan-share-ride.md` | Pakyawan group matching, fare splitting, group status management |
| GitHub Setup | `docs/steps/github-setup.md` | GitHub repository setup |
| Error Log | `docs/ERROR_LOG.md` | Known issues and error tracking |

### Crow's Foot ERD
The Crow's Foot ERD is captured in `uml/eer_development.puml` (PlantUML). Render it with any PlantUML-compatible viewer to see entity relationships, cardinality, and constraints.

### Use Case Diagram
Located at `uml/usecase_development.puml`. Shows Passenger, Driver, LGUOfficer, and Administrator actors with their respective use cases.

### Class Diagram
Located at `uml/class_development.puml`. Shows User, Passenger, Driver, Ride, RideLeg, Location, RideMode, Vehicle, Accreditation, SOSAlert, TrustedContact, Payment, and related entities.

### Sequence Diagram
Located at `uml/sequence_development.puml`. Covers key flows: ride booking, driver matching, ride acceptance, WebSocket location updates, and SOS alert triggering.

### Activity Diagram
Located at `uml/activity_development.puml`. Models end-to-end workflows such as ride request → driver match → ride start → ride end → rating.

---

## Database Design Summary

### Main Entities

| Entity | Description |
|--------|-------------|
| **User** | Base user account (extends Django's custom user model) with role (passenger, driver, lgu_officer, admin) |
| **Passenger** | Passenger profile linked to User |
| **Driver** | Driver profile linked to User, with accreditation status and rating |
| **Vehicle** | Driver vehicle with plate number, type (tricycle, jeepney, etc.), brand, model, color, year, seat capacity, status |
| **DriverAccreditation** | LGU accreditation record with badge number, LGU unit, verification status |
| **RideMode** | Available ride types (tricycle, jeepney, UV Express, habal-habal, e-trike, car) with base fare, per-km rate, booking fee |
| **Location** | Geographic point with street, barangay, city, province, latitude, longitude |
| **Ride** | Ride request with passenger, driver, mode, pickup/dropoff locations, status, fare estimate |
| **RideLeg** | Multi-leg trip segment (Isang Biyahe support) |
| **PakyawanGroup** | Shared ride group for fare splitting |
| **SOSAlert** | Emergency alert with location, ride reference, status, trusted contacts |
| **TrustedContact** | Passenger emergency contact for SOS notifications |
| **Payment** | Payment transaction records |
| **Wallet** | User wallet balance for cashless payments |

### Relationships

- **User → Passenger / Driver**: One-to-one specialization (disjoint and total)
- **User → Vehicle**: One-to-many (a driver can register multiple vehicles)
- **RideMode → Ride**: One-to-many (many rides can use the same mode)
- **Location → Ride**: One-to-many for pickup and dropoff (two FKs)
- **User → Ride**: One-to-many as passenger and as driver
- **Ride → RideLeg**: One-to-many identifying relationship (weak entity)
- **Ride → PakyawanGroup**: Many-to-one (shared rides)
- **User → SOSAlert**: One-to-many (triggerer)
- **User → TrustedContact**: One-to-many
- **Ride → SOSAlert**: One-to-one (optional linkage)

### Crow's-Foot Notation

The E-ERD uses Crow's Foot notation to express:
- **1:1** — User to Passenger/Driver profiles
- **1:N** — User to rides, Driver to vehicles, Ride to legs
- **N:M** — Resolved via associative entities (e.g., FareShare between Payment and Passenger)

### Normalization and Integrity

- All tables are in at least 3NF.
- Foreign keys enforce referential integrity with `ON DELETE CASCADE` where appropriate.
- Check constraints validate rating values (1–5), seat capacity, and fare amounts.
- Unique constraints prevent duplicate email/phone and duplicate badge numbers per LGU.
- Django `unique_together` and model `clean()` methods provide application-level validation.

---

## Testing Strategy

### Backend Tests (pytest + pytest-django)
Located in `backend/*/tests.py`. Covers:

- **rides/tests.py** — Ride booking, driver accept/decline/start/end, vehicle type mismatch validation, fare calculation, driver matching service, WebSocket consumer (RideTrackingConsumer), service registry
- **safety/tests.py** — SOS Alert model/API, Trusted Contact model/API (18 tests)
- **accounts/tests.py** — User creation, OTP generation/verification, passenger/driver profile signals (9 pre-existing failures related to `driver_profile` signal — unrelated to current feature work)

Run backend tests:
```bash
cd backend
python -m pytest
```

### Frontend Tests (Vitest)
Located in `frontend/src/**/*.test.tsx`. Covers:

- `FareEstimate.test.tsx` — Fare breakdown rendering
- `RideModeSelector.test.tsx` — Ride mode selection UI
- `RideTrackingMap.test.tsx` — Leaflet map, WebSocket connection, driver position updates, SOS messages
- `SOSButton.test.tsx` — SOS trigger flow, confirmation dialog, geolocation, error handling

Run frontend tests:
```bash
cd frontend
npm run test
```

### E2E Tests (Playwright)
Located in `frontend/e2e/*.spec.ts`. Covers full user journeys including login (all user types), ride booking, driver onboarding, and trip execution flow.

Run E2E tests:
```bash
cd frontend
npx playwright test
```

---

## Future Security Considerations

- **JWT token rotation** and refresh token reuse detection
- **Rate limiting** on authentication endpoints to prevent brute force
- **Input sanitization** for all user-submitted addresses and notes
- **HTTPS enforcement** in production with TLS certificates
- **CORS restrictions** to allowed origins only
- **WebSocket authentication** — verify JWT on connection; reject unauthorized riders/drivers
- **SOS alert rate limiting** to prevent abuse
- **Audit logging** for ride status changes, cancellations, and administrative actions
- **Role-based field masking** — hide driver personal contact details from passengers unless ride is active
- **Payment PCI-DSS compliance** — never store raw card data; use payment provider tokens

---

## Future Enhancements

- **Google Maps Integration:** display maps, geocode pickup/drop-off addresses, and calculate road distance or route-based fare estimates.
- **Real-Time Driver Tracking:** send driver location updates over an appropriately secured real-time channel and show location only to authorized users for an active ride.
- **E-Wallet Payments:** integrate a legitimate payment provider in a test environment first; never store raw card data in Sakayph.
- **Mobile Application:** build a React Native or native mobile client using the same documented REST API.
- **AI-Based Driver Matching:** explore matching based on ETA, distance, driver availability, service eligibility, and fairness only after reliable data and baseline rules exist.
- **Additional improvements:** push notifications, promo codes, accessibility improvements, localization, advanced analytics, and better observability.

---

## Testing Strategy

See the dedicated [Testing Strategy](#testing-strategy) section above for backend unit tests, frontend component tests, and Playwright E2E test coverage.

---

## Project Status and Academic Use

Sakay.ph is a student capstone project for CCS670 Object-Oriented Software Development. Features #1 (Authentication), #2 (Driver Onboarding & Accreditation), #3 (Ride Booking & Matching), #4 (Trip Execution & Tracking) are implemented and verified. Feature #5 (Pakyawan Share-Ride) is planned as the next development phase.

This project is for academic learning purposes and is not affiliated with Uber, Grab, Angkas, or any commercial ride-hailing service.