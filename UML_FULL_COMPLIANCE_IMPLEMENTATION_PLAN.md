# UML Full Compliance — Implementation Plan

**Project:** Sakay.ph (ride-hailing)  
**Date:** 2026-12-15  
**Purpose:** Plan to bring the current passenger workflow into full compliance with the three UML diagrams (`activity_development.puml`, `sequence_development.puml`, `sequence_overview.puml`), with a deep dive on the key gap #1 (`is_shared` mismatch).  
**Related report:** `UML_WORKFLOW_COMPLIANCE_REPORT.md` (compliance findings)

---

## 1. Current State vs Diagram Expectation (Summary)

The core happy path (booking → fare → driver match → trip → payment → rating) already complies with the diagrams. Six gaps prevent **full** compliance:

| Gap | Diagram element | Current code state | Severity |
|---|---|---|---|
| 1 | `is_shared` as a ride-level attribute (activity diagram decision "shared ride?") | `is_shared` lives on `RideMode` and as a non-serialized `Ride` boolean; `RideSerializer` omits it | High |
| 2 | Payment only after trip is COMPLETED (activity + sequence diagrams) | `PaymentPage.tsx` allows "Pay Now" on any ride, no status guard | High |
| 3 | "Payment confirmed + receipt" final step | `PassengerHistoryViewSet.receipt()` returns HTTP 501 stub | High |
| 4 | Pakyawan groups = passenger-formed, driver-matched | Lingering `FORMING` groups pollute Available Groups list ("22 groups" issue) | Medium |
| 5 | Real-time WebSocket status broadcasts | Exist in code but not depicted in either sequence diagram | Low (doc only) |
| 6 | Charge passenger + pay out driver earnings via gateway | Payment gateway backend not yet verified against diagram | Medium |

This plan addresses all six, with a deep dive on **Gap 1** (the key gap) next.

---

## 2. Deep Dive — Gap #1: `is_shared` Modeling Mismatch

### 2.1 What the diagram shows

The activity diagram (`activity_development.puml`) models the booking flow with a decision node:

```
[Passenger selects mode] --> decision: "Shared ride?"
                                | yes                      | no
                                v                        v
                        [Create Pakyawan group] --> [Create ride REQUESTED]
```

Here `is_shared` is treated as a **ride-level attribute** decided at booking time: the passenger chooses whether *this specific ride instance* is shared, which then determines whether a Pakyawan group is created.

### 2.2 What the code actually does

There are **two** `is_shared` concepts in the codebase, and they are split across two models:

**A. `RideMode.is_shared`** — a mode/category property.  
`backend/rides/serializers.py:19-36` (`RideModeSerializer`): `is_shared` is a field. Jeepney mode has `is_shared=True`; tricycle/UV Express may have `is_shared=False`. This answers "does this mode support sharing?"

**B. `Ride.is_shared`** — a per-ride-instance boolean.  
`backend/rides/views.py:165`: `is_shared=data.get('is_shared', False)` is written to the `Ride` model at creation.  
`backend/rides/serializers.py:178`: `RideCreateSerializer` accepts `is_shared` (BooleanField, default False).  
**BUT** `backend/rides/serializers.py:197-252` (`RideSerializer`, the read serializer) does **not** include `is_shared` in its `fields` list. So the ride resource never exposes whether *this ride instance* is shared at top level.

### 2.3 Concrete example of the mismatch

**Request:** Passenger books a jeepney as a shared ride.

`POST /rides/book/` payload:
```json
{
  "pickup_address": "...",
  "pickup_lat": 14.5995,
  "pickup_lng": 120.9842,
  "dropoff_address": "...",
  "dropoff_lat": 14.6090,
  "dropoff_lng": 120.9920,
  "mode_code": "jeepney",
  "is_shared": true
}
```

**Current `RideSerializer` response (read):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "REQUESTED",
  "fare_estimate": "120.00",
  "mode": {
    "mode_code": "jeepney",
    "mode_name": "Jeepney",
    "is_shared": true,
    "seat_capacity": 16,
    ...
  }
  // "is_shared": true  <-- MISSING at ride level!
}
```

The frontend Path B test (from prior session) had to work around this by reading `ride1.mode.is_shared` instead of `ride1.is_shared`. The diagram expects `is_shared` to be readable directly on the ride object so the UI can decide "create Pakyawan group" vs "go straight to tracking."

**Result:** Diagram and API diverge. The UI must reach into a nested object (`ride.mode.is_shared`) to learn something the diagram treats as a ride attribute. This is the core compliance violation of Gap #1.

---

## 3. Gap #1 — Two Recommendations & Their Implications

There are two ways to close this gap. Either change the code to match the diagrams, or change the diagrams to match the code.

### Recommendation A: Add `is_shared` to `RideSerializer` (code change to match diagrams)

**Make the API expose `is_shared` at ride level**, so the ride resource carries the shared-ride status the diagram expects.

**Code change** — `backend/rides/serializers.py`, in `RideSerializer`:

```python
class RideSerializer(serializers.ModelSerializer):
    passenger_name = serializers.CharField(source='passenger.full_name', read_only=True)
    driver_name = serializers.CharField(source='driver.full_name', read_only=True, default=None)
    cancelled_by_name = serializers.CharField(source='cancelled_by.full_name', read_only=True, default=None)
    mode = RideModeSerializer(read_only=True)
    pickup_location = LocationSerializer(read_only=True)
    dropoff_location = LocationSerializer(read_only=True)
    legs = RideLegSerializer(many=True, read_only=True)
    total_fare = serializers.SerializerMethodField()
    is_shared = serializers.BooleanField(read_only=True)   # <-- ADD

    class Meta:
        model = Ride
        fields = [
            'id',
            'passenger',
            'passenger_name',
            'driver',
            'driver_name',
            'cancelled_by_name',
            'vehicle',
            'mode',
            'pickup_location',
            'dropoff_location',
            'status',
            'is_trip_chain',
            'is_shared',                                      # <-- ADD
            'leg_count',
            ...
        ]
        read_only_fields = [
            'id', 'passenger', 'driver', 'status', 'fare_estimate',
            'final_fare', 'matched_at', 'started_at', 'ended_at',
            'cancellation_reason', 'cancellation_fee', 'refund_amount',
            'created_at', 'updated_at'
        ]
```

**Resulting response:**
```json
{
  "id": "...",
  "status": "REQUESTED",
  "is_shared": true,        // <-- now present at ride level
  "mode": { "mode_code": "jeepney", "is_shared": true, ... }
}
```

#### Implications of Recommendation A

| Aspect | Implication |
|---|---|
| **Diagram alignment** | ✅ Full. Ride now exposes `is_shared` as a ride-level attribute, matching the activity diagram's decision node. |
| **Frontend** | ✅ Simpler. UI can read `ride.is_shared` directly instead of `ride.mode.is_shared`. Pakyawan-creation decision becomes `if (ride.is_shared)`. |
| **Semantic clarity** | ⚠️ Two `is_shared` sources remain (mode-level = "mode supports sharing", ride-level = "this instance is shared"). Needs documentation to avoid confusion. |
| **Validation risk** | ⚠️ A ride could be created with `is_shared=true` on a non-shared mode (e.g. tricycle `is_shared=false`). Should add validation in `RideCreateSerializer.validate()` or `PassengerBookingViewSet.create()`: if `ride.is_shared` is true, require `ride.mode.is_shared` to be true. |
| **DB changes** | None. `Ride.is_shared` column already exists. |
| **Diagram changes** | None. Diagrams stay as-is. |
| **Backward compatibility** | ✅ Additive field; existing consumers unaffected. |

**Verdict:** This is the **recommended** approach. It makes the implementation conform to the existing diagrams (which were designed to model a ride-level shared/private decision) and requires no diagram regeneration.

---

### Recommendation B: Move `is_shared` to `RideMode` in the diagrams (diagram change to match code)

**Keep the code as-is** and update both UML diagrams so `is_shared` is modeled as a `RideMode` attribute (a property of the mode/category), not a per-ride decision.

**Diagram changes:**

1. `activity_development.puml`: Replace the ride-level decision node "Shared ride?" with a mode-level concept. The flow becomes: passenger selects a mode → if the selected mode `is_shared`, offer Pakyawan group creation; otherwise go straight to ride creation. The decision node is re-labeled "Shared mode?" and gated on `ride.mode.is_shared`.

2. `sequence_development.puml`: Add `is_shared` to the `RideMode` participant/object rather than the `Ride` object.

3. `sequence_overview.puml`: Optionally annotate that booking carries a mode whose `is_shared` flag determines whether Pakyawan grouping applies.

**PUMl + PNG regeneration required** for `activity_development.puml` and `activity_development.png`.

#### Implications of Recommendation B

| Aspect | Implication |
|---|---|
| **Diagram alignment** | ✅ Code and diagrams now match (is_shared is mode-level). |
| **Code changes** | None. Zero backend/frontend risk. |
| **Semantic clarity** | ❌ Loses the ability to model "this specific ride instance is shared vs private" independent of mode category. The diagram no longer represents a per-ride booking decision, only a mode category. |
| **Frontend** | ❌ UI must keep reading `ride.mode.is_shared` (nested), which is less direct and was the source of the Path B test bug (`ride1.is_shared` undefined). |
| **Domain expressiveness** | ❌ Cannot express "book a jeepney as a private ride" (mode shared=true but ride.is_shared=false) — a valid scenario the activity diagram's decision node was designed to capture. |
| **Diagram effort** | Regenerate PUMl + PNG for activity diagram; review sequence diagrams. |

**Verdict:** Not recommended unless the product intends to remove per-ride shared/private choice entirely (i.e., sharing is purely a mode category, not a per-ride decision). Given the `Ride.is_shared` model field and `RideCreateSerializer.is_shared` input already exist, the domain clearly supports per-ride shared/private, so Recommendation A is the better fit.

---

## 4. Full Implementation Plan (All Six Gaps)

### Phase 1 — Gap #1: Expose `is_shared` on `RideSerializer` (Recommended: Recommendation A)

**Objective:** Make the ride resource expose `is_shared` at top level so the API matches the activity diagram's ride-level "shared ride?" decision.

**Files:**
- `backend/rides/serializers.py` — `RideSerializer` (add `is_shared = serializers.BooleanField(read_only=True)` to fields and field list)
- `backend/rides/views.py` — `PassengerBookingViewSet.create()` — optional: add validation that `is_shared=true` requires `mode.is_shared=true`
- `backend/rides/serializers.py` — `RideCreateSerializer.validate()` — add cross-field validation

**Example validation addition:**
```python
# RideCreateSerializer.validate()
def validate(self, data):
    ...
    mode = data.get('mode_code')
    is_shared = data.get('is_shared', False)
    if is_shared and mode and not mode.is_shared:
        raise serializers.ValidationError({
            'is_shared': 'This ride mode does not support shared rides.'
        })
    return data
```

**Verification:**
- `GET /rides/{id}/` returns `"is_shared": true/false` at top level
- Booking a shared jeepney returns `is_shared: true`; booking a non-shared mode returns `is_shared: false`
- Booking `is_shared=true` on a non-shared mode returns 400

---

### Phase 2 — Gap #2: Payment page status guard

**Objective:** `PaymentPage` must only allow payment when the ride is `COMPLETED`, matching the diagram where payment follows trip completion.

**Files:**
- `frontend/src/pages/passenger/PaymentPage.tsx`

**Change:**
In `fetchRideDetails()`, after reading the ride, guard:
```tsx
if (ride.status !== 'COMPLETED') {
  setError('Payment is only available for completed rides.');
  return;
}
```
And disable/hide the "Pay Now" button unless `rideStatus === 'COMPLETED'`.

**Verification:**
- Paying on a REQUESTED/MATCHED/ONGOING ride shows an error and is blocked
- Paying on a COMPLETED ride succeeds

---

### Phase 3 — Gap #3: Implement receipt endpoint

**Objective:** Close the "payment confirmed + receipt" final step in both sequence diagrams.

**Files:**
- `backend/rides/views.py` — `PassengerHistoryViewSet.receipt()` (line 522-524)

**Change:** Replace the 501 stub with a real implementation that returns receipt data (ride, fare, payment, passenger/driver info) for a completed ride.

**Verification:**
- `GET /rides/history/{id}/receipt/` returns 200 with receipt payload for completed ride
- Returns 404/403 for non-completed or non-participant rides

---

### Phase 4 — Gap #4: Pakyawan seeded-group data hygiene

**Objective:** Ensure the Available Groups list shows only active, passenger-formed groups (matching the diagrams' "passenger-formed groups" model).

**Files:**
- Database (`PakyawanGroup` table) — cleanup of lingering `FORMING` groups
- `backend/rides/views.py` — `PakyawanGroupViewSet.list()` (already filters `is_seeded=False` and excludes user's own groups — verify it's active)
- `frontend/src/pages/pakyawan/PakyawanPage.tsx` — optional client-side guard

**Changes:**
1. Mark stale `FORMING` groups (no recent activity, unmatched) as `is_seeded=True` or complete/cancel them so they drop out of the list.
2. Keep the backend `is_seeded=False` filter; it already excludes seeded groups.
3. Optionally add frontend filtering as defense-in-depth.

**Verification:**
- Available Groups list shows only groups created by other passengers that are FORMING with open seats
- The current user's own groups are excluded
- Seeded/test groups do not appear

---

### Phase 5 — Gap #5: Depict WebSocket status broadcasts in sequence diagrams

**Objective:** The sequence diagrams should show the real-time `ride.status_changed` WebSocket broadcasts that drive live tracking and dashboard refresh.

**Files:**
- `docs/architecture/uml/sequence/sequence_development.puml`
- `docs/architecture/uml/sequence/sequence_overview.puml`
- Regenerate PNGs

**Changes:** Add `System -> Passenger/WebSocket: ride.status_changed` broadcasts on accept (MATCHED), start (ONGOING), end (COMPLETED), and cancel (CANCELLED).

**Verification:** Diagrams regenerated; PNGs match PUMl source.

---

### Phase 6 — Gap #6: Verify payment gateway integration

**Objective:** Confirm steps "System → Payment Gateway: charge passenger + pay out driver earnings" and "Gateway → System: transaction confirmed" are implemented.

**Files:**
- `backend/payment/` (or equivalent payment app) — not yet reviewed in this session

**Changes:** Review payment views/serializers against `sequence_development.puml` and `sequence_overview.puml` steps; implement any missing charge/payout/confirmation logic.

**Verification:** End-to-end payment produces a confirmed transaction and driver payout record.

---

## 5. Order of Implementation (Recommended)

1. **Phase 1** — `is_shared` on `RideSerializer` (highest diagram-compliance impact, low risk)
2. **Phase 2** — Payment status guard (prevents invalid payments; high correctness impact)
3. **Phase 3** — Receipt endpoint (completes the final diagram step)
4. **Phase 4** — Pakyawan group cleanup (data hygiene for the "22 groups" issue)
5. **Phase 5** — Diagram regeneration (WebSocket + confirm diagram state)
6. **Phase 6** — Payment gateway verification (confirm remaining sequence steps)

---

## 6. Acceptance Criteria (Full Compliance)

- [ ] `GET /rides/{id}/` returns `"is_shared"` at top level (boolean)
- [ ] `RideSerializer.is_shared` matches `Ride.mode.is_shared` for shared modes; `Ride.is_shared` reflects the per-ride booking choice
- [ ] Payment page blocks payment unless `ride.status == COMPLETED`
- [ ] Receipt endpoint returns 200 with receipt data for completed rides
- [ ] Available Groups list contains only passenger-formed, non-seeded, open groups (no 22-group pollution)
- [ ] Sequence diagrams depict WebSocket `ride.status_changed` broadcasts
- [ ] Payment gateway charge/payout/confirmation verified against diagrams

---

## 7. Files Referenced

- `backend/rides/serializers.py` — `RideSerializer` (lines 197-252), `RideCreateSerializer` (lines 162-193), `RideModeSerializer` (lines 19-36)
- `backend/rides/views.py` — `PassengerBookingViewSet.create()` (lines 42-192), `PakyawanGroupViewSet.list()` (lines 1041-1050), `PassengerHistoryViewSet.receipt()` (lines 522-524)
- `frontend/src/pages/passenger/PaymentPage.tsx`
- `frontend/src/pages/passenger/PakyawanPage.tsx`
- `docs/architecture/uml/activity/activity_development.puml` + `.png`
- `docs/architecture/uml/sequence/sequence_development.puml`
- `docs/architecture/uml/sequence/sequence_overview.puml`
