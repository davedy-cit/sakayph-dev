# Feature #7: Passenger Dashboard — Step-by-Step Implementation

## Overview

**Feature**: Passenger Dashboard — centralized hub for passengers with overview of wallet balance, recent rides, pending payments, pakyawan groups, quick actions, safety/SOS, and ride statistics/reporting.

**Scope**: Frontend only (React + TypeScript + Vitest). Backend APIs already exist from Features #3-#6.

**Architecture**: Follows the DriverDashboardPage.tsx pattern (Feature #2) adapted for passengers. Uses existing API services from Features #3-#6.

**Maps**: Not required for this feature.

---

## Current State (as of 2026-12-09)

| Component | Status | Notes |
|-----------|--------|-------|
| PassengerDashboardPage component | ✅ Complete | `frontend/src/pages/passenger/PassengerDashboardPage.tsx` |
| PassengerDashboardPage tests (Vitest) | ✅ Complete | `frontend/src/pages/passenger/PassengerDashboardPage.test.tsx` |
| App.tsx route `/passenger/dashboard` | ✅ Complete | Route added under PassengerRoute |
| Documentation | ✅ Complete | This file |

**Dependencies**:
- Feature #1 (Authentication) — required for user identity and PassengerRoute guard
- Feature #3 (Ride Booking & Matching) — rideApi.listRides() for recent rides
- Feature #5 (Pakyawan Share-Ride) — pakyawanApi.listGroups() for group status
- Feature #6 (Payment & Wallet) — paymentApi.getWalletBalance(), listPayments(), listReceipts()

---

## Errors & Fixes Log

### Feature #7 Development Errors & Fixes

**Error 1: `Identifier 'Wallet' has already been declared` (TypeScript naming conflict)**
- **Symptom**: `TS2451: Cannot redeclare block-scoped variable 'Wallet'.` at `PassengerDashboardPage.tsx:21:14`. The page imported `Wallet` as a value (icon component) from `lucide-react` and `Wallet` as a type from `../../types`, causing a duplicate identifier error.
- **Fix**: Changed the type import to use an alias: `import type { Wallet as WalletType, ... } from '../../types'`, and updated `useState<Wallet | null>` to `useState<WalletType | null>`.
- **Files**: `frontend/src/pages/passenger/PassengerDashboardPage.tsx`
- **Commit**: `d23bd0b` (fix: resolve Wallet type naming conflict in PassengerDashboardPage)

**Error 2: `Identifier 'Receipt' has already been declared` (TypeScript naming conflict)**
- **Symptom**: `TS2451: Cannot redeclare block-scoped variable 'Receipt'.` at `PassengerDashboardPage.tsx:21:45`. The page imported `Receipt` as a value (icon component) from `lucide-react` and `Receipt` as a type from `../../types`, causing a duplicate identifier error.
- **Fix**: Changed the type import to use an alias: `import type { ..., Receipt as ReceiptType, ... } from '../../types'`, and updated `useState<Receipt[]>` to `useState<ReceiptType[]>`.
- **Files**: `frontend/src/pages/passenger/PassengerDashboardPage.tsx`
- **Commit**: `6c54fbd` (fix: resolve Receipt type naming conflict in PassengerDashboardPage)

**Resolution pattern**: When a lucide-react icon component shares a name with a TypeScript type import from `../../types`, alias the type import (e.g., `Wallet as WalletType`, `Receipt as ReceiptType`) and update all usages of the type accordingly. This avoids shadowing the icon value import.

**Error 3: Passenger pages missing navigation back to dashboard**
- **Symptom**: `RideBookingPage.tsx`, `PakyawanPage.tsx`, and `PassengerWalletPage.tsx` had no navigation buttons at all — users could not return to the dashboard or navigate to other passenger pages. `PaymentPage.tsx` and `ReceiptPage.tsx` only had fragile `navigate(-1)` back buttons without an explicit dashboard link.
- **Fix**: Added a "Back to Dashboard" button to each affected page header, navigating to `/passenger/dashboard`. Imported `ArrowLeft` from `lucide-react` where needed.
- **Files**:
  - `frontend/src/pages/passenger/RideBookingPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button in header
  - `frontend/src/pages/passenger/PakyawanPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button in header area
  - `frontend/src/pages/passenger/PassengerWalletPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button in header area
  - `frontend/src/pages/passenger/PaymentPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button alongside existing Back to Ride Details
  - `frontend/src/pages/passenger/ReceiptPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button alongside existing Back
- **Commit**: `feat: add back-to-dashboard navigation to passenger pages`

**Error 4: Driver pages missing navigation to other driver features**
- **Symptom**: `DriverWalletPage.tsx` and `PakyawanDashboardPage.tsx` had no navigation buttons — drivers could not return to the dashboard or access other driver features.
- **Fix**: Added a "Back to Dashboard" button to each affected page header, navigating to `/driver/dashboard`. Imported `ArrowLeft` from `lucide-react` where needed.
- **Files**:
  - `frontend/src/pages/driver/DriverWalletPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button in header area
  - `frontend/src/pages/driver/PakyawanDashboardPage.tsx` — Added `ArrowLeft` import + Back to Dashboard button in header area
- **Commit**: `feat: add back-to-dashboard navigation to driver pages`

**Error 5: Passenger dashboard welcome section missing user name**
- **Symptom**: The welcome section displayed a generic "Welcome back!" without personalizing with the logged-in passenger's name.
- **Fix**: Imported `useAuth` from `../../contexts/AuthContext`, destructured `user`, and updated the welcome heading to show `Welcome back, {user?.full_name || 'there'}!`.
- **Files**: `frontend/src/pages/passenger/PassengerDashboardPage.tsx`
- **Commit**: `feat: show passenger name in dashboard welcome section`

**Error 6: Driver dashboard missing navigation to PakyawanGroups and DriverWallet**
- **Symptom**: `DriverDashboardPage.tsx` had no forward navigation buttons to `PakyawanDashboardPage` (`/driver/pakyawan`) or `DriverWalletPage` (`/driver/wallet`). Drivers could not access pakyawan groups or their wallet from the dashboard, even though both pages already had "Back to Dashboard" buttons.
- **Fix**: Added two buttons to the Quick Actions section in `DriverDashboardPage.tsx`:
  - "Pakyawan Groups" → navigates to `/driver/pakyawan` with `Users` icon
  - "Driver Wallet" → navigates to `/driver/wallet` with `CreditCard` icon
- **Files**: `frontend/src/pages/driver/DriverDashboardPage.tsx`
- **Commit**: `feat: add nav to pakyawan and wallet from driver dashboard`

---

## Frontend Implementation Steps

### Step 7.1: Create PassengerDashboardPage Component

**File**: `frontend/src/pages/passenger/PassengerDashboardPage.tsx`

Central dashboard component for passengers with:

1. **Header** — Page title with refresh button
2. **Welcome Section** — Gradient banner with wallet balance and total rides
3. **Quick Stats Grid** — 4 cards:
   - Active Ride (with View Ride button if active)
   - Total Spent (completed rides sum)
   - Pending Payments (count requiring attention)
   - Pakyawan Groups (forming groups count)
4. **Quick Actions** — 6 action buttons:
   - Book a Ride → `/passenger/book`
   - Top Up Wallet → `/passenger/wallet`
   - Process Payment → `/passenger/payment/new`
   - View Receipts → `/passenger/receipts`
   - Pakyawan Groups → `/passenger/pakyawan`
   - SOS Alert → `/safety/alerts`
5. **Recent Rides** — Table of latest 5 rides with status badges, fare, date, and action buttons (View Details / Track Ride)
6. **Payment & Receipts Summary** — Two cards side by side:
   - Recent Payments (up to 3 transactions with status badges)
   - Recent Receipts (up to 3 receipts with download links)
7. **Pakyawan Groups Summary** — Conditionally rendered when groups exist
8. **Report Section** — Three cards:
   - Trip Statistics (total rides, completed, cancelled, total spent, active ride, pending payments)
   - Quick Reports (Wallet Statement, Receipt History, Ride History, Group Ride Summary)
   - Support & Safety (SOS Alert/Emergency, Help Center, Account Settings)

**Data fetching**: Uses `Promise.allSettled` pattern (from Feature #6 Error #7 fix) to load wallet, rides, payments, receipts, and pakyawan groups in parallel. Wallet fetch failure is silently ignored for new users without wallets.

**Loading state**: Shows spinner while loading; `setLoading(false)` after `Promise.allSettled` completes (avoids race condition from Feature #6 Error #7).

### Step 7.2: Update App.tsx Routing

**File**: `frontend/src/App.tsx`

- Added import: `PassengerDashboardPage` from `./pages/passenger/PassengerDashboardPage`
- Added route: `<Route path="/passenger/dashboard" element={<PassengerDashboardPage />} />` inside PassengerRoute

### Step 7.3: Frontend Tests (Vitest)

**File**: `frontend/src/pages/passenger/PassengerDashboardPage.test.tsx`

Test coverage:
- Page title rendering ("Passenger Dashboard")
- Welcome message rendering
- Wallet balance display (₱1,500.00)
- Total rides count display
- API calls on mount (getWalletBalance, listRides, listPayments, listReceipts, listGroups)
- Recent rides display with status badges
- Pending payments count display
- Pakyawan groups section rendering
- Quick action buttons (Book a Ride, Top Up Wallet, View Receipts, Pakyawan Groups)
- Empty state when no rides
- Empty state when no receipts
- Graceful handling of wallet fetch failure (new users)
- Refresh button re-fetches all data
- Total spent calculation from completed rides

All API calls are mocked using `vi.mock` following the pattern from ReceiptPage.test.tsx and PaymentPage.test.tsx.

---

## API Testing with curl

### Get Wallet Balance
```bash
curl -X GET http://localhost:8000/api/v1/payments/wallet/balance/ \
  -H "Authorization: Bearer TOKEN"
```

### List Passenger Rides
```bash
curl -X GET http://localhost:8000/api/v1/passenger/rides/ \
  -H "Authorization: Bearer TOKEN"
```

### List Payments
```bash
curl -X GET http://localhost:8000/api/v1/payments/payments/ \
  -H "Authorization: Bearer TOKEN"
```

### List Receipts
```bash
curl -X GET http://localhost:8000/api/v1/payments/receipts/ \
  -H "Authorization: Bearer TOKEN"
```

### List Pakyawan Groups
```bash
curl -X GET http://localhost:8000/api/v1/passenger/pakyawan/groups/ \
  -H "Authorization: Bearer TOKEN"
```

---

## Deployment Checklist

- [ ] PassengerDashboardPage component created
- [ ] Route `/passenger/dashboard` added to App.tsx under PassengerRoute
- [ ] Vitest tests created and passing
- [ ] Wallet balance endpoint functional (Feature #6)
- [ ] Rides list endpoint functional (Feature #3)
- [ ] Payments list endpoint functional (Feature #6)
- [ ] Receipts list endpoint functional (Feature #6)
- [ ] Pakyawan groups endpoint functional (Feature #5)
- [ ] All quick action links navigate correctly
- [ ] Ride status badges display correctly
- [ ] Empty states render when no data
- [ ] Loading state shows spinner during data fetch
- [ ] Refresh button re-fetches all data

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Wallet balance shows ₱0.00 | User may not have a wallet yet; fetch silently fails — this is expected for new users |
| No rides displayed | User hasn't booked any rides yet; empty state shows with Book a Ride button |
| Pakyawan section missing | User has no pakyawan groups; section is conditionally rendered |
| API calls fail | Check JWT token is valid; ensure backend is running on port 8000 |
| Refresh doesn't work | Check that handleRefresh calls loadAllData() and sets refreshing state |

---

## Feature #7 Steps Status

| Step | Description | Status |
|------|-------------|--------|
| 7.1 | Create PassengerDashboardPage Component | ✅ Complete |
| 7.2 | Update App.tsx Routing | ✅ Complete |
| 7.3 | Frontend Tests (Vitest) | ✅ Complete |

**All Feature #7 steps are complete.**

---

## Next Steps

Feature #7 is complete. Future enhancements could include:
- Real-time ride tracking updates via WebSockets
- Push notifications for ride status changes
- Ride rating integration from dashboard
- Driver ETA display on active ride card
- Export ride history to PDF/CSV

*See PROJECT_PLAN.md for full project overview.*
