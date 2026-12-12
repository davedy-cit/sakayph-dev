# Sakay.ph — Fresh OS Install Setup Guide

**Purpose:** Step-by-step instructions to run the Sakay.ph ride-hailing system on a **fresh computer with a fresh operating system install**, from zero to a fully running backend + frontend.

**Audience:** Developers, testers, or instructors setting up the project for the first time on a new machine.

**Scope:** Covers every piece needed to run the system:
- OS prerequisites (Python, MySQL, Node.js, Git, optional Docker)
- Backend (Django + Django REST Framework + Channels + Daphne ASGI)
- Frontend (React + Vite + TypeScript + Leaflet)
- Database creation and migrations
- Seed data (reference data ONLY — no user accounts)
- Feature data fill-in instructions (how to populate data so each feature can be used)
- Verification checklist and troubleshooting

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Clone the Repository](#2-clone-the-repository)
3. [VS Code Setup: Extensions + Terminal Commands](#3-vs-code-setup-extensions--terminal-commands)
4. [Option A: Docker Setup (Recommended)](#4-option-a-docker-setup-recommended)
5. [Option B: Manual Local Setup](#5-option-b-manual-local-setup)
   - [5a. MySQL Database](#5a-mysql-database)
   - [5b. Backend Environment](#5b-backend-environment)
   - [5c. Backend `.env` Configuration](#5c-backend-env-configuration)
   - [5d. Migrations](#5d-migrations)
   - [5e. Seed Data (No Users)](#5e-seed-data-no-users)
   - [5f. Running the Backend](#5f-running-the-backend)
   - [5g. Frontend Setup](#5g-frontend-setup)
   - [5h. Running the Frontend](#5h-running-the-frontend)
6. [Feature Data Fill-In Instructions](#6-feature-data-fill-in-instructions)
7. [Verification Checklist](#7-verification-checklist)
8. [Troubleshooting](#8-troubleshooting)
9. [Known Limitations](#9-known-limitations)

---

## 1. Prerequisites

Install these on your fresh OS before starting. Versions listed are the minimum tested versions.

| Tool | Minimum Version | Download |
|------|----------------|----------|
| Python | 3.11+ | https://www.python.org/downloads/ |
| MySQL Server | 8.0+ (8.4 recommended) | https://dev.mysql.com/downloads/mysql/ |
| Node.js | 18+ | https://nodejs.org/ |
| npm | Bundled with Node.js | (comes with Node.js) |
| Git | 2.x+ | https://git-scm.com/ |
| Docker (optional) | 20.x+ | https://www.docker.com/ |
| Docker Compose (optional) | v2+ | (included with Docker Desktop) |

### Verify installations

Open a terminal and run:

```bash
python --version        # Python 3.11.x or higher
mysql --version         # MySQL 8.0.x or higher
node --version          # v18.x or higher
npm --version           # bundled with Node.js
git --version           # git version 2.x
```

If Docker is available:

```bash
docker --version
docker compose version
```

### Windows-specific notes

- Install Python with the **"Add Python to PATH"** checkbox checked.
- Install MySQL via the MySQL Installer for Windows; remember the **root password** you set.
- During MySQL setup, choose **UTF-8 (utf8mb4)** as the default character set.
- If you use Docker Desktop on Windows, enable WSL 2 backend for best performance.

---

## 2. Clone the Repository

```bash
# Clone the project (adjust the URL to your actual repo)
git clone <repository-url> sakayph
cd sakayph

# Verify you are on the main branch
git branch
# Should show: * main
```

Project structure after cloning:

```
sakayph/
├── backend/              # Django backend
│   ├── sakayph/          # Django project settings
│   ├── accounts/         # Auth, users, driver profiles
│   ├── drivers/          # Vehicles, LGU units, accreditation
│   ├── rides/            # Ride booking, tracking, Pakyawan
│   ├── payments/         # Wallet, payments, receipts
│   ├── analytics/        # Surge, ratings, weather alerts
│   ├── safety/           # SOS alerts
│   ├── core/             # Base models, OSM services, fare calc
│   ├── maps/             # Maps API views
│   ├── setup_test_data.py           # Original seed data (INCLUDES users)
│   ├── setup_test_data_no_users.py  # NEW: seed data EXCLUDING users (created by this guide)
│   ├── requirements.txt
│   ├── .env.example
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── manage.py
├── frontend/             # React + Vite frontend
│   ├── src/
│   ├── package.json
│   ├── vite.config.ts
│   └── ...
├── docs/                 # Documentation
│   ├── setup/            # This guide lives here
│   ├── steps/            # Per-feature implementation docs
│   └── architecture/     # OSM, distance calc docs
├── README.md
├── ERROR_LOG.md
└── file_creation_report.md
```

---

## 3. VS Code Setup: Extensions + Terminal Commands

This section lists the VS Code extensions to install and the terminal commands to run inside VS Code's integrated terminal to set up and run the Sakay.ph project.

### 3.1 Recommended VS Code Extensions

Open VS Code, go to the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`), and install these:

| Extension | Publisher | Purpose |
|-----------|-----------|---------|
| Python | Microsoft | Python language support, debugging, IntelliSense for Django backend |
| Pylance | Microsoft | Fast type checking and IntelliSense for Python |
| Django | Baptiste Darthenay | Django template support, snippets, and navigation |
| TypeScript and JavaScript Language Features | Microsoft | Built-in TS/JS support for the React frontend |
| ESLint | Microsoft | Linting for TypeScript/JavaScript files |
| Prettier - Code formatter | Prettier | Code formatting for TS/JS, JSON, Python |
| Tailwind CSS IntelliSense | Tailwind Labs | Autocomplete and preview for Tailwind classes |
| React Native Tools | Microsoft | React debugging support |
| Docker | Microsoft | Dockerfile and docker-compose.yml authoring, container management |
| GitLens — Git supercharged | Eric Amaranth | Git blame, history, and change visualization in-editor |
| Thunder Client | Ranga Vadhineni | Lightweight API client for testing Django REST endpoints |
| Better Comments | Aaron Bond | Visual highlighting of TODO, FIXME, WARNING comments |

To install all extensions quickly, open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`), type **"Extensions: Install Extensions"**, and paste the extension IDs:

```
ms-python.python
ms-python.vscode-pylance
batisteo.vscode-django
dbaeumer.vscode-eslint
esbenp.prettier-vscode
tailwindlabs.tailwindcss-intellisense
ms-vscode.vscode-react-native
ms-azuretools.vscode-docker
gitlens.gitlens
rangav.vscode-thunder-client
```

### 3.2 VS Code Settings (Recommended)

Create or edit `.vscode/settings.json` in the project root:

```json
{
  "python.defaultInterpreterPath": "./backend/venv/bin/python",
  "python.terminal.activateEnvironmentInCurrentTerminal": true,
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "[python]": {
    "editor.defaultFormatter": "ms-python.black-formatter"
  },
  "files.associations": {
    "*.html": "django-html",
    "*.css": "tailwindcss"
  },
  "emmet.includeLanguages": {
    "django-html": "html"
  }
}
```

Also create `.vscode/extensions.json` to recommend extensions to teammates:

```json
{
  "recommendations": [
    "ms-python.python",
    "ms-python.vscode-pylance",
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "tailwindlabs.tailwindcss-intellisense",
    "ms-azuretools.vscode-docker",
    "gitlens.gitlens",
    "rangav.vscode-thunder-client"
  ]
}
```

### 3.3 VS Code Terminal Commands

Open VS Code's integrated terminal (`Ctrl+` ` / `Ctrl+Shift+`) and run the following commands in order.

#### Step 1 — Clone the repository (if not already cloned)

```bash
# In the VS Code terminal
git clone <repository-url> sakayph
cd sakayfl
```

> **Tip:** Use VS Code's **File → Open Folder** to open the `sakayph` project folder in the workspace.

#### Step 2 — Backend setup (manual, non-Docker)

```bash
# Navigate to backend
cd backend

# Create and activate Python virtual environment
# Windows (PowerShell):
python -m venv venv
venv\Scripts\Activate.ps1

# macOS/Linux:
# python -m venv venv
# source venv/bin/activate

# Upgrade pip and install dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# Copy and edit environment configuration
cp .env.example .env
# Then open .env in VS Code editor and set DB_PASSWORD, DJANGO_SECRET_KEY, etc.

# Create the MySQL database first (see section 5a), then run migrations
python manage.py migrate

# Run system check
python manage.py check

# Load reference seed data (no users)
python setup_test_data_no_users.py

# Start Daphne ASGI server (handles HTTP + WebSocket on port 8000)
daphne -b 0.0.0.0 -p 8000 sakayph.asgi:application
```

> **Note:** Keep this terminal running. Open a **new terminal tab** (`Ctrl+Shift+5`) for the frontend.

#### Step 3 — Frontend setup

```bash
# Navigate to frontend (new terminal tab)
cd frontend

# Install Node.js dependencies
npm install

# Start Vite dev server on port 5173
npm run dev
```

The frontend will be available at `http://localhost:5173`. It proxies `/api` and `/ws` to `http://localhost:8000`.

#### Step 4 — Verify everything works

In the VS Code terminal or a browser, check:

```bash
# Backend API health check
curl http://localhost:8000/api/v1/rides/modes/

# Frontend should load at http://localhost:5173 (open in browser)
```

### 3.4 VS Code Debug Configurations (Optional)

Create `.vscode/launch.json` for debugging the Django backend:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Python: Django",
      "type": "debugpy",
      "request": "launch",
      "program": "${workspaceFolder}/backend/manage.py",
      "args": ["runserver", "8000"],
      "django": true,
      "jinja": true,
      "console": "integratedTerminal"
    }
  ]
}
```

> **Note:** For WebSocket development, use Daphne instead of `runserver` (see section 5f). The debug configuration above uses `runserver` which does **not** support WebSocket upgrades. For WebSocket debugging, run Daphne from the terminal instead.

### 3.5 VS Code Terminal Commands — Docker Setup

Open the VS Code integrated terminal (`Ctrl+` backtick or `Terminal → New Terminal`) and run the Docker commands below.

**Start all services (backend, frontend, MySQL, Redis, Daphne, Celery):**

```bash
cd backend
docker compose up -d
```

**Run database migrations:**

```bash
docker compose exec backend python manage.py migrate
```

**Load seed data (reference data only, no users):**

```bash
docker compose exec backend python setup_test_data_no_users.py
```

**Set up the frontend:**

```bash
cd ../frontend
npm install
npm run dev
```

The frontend will be available at `http://localhost:5173` and proxies `/api` and `/ws` to the backend on port 8000.

**Stop Docker services:**

```bash
docker compose down
```

Add `-v` to also remove database volumes (wipes all data):

```bash
docker compose down -v
```

> **Tip:** You can run these commands directly in VS Code's integrated terminal without leaving the editor. Use `Ctrl+Shift+5` to open a new terminal tab if you need to run backend and frontend commands side by side.

---

## 4. Option A: Docker Setup (Recommended)

Docker Compose provisions MySQL, Redis, the Django backend (gunicorn), Daphne (WebSocket/ASGI), Celery worker, and Celery Beat in one command.

### 4.1 Create the backend `.env` file

```bash
cd backend
cp .env.example .env
```

Edit `.env` and set at minimum:

```env
DJANGO_SECRET_KEY=change-me-to-a-random-secret
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0

DB_NAME=sakayph
DB_USER=sakayph
DB_PASSWORD=sakayph123
DB_HOST=mysql
DB_PORT=3306

REDIS_HOST=redis
REDIS_PORT=6379

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

FRONTEND_URL=http://localhost:5173
```

Save and close the file.

### 4.2 Start all services

```bash
cd backend
docker compose up -d
```

This starts:
- `sakayph-mysql` — MySQL 8.4 on host port 3307 (mapped to container 3306)
- `sakayph-redis` — Redis 7 on host port 6379
- `sakayph-backend` — Django gunicorn on host port 8000
- `sakayph-daphne` — Daphne ASGI on host port 8001 (WebSocket)
- `sakayph-celery` — Celery worker
- `sakayph-celery-beat` — Celery Beat scheduler

### 4.3 Run migrations inside the backend container

```bash
docker compose exec backend python manage.py migrate
```

### 4.4 Load seed data (no users)

```bash
docker compose exec backend python setup_test_data_no_users.py
```

### 4.5 Set up the frontend

```bash
cd ../frontend
npm install
```

### 4.6 Start the frontend

```bash
npm run dev
```

The frontend will be at `http://localhost:5173`. It proxies `/api` and `/ws` to `http://localhost:8000` where the backend runs.

### 4.7 Verify

- Backend API: `http://localhost:8000/api/v1/rides/modes/` should return ride modes
- Frontend: `http://localhost:5173` should load the login page
- WebSocket: Real-time ride tracking works via Daphne on port 8001 (proxied through Vite on 5173)

### 4.8 Stop Docker services

```bash
docker compose down
```

Add `-v` to also remove database volumes (wipes all data):

```bash
docker compose down -v
```

---

## 5. Option B: Manual Local Setup

Follow this section if you are **not** using Docker. You will install and run everything directly on your host OS.

### 5a. MySQL Database

#### Install MySQL

- **Windows:** Download MySQL Installer from https://dev.mysql.com/downloads/windows/installer/ and install MySQL Server 8.0+.
- **macOS:** `brew install mysql@8.4` then `brew services start mysql@8.4`
- **Linux (Ubuntu/Debian):** `sudo apt-get install mysql-server-8.0`

#### Create the database and user

Log into MySQL as root:

```bash
mysql -u root -p
```

Then run:

```sql
CREATE DATABASE IF NOT EXISTS sakayph CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'sakayph'@'localhost' IDENTIFIED BY 'sakayph123';
GRANT ALL PRIVILEGES ON sakayph.* TO 'sakayph'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

If you prefer to connect as `root` with no password (some local dev setups), adjust `.env` accordingly.

### 5b. Backend Environment

```bash
cd backend

# Create a Python virtual environment
python -m venv venv

# Activate it
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Upgrade pip
python -m pip install --upgrade pip

# Install Python dependencies
pip install -r requirements.txt
```

`requirements.txt` includes: Django 5.x, djangorestframework, djangorestframework-simplejwt, django-filter, mysqlclient, channels, daphne, drf-spectacular, phonenumber-field, pyotp, qrcode, whitenoise, and more.

### 5c. Backend `.env` Configuration

```bash
cp .env.example .env
```

Edit `backend/.env` with a text editor. Required minimum changes:

```env
# Django Settings
DJANGO_SECRET_KEY=<generate a random 50+ character string>
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0

# Database (MySQL) — match what you created in step 4a
DB_NAME=sakayph
DB_USER=sakayph
DB_PASSWORD=sakayph123
DB_HOST=localhost
DB_PORT=3306

# Redis (for Channels/WebSocket and caching)
REDIS_HOST=localhost
REDIS_PORT=6379

# CORS — must include the frontend dev server origin
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# Frontend URL (used for badge verification links)
FRONTEND_URL=http://localhost:5173

# Google Maps API (optional — OSM/OSRM is used by default, no key needed)
GOOGLE_MAPS_API_KEY=

# Payment Gateways (optional for dev — wallet top-up uses mock modes)
GCASH_MERCHANT_ID=
GCASH_MERCHANT_SECRET=
MAYA_MERCHANT_ID=
MAYA_MERCHANT_SECRET=

# Email (for production)
EMAIL_HOST=
EMAIL_PORT=
EMAIL_HOST_USER=
EMAIL_HOST_PASSWORD=
EMAIL_USE_TLS=
```

**Important:** The `DJANGO_SECRET_KEY` must be changed from the example value before any production use. For local development, any long random string works.

### 5d. Migrations

With the virtual environment activated:

```bash
cd backend
python manage.py makemigrations   # only if you changed models; skip on fresh clone
python manage.py migrate          # apply all migrations to MySQL
```

Verify migrations applied:

```bash
python manage.py showmigrations   # should show [X] for all migrations
```

Run the system check:

```bash
python manage.py check
# Should report: System check identified no issues (0 silenced).
```

### 5e. Seed Data (No Users)

The project includes `backend/setup_test_data.py` which **includes users** (admin, passenger, driver). Per your requirement, we have created a new seed script that **excludes all users**:

**File:** `backend/setup_test_data_no_users.py` (new file, see section below for contents)

This script creates only reference data:
- Ride modes (tricycle, jeepney, UV Express, habal-habal, e-trike, car)
- Surge periods
- Locations (Philippine cities/barangays)
- LGU units (for driver accreditation jurisdiction)
- PAGASA weather alerts
- Auto-surge triggers

Run it with the virtual environment activated:

```bash
cd backend
python setup_test_data_no_users.py
```

Expected output (sample):

```
Setting up reference test data (no user accounts)...

Created ride mode: Tricycle
Created ride mode: Jeepney
Created ride mode: UV Express
Created ride mode: Habal-habal
Created ride mode: E-Trike
Created ride mode: Car
Created 6 ride modes total.

Created surge period: Typhoon Surge - Metro Manila
Created surge period: Holiday Demand Surge
Created 2 surge periods total.

Created location: Quezon City Hall, Central, Quezon City, Metro Manila
...
Created 12 locations total.

Created LGU unit: MM-MNL-001 - Manila
...
Created 8 LGU units total.

Created weather alert: Typhoon - Critical - Typhoon Carina - Severe Weather Warning
Created weather alert: Heavy Rain - Warning - Heavy Rainfall Advisory - Metro Manila
Created 2 weather alerts total.

Created auto-surge trigger: Typhoon Auto-Surge
Created auto-surge trigger: Heavy Rain Auto-Surge
Created 2 auto-surge triggers total.

Reference data setup complete!
```

This script uses `update_or_create()` so it is safe to re-run multiple times without creating duplicates.

### 5f. Running the Backend

The backend needs **two server processes** for full functionality (HTTP + WebSocket):

#### Terminal 1 — Django HTTP server (or Daphne for both)

For development, use **Daphne** (ASGI) on port 8000 so it handles both HTTP and WebSocket:

```bash
cd backend
# With virtual environment activated
daphne -b 0.0.0.0 -p 8000 sakayph.asgi:application
```

Daphne serves HTTP on port 8000 and upgrades WebSocket connections on `ws://localhost:8000/ws/ride/{rideId}/`.

> **Note:** Do NOT use `python manage.py runserver` for WebSocket development. `runserver` is WSGI-only and cannot upgrade WebSocket connections (every WebSocket request returns HTTP 404).

If you need Redis for production-scale channel layers, install Redis and switch `CHANNEL_LAYERS` in `settings.py` from `InMemoryChannelLayer` back to `RedisChannelLayer`. For single-process local development, `InMemoryChannelLayer` works without Redis.

#### Terminal 2 — (Optional) Celery worker

Only needed if you use background tasks (email, notifications):

```bash
cd backend
celery -A sakayph worker -l info
```

### 5g. Frontend Setup

```bash
cd ../frontend
npm install
```

This installs React 18, Vite, Leaflet, react-leaflet, lucide-react, @tanstack/react-query, axios, Vitest, Playwright, and Tailwind CSS.

### 5h. Running the Frontend

```bash
cd frontend
npm run dev
```

The Vite dev server starts on `http://localhost:5173`. It proxies:
- `/api` → `http://localhost:8000` (Django REST API)
- `/ws` → `http://localhost:8000` (Daphne WebSocket, with `ws: true`)

Open `http://localhost:5173` in your browser. You should see the login page.

---

## 6. Feature Data Fill-In Instructions

The seed data script (`setup_test_data_no_users.py`) creates **reference data only** — no user accounts, no rides, no vehicles, no accreditations. To actually use each feature, you need to fill in data through the UI or API. Below are instructions for each feature.

> **Note:** All user accounts (passenger, driver, LGU officer, admin) must be created through the registration flow (`/register`) — there is no seed script for users by design.

### Feature #1 — Authentication (Login/Register/OTP)

**What to fill:** User accounts via the frontend.

1. Open `http://localhost:5173/register`
2. Register as **passenger**: phone `09XXXXXXXXX` (11 digits, starts with 09), password, full name
3. Register as **driver**: same flow, select driver role
4. Register as **LGU officer**: same flow, select lgu_officer role
5. Register as **admin**: same flow, select admin role

**In DEBUG mode**, OTP codes are returned in the API response body (`otp` field) for testing. In production, OTP is sent via SMS/email.

**Test:** Login at `http://localhost:5173/login` with any registered account.

### Feature #2 — Driver Onboarding & Accreditation

**Prerequisite:** A driver user account must exist (registered via Feature #1).

**What to fill:** Driver profile, vehicle, accreditation application.

1. Login as driver at `http://localhost:5173/login`
2. You are redirected to `/driver/registration` (accreditation application form)
3. Fill in: license number, vehicle type, brand, model, color, year, seat capacity
4. Upload documents (license front/back, selfie, vehicle OR/CR, insurance, franchise) — as base64-encoded data URLs
5. Submit the application → creates `DriverAccreditation` with status `pending`

**LGU officer review (separate officer account):**

1. Login as LGU officer
2. Go to `/driver/accreditations` (LGU officer dashboard) — lists pending accreditations for their LGU unit
3. Review and approve/reject → on approval, badge number is auto-generated and QR code issued
4. Driver can then access `/driver/dashboard`, `/driver/rides`, etc.

**Seed data needed:** LGU units are already created by `setup_test_data_no_users.py`. The LGU officer must be associated with an LGU unit via their profile (created automatically on registration if role is `lgu_officer`, or assigned by admin).

### Feature #3 — Ride Booking & Matching

**Prerequisites:**
- A passenger user account
- Ride modes exist (created by seed script)
- Locations exist (created by seed script)

**What to fill:** A ride request.

1. Login as passenger at `http://localhost:5173/login`
2. Go to `/passenger/booking` (ride booking page)
3. Enter pickup location and dropoff location (can select from seeded locations or enter new ones)
4. Select ride mode (tricycle, jeepney, UV Express, etc.)
5. Get fare estimate → click "Book Ride"
6. Ride is created with status `requested` → driver matching

**For driver matching:** A driver must be online (`/driver/go-online`) and have a matching vehicle type. The driver sees ride requests on `/driver/dashboard` and can accept one.

**Seed data needed:** Ride modes and locations are pre-seeded. No users or rides are pre-seeded — you create them through the UI.

### Feature #4 — Ride Tracking (Driver & Passenger)

**Prerequisites:**
- A matched ride exists (passenger booked, driver accepted)
- WebSocket connection active (Daphne running on port 8000, Vite proxying `/ws`)

**What happens automatically:**
- Driver starts the ride → status changes to `ongoing`
- Driver location updates broadcast via WebSocket → passenger sees animated vehicle marker on map
- Passenger sees driver location in real-time on `RideTrackingMap`
- Both passenger and driver locations are tracked on the map (driver via WebSocket location updates, passenger location is the pickup point)

**End ride:**
- Driver clicks "End Ride" → status `completed`, navigation to completion summary
- Passenger is redirected to `/passenger/payment/:rideId`

**Cancel ride:**
- Either party can cancel → status `cancelled`

**Seed data needed:** None pre-seeded. Rides are created through the booking flow.

### Feature #4.3 — SOS Bantay (Emergency Alerts)

**Prerequisites:** An active ride.

**What to fill:** SOS alert trigger.

1. During an ongoing ride, passenger or driver clicks the SOS button (`SOSButton` component)
2. Creates `SOSAlert` with ride reference, location, and severity
3. Alert is broadcast to relevant parties (LGU, emergency contacts, admin)
4. View alerts at `/safety/alerts` (`SOSAlertPage`)

**Seed data needed:** None. SOS alerts are created in real-time during rides.

### Feature #5 — Pakyawan (Share-Ride)

**Prerequisites:**
- Passenger user account
- UV Express ride mode with `is_shared=False` (note: Pakyawan groups are separate from shared rides)

**What to fill:** Pakyawan group.

1. Login as passenger
2. Go to `/passenger/pakyawan`
3. Create a group: direction, max seats, pickup/dropoff
4. Other passengers can join the group (up to max seats)
5. Driver matches with the group via `/driver/pakyawan`
6. Group starts → status `ongoing`, then `completed`

**Fare splitting:**
- `FareShareBreakdown` shows total fare, per-passenger share
- `FareShareList` shows each passenger's share and payment status

**Seed data needed:** None pre-seeded. Groups are created through the UI.

### Feature #6 — Payments & Wallet

**Prerequisites:**
- User account with a wallet (auto-created on registration via signal)
- Completed ride with a final fare

**What to fill:** Wallet top-up and ride payment.

**Wallet top-up (passenger):**
1. Login as passenger
2. Go to `/passenger/wallet`
3. Enter amount and select payment method (gcash, maya, card, bank_transfer)
4. Click "Top Up" → wallet balance increases

**Ride payment:**
1. After ride completion, passenger redirected to `/passenger/payment/:rideId`
2. Payment page shows ride amount
3. Select payment method → pay → wallet debited, driver wallet credited
4. Redirect to ride details for rating

**Receipts:**
- Passenger can view receipts at `/passenger/receipts`
- Driver can view receipts for rides they drove

**Driver payout:**
- Driver requests payout at `/driver/earnings`
- Payout history tracked

**Seed data needed:** Wallets are auto-created for new users. No pre-seeded payments.

### Feature #7 — Passenger Dashboard

**Prerequisites:** Passenger user account with ride history.

**What happens automatically:**
- Dashboard shows wallet balance, recent rides, pending payments, pakyawan groups, quick actions, safety/SOS, ride statistics
- Personalized welcome message

**Seed data needed:** None pre-seeded. Data populates as the passenger takes rides.

### Feature #8 — Admin Dashboard & Surge Pricing

**Prerequisites:** Admin user account.

**Surge periods (already seeded):**
- `setup_test_data_no_users.py` creates 2 surge periods:
  1. "Typhoon Surge - Metro Manila" (2.0x multiplier, weather type, active for ~24 hours)
  2. "Holiday Demand Surge" (1.5x multiplier, holiday type, active for ~7 days)

**What to fill via admin:**
1. Login as admin at `http://localhost:5173/login`
2. Access Django admin at `http://localhost:8000/admin/` (create a Django superuser first: `python manage.py createsuperuser`)
3. Manage surge periods, weather alerts, auto-surge triggers via admin or API
4. View system metrics, ride analytics, user management

**Weather alerts (already seeded):**
- 2 PAGASA weather alerts created by seed script (Typhoon Critical, Heavy Rain Warning)
- Auto-surge triggers match these alerts to automatically activate surge pricing

**Seed data needed:** Surge periods, locations, LGU units, weather alerts, auto-surge triggers are pre-seeded. Admin user must be created through registration.

### Feature #9 — Ratings & Ride History

**Prerequisites:** Completed ride.

**What to fill:** Ratings.

1. After payment, passenger redirected to rate the ride
2. Passenger rates driver (1-5 stars) with optional comment and tags
3. Driver can rate passenger similarly
4. Ride history available on both passenger and driver dashboards

**Average ratings:** Driver's average rating is computed from all received ratings and displayed on their profile/accreditation badge.

**Seed data needed:** None pre-seeded. Ratings are created through the rating flow after ride completion.

---

## 7. Verification Checklist

After completing setup, verify each item:

### Backend
- [ ] `python manage.py check` reports no issues
- [ ] `GET http://localhost:8000/api/v1/rides/modes/` returns 6 ride modes
- [ ] `GET http://localhost:8000/api/v1/auth/` endpoints respond (register, login)
- [ ] WebSocket `ws://localhost:8000/ws/ride/{rideId}/` upgrades successfully (Daphne running)
- [ ] Migrations all applied (`showmigrations` shows [X])

### Frontend
- [ ] `http://localhost:5173` loads the login page
- [ ] Registration works for passenger, driver, LGU officer, admin roles
- [ ] Login redirects to correct dashboard based on role
- [ ] Ride booking page loads and shows ride modes
- [ ] Map renders (Leaflet + OpenStreetMap tiles)
- [ ] Ride tracking shows animated vehicle marker during ongoing rides

### End-to-End Flow
- [ ] Register passenger → login → book ride → driver accepts → driver starts → track on map → driver ends → payment → rating
- [ ] Register driver → complete accreditation → go online → accept ride → start → end → earnings
- [ ] Wallet top-up with all 4 payment methods (gcash, maya, card, bank_transfer)
- [ ] Pakyawan group create → join → driver match → start → complete → fare split

---

## 8. Troubleshooting

| Problem | Likely Cause | Fix |
|---------|-------------|-----|
| `ModuleNotFoundError: No module named 'django'` | Virtual env not activated or deps not installed | Activate venv, run `pip install -r requirements.txt` |
| `django.db.utils.OperationalError: Can't connect to MySQL` | MySQL not running or wrong credentials | Start MySQL, verify `.env` DB settings match |
| WebSocket returns HTTP 404 | Backend running `runserver` (WSGI) instead of Daphne | Stop `runserver`, start `daphne -b 0.0.0.0 -p 8000 sakayph.asgi:application` |
| WebSocket "closed before connection established" | Redis missing and `RedisChannelLayer` configured | Use `InMemoryChannelLayer` in `settings.py` (dev) or install Redis |
| Frontend `/api` calls return 404 | Vite proxy not configured or backend not running | Verify `vite.config.ts` has `/api` proxy to `localhost:8000`; start backend |
| `DJANGO_SECRET_KEY` insecure warning | Using example key in production | Generate a new secret key in `.env` |
| Port 3306 already in use | Host MySQL conflicts with Docker MySQL | Change Docker port mapping to `3307:3306` in `docker-compose.yml` |
| Philippine phone validation fails | Phone not 11 digits starting with 09 | Use format `09XXXXXXXXX` (11 digits total) |
| Driver cannot access dashboard | Accreditation not approved | Complete driver registration, wait for LGU officer approval |
| Badge verification link points to wrong domain | `FRONTEND_URL` not set in `.env` | Set `FRONTEND_URL=http://localhost:5173` in backend `.env` |

### Common Error Log Reference

See `ERROR_LOG.md` in the project root for 95+ previously encountered errors and fixes, including:
- WebSocket/Redis fixes
- Rating 500 error fixes
- UV Express is_shared redirect fix
- Wallet top-up submit button fix
- CardFooter blank page fix
- Payment page ride amount display fix

---

## 9. Known Limitations

1. **No user seed data:** By design, `setup_test_data_no_users.py` creates no users. All accounts must be registered through the UI.
2. **InMemoryChannelLayer:** The dev backend uses `InMemoryChannelLayer`, which works for a single Daphne process. For multi-worker production, switch to `RedisChannelLayer` with a running Redis server.
3. **OSM/OSRM is free:** Map tiles and routing use OpenStreetMap + OSRM (no API key required). Google Maps integration is configured but optional.
4. **Payment gateways are mock in dev:** GCash/Maya integration requires real merchant credentials for production.
5. **Windows Docker port conflict:** If MySQL 8.4 is already running on host port 3306, Docker MySQL maps to 3307 instead (see `docker-compose.yml` and `ERROR_LOG.md` issue #4).

---

## Appendix: New Seed Data File

The file `backend/setup_test_data_no_users.py` was created as part of this setup guide. It is safe to re-run (uses `update_or_create()`). Contents are in that file — it creates ride modes, surge periods, locations, LGU units, weather alerts, and auto-surge triggers without creating any User, Passenger, Driver, or other account records.
