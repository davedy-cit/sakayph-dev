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
| Receipt model | ❌ Not started | Needs to be created (linked to Payment) |
| Payment Serializers | ❌ Not started | `backend/payments/serializers.py` needs to be created |
| Payment Views | ❌ Not started | `backend/payments/views.py` needs to be created |
| Payment URLs | ❌ Not started | `backend/payments/urls.py` is empty placeholder |
| Payment Tests | ❌ Not started | `backend/payments/tests.py` needs to be created |
| Frontend Wallet Types | ❌ Not started | Need Wallet, Payment, Payout, Receipt types in frontend/src/types/index.ts |
| Frontend Payment Service | ❌ Not started | Need `frontend/src/services/paymentApi.ts` |
| Frontend Wallet UI | ❌ Not started | Need passenger/driver wallet pages |
| Frontend Payment UI | ❌ Not started | Need payment processing page |
| Frontend Receipt UI | ❌ Not Started | Need receipt generation/view page |
| Frontend Payment Tests | ❌ Not started | Need Vitest + Playwright E2E tests |

**Dependencies**:
- Feature #1 (Authentication) — required for user identity
- Feature #3 (Ride Booking & Matching) — required for Ride model (payment links to ride)
- Feature #5 (Pakyawan Share-Ride) — FareShare links to Payment (optional, nullable for now)

---

## Errors & Fixes Log

### Feature #6 Development Errors & Fixes

*Errors and fixes will be logged here as each step is implemented.*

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
| 6.1 | Receipt Model + Database Migration | ⏳ Ready to implement |
| 6.2 | Payment Serializers | ⏳ Ready to implement |
| 6.3 | Payment Views | ⏳ Ready to implement |
| 6.4 | Payment URLs | ⏳ Ready to implement |
| 6.5 | Backend Tests | ⏳ Ready to implement |
| 6.6 | Frontend Types | ⏳ Ready to implement |
| 6.7 | Frontend Payment Service | ⏳ Ready to implement |
| 6.8 | Frontend Wallet UI | ⏳ Ready to implement |
| 6.9 | Frontend Payment UI | ⏳ Ready to implement |
| 6.10 | Frontend Receipt UI | ⏳ Ready to implement |
| 6.11 | Frontend Component Tests | ⏳ Ready to implement |
| 6.12 | E2E Tests | ⏳ Ready to implement |

---

## Next: Feature #7 — Bagyo Mode & Surge Pricing
- Surge period management
- LGU advisory integration
- Dynamic fare multipliers

---

*See PROJECT_PLAN.md for full project overview.*