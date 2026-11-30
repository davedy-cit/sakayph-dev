# Sakay.ph - Ride-Hailing Platform

A Philippines-focused ride-hailing platform inspired by Uber/Grab but tailored for local transportation modes (tricycle, jeepney, UV Express, habal-habal, e-trike, car).

## Key Features

- **Isang Biyahe**: Multi-leg trip chains (e.g., tricycle → UV Express → e-trike) with single fare/receipt
- **Pakyawan**: Formalized share-ride matching with automatic fare splitting
- **Sertipikadong Manong**: LGU/barangay driver accreditation with visible badges
- **Bagyo Mode**: Weather/LGU-declared surge pricing during typhoons
- **SOS Bantay**: Emergency alert system with trusted contacts

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | Django 5.x, Django REST Framework |
| Database | MySQL 8.0+ |
| Frontend | React 18+ with Vite, Tailwind CSS |
| Maps | Google Maps JavaScript API |
| Auth | JWT (djangorestframework-simplejwt) |
| Real-time | Django Channels + Redis |
| Payments | GCash/Maya API integration |
| Deployment | Docker, Docker Compose |
| Testing | pytest, factory_boy, Playwright (E2E) |

## Project Structure

```
ride-hailing/
├── .github/workflows/       # CI/CD pipelines
├── backend/                 # Django backend
│   ├── sakayph/            # Django project settings
│   ├── core/               # Shared utilities (SOLID base classes)
│   ├── accounts/           # Authentication & user profiles
│   ├── rides/              # Ride booking, tracking, matching
│   ├── drivers/            # Driver & vehicle management
│   ├── payments/           # Wallet, payments, payouts
│   ├── safety/             # SOS, trusted contacts, tracking
│   ├── analytics/          # Ratings, surge pricing, reports
│   ├── tests/              # Backend tests
│   ├── manage.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── docker-compose.yml
├── frontend/               # React frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Page components
│   │   ├── services/       # API clients
│   │   ├── hooks/          # Custom React hooks
│   │   ├── contexts/       # Auth, WebSocket contexts
│   │   ├── types/          # TypeScript interfaces
│   │   └── utils/          # Helpers
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── Dockerfile
├── docs/
│   ├── architecture/
│   │   ├── uml/            # All UML diagrams
│   │   ├── distance_calculator.md
│   │   ├── database_design.md
│   │   └── api_design.md
│   ├── steps/
│   │   ├── feature-01-auth.md
│   │   └── ... (other features)
│   └── progress/
│       ├── sprint-1.md
│       └── ... (other sprints)
├── PROJECT_PLAN.md         # Comprehensive project plan
├── docker-compose.yml      # Full stack deployment
└── README.md
```

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Google Maps API Key
- GCash/Maya Developer Accounts (for payments)

### Development Setup

```bash
# Clone repository
git clone <repository-url>
cd ride-hailing

# Backend setup
cd backend
cp .env.example .env
# Edit .env with your configuration

# Start all services (MySQL, Redis, Backend, Daphne)
docker-compose up -d

# Run migrations
docker-compose exec backend python manage.py migrate

# Create superuser
docker-compose exec backend python manage.py createsuperuser

# Frontend setup (in new terminal)
cd ../frontend
cp .env.example .env
npm install
npm run dev
```

### Access Points
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:8000
- **API Docs (Swagger)**: http://localhost:8000/api/docs/
- **API Docs (ReDoc)**: http://localhost:8000/api/redoc/
- **Django Admin**: http://localhost:8000/admin/

## API Endpoints

### Authentication
```
POST   /api/v1/auth/register/           # Register new user
POST   /api/v1/auth/login/              # Login (returns OTP challenge)
POST   /api/v1/auth/otp/request/        # Request OTP
POST   /api/v1/auth/otp/verify/         # Verify OTP (returns JWT)
POST   /api/v1/auth/logout/             # Logout (blacklist token)
GET    /api/v1/auth/profile/me/         # Current user profile
PATCH  /api/v1/auth/profile/user/       # Update profile
POST   /api/v1/auth/profile/change_password/
```

### Passenger
```
POST   /api/v1/passenger/book/                    # Book ride
POST   /api/v1/passenger/book/trip-chain/         # Book multi-leg trip
POST   /api/v1/passenger/book/estimate/           # Fare estimate
GET    /api/v1/passenger/modes/                   # Available ride modes
GET    /api/v1/passenger/rides/                   # Ride history
GET    /api/v1/passenger/rides/{id}/              # Ride details
POST   /api/v1/passenger/rides/{id}/cancel/       # Cancel ride
POST   /api/v1/passenger/rides/{id}/rate/         # Rate ride
GET    /api/v1/passenger/rides/{id}/track/        # Track ride
POST   /api/v1/passenger/rides/{id}/share/        # Share trip
POST   /api/v1/passenger/rides/{id}/sos/          # Trigger SOS
GET    /api/v1/passenger/history/                 # Ride history
GET    /api/v1/passenger/history/{id}/receipt/    # Receipt
```

### Driver
```
POST   /api/v1/driver/register/                   # Register as driver
PUT    /api/v1/driver/vehicle/                    # Update vehicle
POST   /api/v1/driver/go-online/                  # Go online
POST   /api/v1/driver/go-offline/                 # Go offline
POST   /api/v1/driver/location/                   # Update location
GET    /api/v1/driver/requests/                   # Incoming requests
POST   /api/v1/driver/requests/{id}/accept/       # Accept ride
POST   /api/v1/driver/requests/{id}/decline/      # Decline ride
GET    /api/v1/driver/rides/                      # Active rides
POST   /api/v1/driver/rides/{id}/start/           # Start ride
POST   /api/v1/driver/rides/{id}/end/             # End ride
GET    /api/v1/driver/earnings/                   # Earnings summary
POST   /api/v1/driver/earnings/payout/            # Request payout
```

### Payments
```
POST   /api/v1/payments/process/                  # Process payment
GET    /api/v1/wallet/balance/                    # Wallet balance
POST   /api/v1/wallet/topup/                      # Top up wallet
GET    /api/v1/payments/{id}/receipt/             # Get receipt
```

### Safety
```
POST   /api/v1/safety/sos/                        # Trigger SOS
GET    /api/v1/safety/contacts/                   # Trusted contacts
POST   /api/v1/safety/contacts/                   # Add contact
DELETE /api/v1/safety/contacts/{id}/              # Remove contact
```

## Database Schema

The complete EER diagram is in `docs/architecture/uml/eer_development.puml`.

Key entities:
- **USER** (supertype) → **PASSENGER**, **DRIVER** (subtypes)
- **RIDE** → **RIDE_LEG** (weak entity for multi-leg trips)
- **VEHICLE**, **ACCREDITATION**, **LGU_UNIT**
- **WALLET**, **PAYMENT**, **RECEIPT**, **DRIVER_PAYOUT**
- **PAKYAWAN_GROUP**, **FARE_SHARE** (share-ride)
- **SOS_ALERT**, **TRUSTED_CONTACT**, **TRIP_TRACKING**

## UML Diagrams

All diagrams are in `docs/architecture/uml/`:

| Diagram | Files |
|---------|-------|
| Use Case | `usecase_development.puml`, `usecase_overview.puml` |
| Sequence | `sequence_development.puml`, `sequence_overview.puml` |
| Activity | `activity_development.puml`, `activity_overview.puml` |
| Class | `class_development.puml`, `class_overview.puml` |
| ER/EER | `eer_development.puml` |

View with PlantUML: https://plantuml.com/editor

## Development Workflow

```bash
# Feature branch workflow
git checkout develop
git pull origin develop
git checkout -b feature/1-auth

# Make changes with atomic commits
git add .
git commit -m "feat(auth): implement JWT auth with OTP verification"

# Push and create PR
git push origin feature/1-auth
# Create PR: feature/1-auth → develop
```

## Testing

```bash
# Backend tests
cd backend
pytest --cov=. --cov-report=html

# Frontend tests
cd frontend
npm run test          # Unit tests
npm run test:e2e      # E2E tests with Playwright

# Full test suite
docker-compose -f docker-compose.test.yml up --abort-on-container-exit
```

## Deployment

```bash
# Build production images
docker-compose -f docker-compose.prod.yml build

# Deploy to Kubernetes
kubectl apply -f k8s/

# Or deploy with Docker Swarm
docker stack deploy -c docker-compose.prod.yml sakayph
```

## Documentation

- **Project Plan**: `PROJECT_PLAN.md`
- **Architecture**: `docs/architecture/`
- **Implementation Steps**: `docs/steps/`
- **Progress Tracking**: `docs/progress/`
- **Git Implementation**: `docs/git_implementation.md`
- **Distance Calculator**: `docs/architecture/distance_calculator.md`

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'feat: add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- Philippines transportation context inspiration
- Open source community for Django, React, and all dependencies
- Google Maps Platform for mapping services