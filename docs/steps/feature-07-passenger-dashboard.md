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

No errors encountered during development. All APIs used already exist from Features #3-#6.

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
