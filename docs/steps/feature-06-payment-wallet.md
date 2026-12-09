# Feature #6: Payment & Wallet — Step-by-Step Implementation

## Overview
**Feature**: Payment & Wallet — digital wallet (GCash/Maya integration), payment processing for completed rides, receipt generation, driver payout system
**Scope**: Backend (Django + DRF) + Frontend (React + TypeScript) + Tests
**Architecture**: SOLID-compliant, ACID-compliant, REST API-based payment processing
**Maps**: Not required for this feature

## Current State (as of 2026-12-09)

| Component | Status | Notes |
|-----------|--------|-------|
| Wallet model | ✅ Complete | `backend/payments/models.py` — PASSENGER/DRIVER/SYSTEM wallet types |
| Payment model | ✅ Complete | `backend/payments/models.py` — ride_fare, wallet_topup, driver_payout, refund, cancellation_fee |
| Payout model | ✅ Complete | `backend/payments/models.py` — Driver payout records |
| Receipt model | ✅ Complete | `backend/payments/models.py` — Receipt model linked to Payment |
| Payment Serializers | ✅ Complete | `backend/payments/serializers.py` — Wallet, Payment, Payout, Receipt serializers |
| Payment Views | ✅ Complete | `backend/payments/views.py` — WalletViewSet, PaymentViewSet, ReceiptViewSet, PayoutViewSet |
| Payment URLs | ✅ Complete | `backend/payments/urls.py` — Routes for wallet, payment, receipt, payout |
| Payment Tests | ✅ Complete | `backend/payments/tests.py` — 18 unit tests, all passing |
| Frontend Wallet Types | ✅ Complete | `frontend/src/types/index.ts` — Wallet, Payment, Payout, Receipt types |
| Frontend Payment Service | ✅ Complete | `frontend/src/services/paymentApi.ts` — wallet/payment/receipt/payout endpoints |
| Frontend Wallet UI | ✅ Complete | PassengerWalletPage, DriverWalletPage with top-up/payout/receipts |
| Frontend Payment UI | ✅ Complete | PaymentPage for payment processing |
| Frontend Receipt UI | ✅ Complete | ReceiptPage for receipt generation/viewing |
| Frontend Component Tests | ✅ Complete | WalletCard, PaymentMethodSelector, ReceiptCard, PaymentPage, ReceiptPage tests |
| E2E Tests | ✅ Complete | `frontend/e2e/payment-wallet.spec.ts` — 10 tests, all passing |

**Dependencies**:
- Feature #1 (Authentication) — required for user identity
- Feature #3 (Ride Booking & Matching) — required for Ride model (payment links to ride)
- Feature #5 (Pakyawan Share-Ride) — FareShare links to Payment (optional, nullable for now)

---

## Errors & Fixes Log

### Feature #6 Development Errors & Fixes

**Error 1: Duplicate Playwright selectors for Payment History heading**
- **Symptom**: `getByText(/Payment History/i)` matched both the section heading and the "No payment history yet" div, causing "matches multiple elements" error.
- **Fix**: Changed to `getByRole('heading', { name: 'Payment History' })` in `payment-wallet.spec.ts`.
- **Files**: `frontend/e2e/payment-wallet.spec.ts`

**Error 2: Duplicate Playwright selectors for Request Payout**
- **Symptom**: `getByText(/Request Payout/i)` matched the header button, modal heading, and modal submit button.
- **Fix**: Changed to `getByRole('heading', { name: 'Request Payout' })` in `payment-wallet.spec.ts`.
- **Files**: `frontend/e2e/payment-wallet.spec.ts`

**Error 3: Driver not accredited for endRide in E2E test**
- **Symptom**: `IsAccreditedDriver` permission requires `driver_profile.accreditation_status == 'verified'`, but `DriverRegistrationSerializer` defaults to `PENDING`. Driver could not end rides in E2E tests.
- **Fix**: Added test-only `accredit` action to `DriverProfileViewSet` (DEBUG-guarded) and `accreditDriver` helper called before `endRide` in E2E test. Added URL route `driver/accredit/` at `/api/v1/auth/profile/driver/accredit/`.
- **Files**: `backend/accounts/views.py`, `backend/accounts/urls.py`, `frontend/e2e/payment-wallet.spec.ts`

**Error 4: Ride not in ONGOING status for endRide in E2E test**
- **Symptom**: Ride lifecycle requires create → accept → start → end. E2E test was missing accept/start steps before endRide.
- **Fix**: Added `acceptRide` helper (URL: `.../requests/{id}/accept/`) and `startRide` helper (URL: `.../{id}/start/`), called before `endRide` in test.
- **Files**: `frontend/e2e/payment-wallet.spec.ts`

**Error 5: `receiptsData.count` undefined in ReceiptViewSet.list()**
- **Symptom**: `ReceiptViewSet.list()` returns a plain array (`Response(serializer.data)`), not a paginated object, so `.count` is undefined.
- **Fix**: Changed assertions from `receiptsData.count` to `receiptsData.length` (2 occurrences).
- **Files**: `frontend/e2e/payment-wallet.spec.ts`

**Error 6: Driver payout insufficient balance in E2E test**
- **Symptom**: Driver wallet had 0 balance; payout request of 5000.00 PHP failed with insufficient funds.
- **Fix**: Added wallet top-up of 6000.00 PHP before payout request in E2E test.
- **Files**: `frontend/e2e/payment-wallet.spec.ts`

**Error 7: Loading state not set to false after parallel data fetch**
- **Symptom**: `setLoading(false)` was called inside `Promise.allSettled` callbacks individually, causing race condition where loading could remain true if one promise settled before others.
- **Fix**: Moved `setLoading(false)` to after `Promise.allSettled` completes, wrapped in mounted check.
- **Files**: `frontend/src/pages/passenger/PassengerWalletPage.tsx`, `frontend/src/pages/driver/DriverWalletPage.tsx`

**Error 8: `register_driver` returns 200 when driver profile already exists**
- **Symptom**: `DriverProfileViewSet.register_driver` returned 201_CREATED even when driver profile already existed (created by post_save signal).
- **Fix**: Check if driver profile exists before serializer save; return 200_OK if exists, 201_CREATED if new.
- **Files**: `backend/accounts/views.py`

**Error 9: `payments` app not registered as AppConfig in INSTALLED_APPS**
- **Symptom**: `ready()` method (importing signals) was never called because `'payments'` was in INSTALLED_APPS instead of `'payments.apps.PaymentsConfig'`. Wallet auto-creation signal not registered.
- **Fix**: Changed INSTALLED_APPS entry from `'payments'` to `'payments.apps.PaymentsConfig'`.
- **Files**: `backend/sakayph/settings.py`

---

## Backend Implementation Steps

### Step 6.1: Receipt Model + Database Migration

**File**: `backend/payments/models.py` — Add `Receipt` model
**File**: `backend/payments/migrations/0003_receipt.py` — Migration for Receipt model

The Receipt model links to a Payment and generates a receipt for completed ride payments or wallet top-ups.

```python
class Receipt(TimeStampedUUIDModel, SoftDeleteModel):
    """Receipt for completed payments."""
    class ReceiptType(models.TextChoices):
        RIDE_FARE = 'ride_fare', _('Ride Fare Receipt')
        WALLET_TOPUP = 'wallet_topup', _('Wallet Top-up Receipt')
        DRIVER_PAYOUT = 'driver_payout', _('Driver Payout Receipt')

    payment = models.OneToOneField(
        'payments.Payment',
        on_delete=models.CASCADE,
        related_name='receipt',
        verbose_name=_('payment')
    )
    receipt_number = models.CharField(_('receipt number'), max_length=50, unique=True)
    receipt_type = models.CharField(_('receipt type'), max_length=20, choices=ReceiptType.choices)
    issued_at = models.DateTimeField(_('issued at'), auto_now_add=True)
    download_url = models.URLField(_('download URL'), blank=True)
```

### Step 6.2: Payment Serializers

**File**: `backend/payments/serializers.py` — New file

Serializers for Wallet, Payment, Payout, and Receipt models following the same patterns as rides/serializers.py.

### Step 6.3: Payment Views

**File**: `backend/payments/views.py` — New file

ViewSets for:
- Wallet balance and top-up
- Payment processing (ride fare, wallet top-up)
- Receipt generation
- Driver payout

### Step 6.4: Payment URLs

**File**: `backend/payments/urls.py` — Update with routes

Routes for wallet, payment, receipt, and payout endpoints.

### Step 6.5: Backend Tests

**File**: `backend/payments/tests.py` — New file

Unit tests for Wallet, Payment, Payout, Receipt models and API endpoints.

---

## Frontend Implementation Steps

### Step 6.6: Frontend Types

**File**: `frontend/src/types/index.ts` — Add Wallet, Payment, Payout, Receipt types

### Step 6.7: Frontend Payment Service

**File**: `frontend/src/services/paymentApi.ts` — New file

API service for wallet balance, top-up, payment processing, receipt, and payout endpoints.

### Step 6.8: Frontend Wallet UI

**Files**:
- `frontend/src/components/payment/WalletCard.tsx` — Wallet balance display
- `frontend/src/pages/passenger/WalletPage.tsx` — Passenger wallet page
- `frontend/src/pages/driver/WalletPage.tsx` — Driver wallet/earnings page

### Step 6.9: Frontend Payment UI

**Files**:
- `frontend/src/components/payment/PaymentMethodSelector.tsx` — GCash/Maya/Cash selector
- `frontend/src/pages/passenger/PaymentPage.tsx` — Payment processing page

### Step 6.10: Frontend Receipt UI

**Files**:
- `frontend/src/components/payment/ReceiptCard.tsx` — Receipt display
- `frontend/src/pages/passenger/ReceiptPage.tsx` — Receipt page

### Step 6.11: Frontend Tests (Vitest)

**Files**:
- `frontend/src/components/payment/WalletCard.test.tsx`
- `frontend/src/components/payment/PaymentMethodSelector.test.tsx`
- `frontend/src/components/payment/ReceiptCard.test.tsx`
- `frontend/src/pages/passenger/WalletPage.test.tsx`
- `frontend/src/pages/driver/WalletPage.test.tsx`
- `frontend/src/pages/passenger/ReceiptPage.test.tsx`
- `frontend/src/services/paymentApi.test.ts`

### Step 6.12: E2E Tests

**File**: `frontend/e2e/payment-wallet.spec.ts`

---

## Testing Implementation Steps

### Step 6.11: Frontend Component Tests (Vitest)

Component tests for WalletCard, PaymentMethodSelector, ReceiptCard, WalletPage, ReceiptPage.

### Step 6.12: E2E Tests (Playwright)

E2E tests for wallet top-up, payment processing, receipt generation, driver payout.

---

## API Testing with curl

### Get Wallet Balance
```bash
curl -X GET http://localhost:8000/api/v1/wallet/balance/ \
  -H "Authorization: Bearer TOKEN"
```

### Top-up Wallet
```bash
curl -X POST http://localhost:8000/api/v1/wallet/topup/ \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "500.00",
    "payment_method": "gcash"
  }'
```

### Process Payment
```bash
curl -X POST http://localhost:8000/api/v1/payments/process/ \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "ride_id": "ride-uuid-here",
    "payment_method": "gcash"
  }'
```

### Get Receipt
```bash
curl -X GET http://localhost:8000/api/v1/payments/receipt/{receipt_id}/ \
  -H "Authorization: Bearer TOKEN"
```

---

## Deployment Checklist

- [ ] Receipt migration applied
- [ ] Payment serializers created and registered
- [ ] Payment viewsets registered in URLs
- [ ] Wallet balance endpoint functional
- [ ] Wallet top-up endpoint functional
- [ ] Payment processing endpoint functional
- [ ] Receipt generation endpoint functional
- [ ] Driver payout endpoint functional
- [ ] Frontend wallet pages integrated into navigation
- [ ] Payment processing UI tested with GCash/Maya/Cash
- [ ] Receipt UI displays correct payment details
- [ ] All payment statuses handled (pending, processing, completed, failed, refunded)

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `Insufficient wallet balance` | Check wallet has enough funds before processing payment |
| `Payment method not supported` | Ensure payment_method is one of: gcash, maya, cash, card, bank_transfer, wallet |
| `Receipt not found` | Receipt is created only after payment is completed |
| `Driver payout failed` | Check driver has earnings and valid payout method |

---

## Feature #6 Steps Status

| Step | Description | Status |
|------|-------------|--------|
| 6.1 | Receipt Model + Database Migration | ✅ Complete |
| 6.2 | Payment Serializers | ✅ Complete |
| 6.3 | Payment Views | ✅ Complete |
| 6.4 | Payment URLs | ✅ Complete |
| 6.5 | Backend Tests | ✅ Complete |
| 6.6 | Frontend Types | ✅ Complete |
| 6.7 | Frontend Payment Service | ✅ Complete |
| 6.8 | Frontend Wallet UI | ✅ Complete |
| 6.9 | Frontend Payment UI | ✅ Complete |
| 6.10 | Frontend Receipt UI | ✅ Complete |
| 6.11 | Frontend Component Tests | ✅ Complete |
| 6.12 | E2E Tests | ✅ Complete |

**All Feature #6 steps are complete. Committed as `5864dc7`.**

---

---

## Next: Feature #7 — Passenger Dashboard
- Centralized passenger hub with wallet overview, recent rides, pending payments, pakyawan groups, quick actions, safety/SOS, and ride statistics/reporting
- See `docs/steps/feature-07-passenger-dashboard.md` for full implementation details

---

*See PROJECT_PLAN.md for full project overview.*