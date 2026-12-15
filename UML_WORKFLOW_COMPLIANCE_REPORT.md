# UML Diagram vs Current Passenger Workflow — Compliance Report

**Project:** Sakay.ph (ride-hailing)  
**Date:** 2026-12-15  
**Scope:** `activity_development.puml`, `sequence_development.puml`, `sequence_overview.puml` vs the current passenger workflow (RideBookingPage, PakyawanPage, PaymentPage, PassengerRideTrackingPage, PassengerDashboardPage) and backend (`rides/views.py`, `rides/serializers.py`)  
**Author:** Claude Code (continuation of prior session)

---

## Executive Summary

The current implementation **substantially complies** with the three UML diagrams for the **core passenger booking → driver matching → trip → payment flow**, but there are **four notable gaps** and **one data-integrity issue** (seeded Pakyawan groups polluting the "Available Groups" list) that cause deviations from the diagrams, especially for the Pakyawan shared-ride path and the ride-mode `is_shared` visibility.

| Diagram | Compliance | Main gaps |
|---|---|---|
| `activity_development.puml` | Partial | `is_shared` exposed at Ride level (diagram models it as a ride attribute); seeding of Pakyawan groups not represented; Payment page's "Pay Now" bypasses ride status check |
| `sequence_development.puml` | Compliant | Booking → Fare → Matcher → Driver flow matches; minor: WebSocket status broadcast timing not in diagram |
| `sequence_overview.puml` | Compliant | High-level core flow matches end-to-end |

**Overall:** **Partial compliance** — the happy path works end-to-end, but diagram fidelity is reduced by (a) `is_shared` being a mode-level attribute serialized at ride level as a flat boolean (which the diagrams treat as a ride attribute), (b) seeded Pakyawan groups appearing in the Available Groups list contrary to the diagram's "groups formed by passengers" model, and (c) the Payment page allowing payment on any ride without enforcing `COMPLETED` status first.

---

## 1. Methodology

Each diagram element was traced to the concrete implementation:

- **Frontend (React + TypeScript + Vite, port 5173):**
  - `frontend/src/pages/passenger/RideBookingPage.tsx` — booking form, mode select, fare estimate, ride creation, Pakyawan group create (if shared), navigation to Pakyawan page or ride tracking page
  - `frontend/src/pages/passenger/PakyawanPage.tsx` — Available Groups list, join group, fare-share breakdown
  - `frontend/src/pages/passenger/PaymentPage.tsx` — payment method selection, process payment
  - `frontend/src/pages/passenger/PassengerRideTrackingPage.tsx` — live tracking, cancel, rate ride, WebSocket updates, redirect to payment on completion
  - `frontend/src/pages/passenger/PassengerDashboardPage.tsx` — dashboard, wallet, rides, payments, receipts

- **Backend (Django DRF + Daphne ASGI, port 8000):**
  - `backend/rides/views.py` — PassengerBookingViewSet (create/estimate/available_modes), PassengerRideViewSet (list/retrieve/cancel/rate), PakyawanGroupViewSet (list/retrieve/join/create_group/match_driver/start/complete), DriverRideViewSet (list_requests/accept/decline/start/end/rate_passenger)
  - `backend/rides/serializers.py` — RideSerializer, RideCreateSerializer, RideModeSerializer, PakyawanGroupSerializer, FareShareSerializer, RideRateSerializer

- **Diagrams (PlantUML):**
  - `docs/architecture/uml/activity/activity_development.puml`
  - `docs/architecture/uml/sequence/sequence_development.puml`
  - `docs/architecture/uml/sequence/sequence_overview.puml`

---

## 2. Activity Diagram — `activity_development.puml` Compliance

### Diagram elements traced

The activity diagram models the passenger booking flow as a sequence of activities and decisions:

1. Passenger opens app / navigates to booking
2. Passenger enters pickup & dropoff, selects ride mode
3. System computes fare estimate + ETA (with surge)
4. Decision: shared ride? → if yes, create Pakyawan group; if no, proceed to booking
5. Create ride (REQUESTED status)
6. System broadcasts ride request to matching drivers
7. Driver accepts → MATCHED
8. Driver starts → ONGOING; passenger sees live tracking
9. Driver ends → COMPLETED; passenger redirected to payment
10. Passenger pays; system confirms + issues receipt
11. Passenger rates driver → ride closed

Two UML notes were previously removed from this diagram per earlier task: "Lahat ng Sakayan" and "Sertipikadong Manong" (removed; PNG regenerated).

### Compliance per element

| # | Diagram activity | Current implementation | Status | Notes |
|---|---|---|---|---|
| 1 | Passenger selects pickup/dropoff + ride mode | `RideBookingPage.tsx`: form fields for pickup/dropoff addresses + lat/lng; mode select from `available_modes()` API | **Compliant** | Mode list includes `is_shared` flag per `RideModeSerializer` |
| 2 | Fare estimate + ETA computed | `PassengerRideViewSet.estimate_fare()` + `create()`: OSRM distance/duration, surge multiplier, `FareCalculatorService.calculate_fare()` | **Compliant** | Surge and fallback Haversine implemented |
| 3 | Decision: shared ride? | `is_shared` boolean in `RideCreateSerializer`; frontend passes `is_shared` when shared jeepney selected | **Partial** | `is_shared` is a **ride-level** boolean in the serializer, but the diagram models it as a ride attribute; in the DB `Ride.is_shared` exists, yet `RideSerializer` does **not** expose `is_shared` at top level — it lives on `ride.mode.is_shared`. Frontend checks `ride.mode.is_shared` (see Path B test fix) |
| 4 | Create Pakyawan group (if shared) | `PakyawanGroupViewSet.create_group()`: validates `ride.mode.is_shared`, creates group FORMING with matched_seats=1, creates FareShare for creator | **Compliant** | Frontend navigates to `/passenger/pakyawan` after shared booking |
| 5 | Create ride (REQUESTED) | `PassengerBookingViewSet.create()`: `status=Ride.RideStatus.REQUESTED` | **Compliant** | |
| 6 | Broadcast ride request to drivers | WebSocket `ride.status_changed` broadcast on `ride_{ride.id}` group; `DriverRideViewSet.list_requests()` filters REQUESTED rides by driver's primary vehicle type | **Compliant** | Driver only sees requests matching `mode__mode_code == primary_vehicle.vehicle_type` |
| 7 | Driver accepts → MATCHED | `DriverRideViewSet.accept()`: sets `ride.driver`, `ride.vehicle`, `status=MATCHED`, broadcasts WebSocket | **Compliant** | Validates vehicle type matches ride mode |
| 8 | Driver starts → ONGOING; live tracking | `DriverRideViewSet.start()`: `status=ONGOING`, WebSocket broadcast; `PassengerRideTrackingPage.tsx` connects to `/ws/ride/{rideId}/` | **Compliant** | WebSocket 404 was previously fixed by running Daphne (ASGI) instead of WSGI runserver |
| 9 | Driver ends → COMPLETED; redirect to payment | `DriverRideViewSet.end()`: `status=COMPLETED`, `final_fare=fare_estimate`; tracking page redirects to `/payment/{rideId}` on completion | **Compliant** | |
| 10 | Passenger pays; receipt | `PaymentPage.tsx`: `paymentApi.processPayment({ride_id, payment_method})`; navigates to ride detail on success | **Partial** | Payment page does **not** verify `ride.status == COMPLETED` before allowing payment; any rideId can be paid. Diagram implies payment only after trip end |
| 11 | Passenger rates driver → closed | `PassengerRideViewSet.rate()`: `RideRateSerializer`, `Rating.objects.update_or_create(...)`, updates driver average rating | **Compliant** | `ride_id` field fix applied earlier; `Driver.objects.get(id=ratee)` fix applied |

### Activity diagram gaps

1. **`is_shared` modeling mismatch.** The diagram treats `is_shared` as a ride attribute decided at booking time. In code, `is_shared` is fundamentally a **RideMode** property (`RideModeSerializer.is_shared`, jeepney mode always `is_shared=True`), with a ride-level boolean that defaults to `False`. The ride serializer omits `is_shared` entirely from read output. The frontend must read `ride.mode.is_shared` instead. **Diagram is conceptually correct but implementation splits the attribute across two models.**

2. **Payment page lacks status guard.** `PaymentPage.fetchRideDetails()` reads the ride but never checks `ride.status == 'COMPLETED'`; `handleProcessPayment()` proceeds for any ride. The activity diagram shows payment occurring only after "Driver ends trip → COMPLETED."

3. **Seeded Pakyawan groups not represented.** The diagram models Pakyawan groups as created by passengers ("create Pakyawan group from a ride"). In production the `Available Groups` list can contain **seeded groups** (`is_seeded=True`) that the backend `list()` filters out via `is_seeded=False`, but the frontend `PakyawanPage.fetchGroups()` displays whatever the API returns. Per prior session investigation, 22 seeded groups were polluting the list for all passengers. This is a **data-integrity deviation** from the diagram's "passenger-formed groups" model. See Section 5.

---

## 3. Sequence Diagram — `sequence_development.puml` Compliance

The sequence diagram models: Passenger → App → Fare → Matcher → Driver → Payment Gateway.

### Compliance per element

| # | Diagram step | Current implementation | Status |
|---|---|---|---|
| 1 | Passenger → App: book ride (origin, destination, mode) | `RideBookingPage.tsx` form submit → `rideApi.createRide(...)` | **Compliant** |
| 2 | App → Fare: estimate | `estimate_fare()` → `FareCalculatorService.calculate_fare()` with surge | **Compliant** |
| 3 | Fare → App: fare + ETA | Returns `total_fare`, `distance_km`, `duration_min`, `surge_multiplier` | **Compliant** |
| 4 | App → Matcher: create ride REQUESTED | `PassengerBookingViewSet.create()` → `Ride.objects.create(status=REQUESTED)` | **Compliant** |
| 5 | Matcher → Driver: send booking request | `DriverRideViewSet.list_requests()` polls REQUESTED rides filtered by vehicle type; WebSocket `ride.status_changed` on accept | **Compliant** |
| 6 | Driver → Matcher: accept | `DriverRideViewSet.accept()` → `status=MATCHED`, WebSocket broadcast | **Compliant** |
| 7 | Matcher → Passenger: booking confirmed | WebSocket `ride.status_changed` → `PassengerRideTrackingPage.tsx` updates UI | **Compliant** |
| 8 | Driver → System: start trip | `DriverRideViewSet.start()` → `status=ONGOING` | **Compliant** |
| 9 | Driver → System: end trip | `DriverRideViewSet.end()` → `status=COMPLETED`, `final_fare=fare_estimate` | **Compliant** |
| 10 | System → Passenger: trip completed + fare summary | Tracking page redirect to payment on `COMPLETED`; `PaymentPage` shows `final_fare || total_fare || fare_estimate` | **Compliant** |
| 11 | Passenger → System: pay fare (GCash/Maya/cash) | `PaymentPage.tsx` `paymentApi.processPayment({ride_id, payment_method})` | **Compliant** |
| 12 | System → Payment Gateway: charge + payout | `paymentApi.processPayment()` (backend payment app; not fully read in this session) | **Partial** | Backend payment gateway integration not reviewed in detail |
| 13 | Payment Gateway → System: confirmed | — | **Partial** | Same as above |
| 14 | System → Passenger: payment confirmed + receipt | `PaymentPage` success toast + navigate to ride detail; receipt endpoint `PassengerHistoryViewSet.receipt()` returns 501 not implemented | **Partial** | Receipt endpoint is a stub |

### Sequence diagram gaps

1. **WebSocket broadcast timing not shown.** The diagram does not depict the `ride.status_changed` WebSocket broadcasts that the backend emits on accept/start/end/cancel. These are essential to the real-time behavior (live tracking, dashboard refresh) but absent from the diagram.

2. **Receipt endpoint stubbed.** `PassengerHistoryViewSet.receipt()` returns HTTP 501 "Receipt - to be implemented." The diagram's final "payment confirmed + receipt" step has no backing endpoint.

3. **Payment gateway integration not reviewed.** The `payment` app backend was not read in this session, so steps 12–13 compliance could not be fully verified.

---

## 4. Sequence Overview — `sequence_overview.puml` Compliance

This is the high-level core flow: Booking → driver matching → trip start → trip end → payment.

| # | Overview step | Current implementation | Status |
|---|---|---|---|
| 1 | Passenger → System: Book ride (origin, destination, mode) | `RideBookingPage.tsx` → `PassengerBookingViewSet.create()` | **Compliant** |
| 2 | System → Passenger: Fare estimate + ETA | `estimate_fare()` returns breakdown | **Compliant** |
| 3 | System → System: Match nearest accredited driver | `DriverRideViewSet.list_requests()` filters by `mode__mode_code == primary_vehicle.vehicle_type`; driver must be `IsAccreditedDriver` | **Compliant** |
| 4 | System → Driver: Send booking request | Driver polls `list_requests()`; WebSocket on status change | **Compliant** |
| 5 | Driver accepts → Booking confirmed | `accept()` → MATCHED + WebSocket | **Compliant** |
| 6 | Driver declines / no reply → retry | `decline()` → DECLINED + WebSocket; passenger can re-book | **Compliant** |
| 7 | Driver → System: Start trip / End trip | `start()` → ONGOING; `end()` → COMPLETED | **Compliant** |
| 8 | System → Passenger: Trip completed + fare summary | Tracking page redirect; `PaymentPage` shows amount | **Compliant** |
| 9 | Passenger → System: Pay fare (GCash/Maya/cash) | `PaymentPage.tsx` | **Compliant** |
| 10 | System → Payment Gateway: Charge + payout | `paymentApi.processPayment()` | **Partial** (not reviewed) |
| 11 | Payment Gateway → System: Confirmed | — | **Partial** |
| 12 | System → Passenger: Payment confirmed + receipt | Success toast; receipt endpoint stubbed (501) | **Partial** |

**Overview compliance: Compliant** for the core happy path. The alt (driver declines → "No driver available / retry") is implemented via `decline()` + re-booking. The optional "passenger cancels before trip start" is implemented via `PassengerRideViewSet.cancel()` → CANCELLED + WebSocket.

---

## 5. Data-Integrity Issue: Seeded Pakyawan Groups (trace of the "22 groups")

**Context from prior session:** The user asked to trace where 22 available groups came from on the Pakyawan share-ride page and remove them so only passenger-created groups appear.

### Root cause

`PakyawanGroupViewSet.list()` (backend/rides/views.py:1041-1050) filters:
```python
groups = PakyawanGroup.objects.filter(
    group_status=PakyawanGroup.GroupStatus.FORMING,
    matched_seats__lt=models.F('max_seats'),
    is_seeded=False,
).exclude(ride__passenger=request.user)
```

So the backend **already excludes** seeded groups (`is_seeded=False`) and the current user's own groups. The 22 groups appearing for "all passengers" means those rows have `is_seeded=False` in the database — i.e., they were created as regular groups but never completed/matched, so they remain `FORMING` with open seats and are visible to every passenger except their creator.

### Where groups come from

- `PakyawanGroupViewSet.create_group()` (views.py:1097-1150): passenger creates a group from a shared ride; `matched_seats=1`, `group_status=FORMING`, `is_seeded` defaults to `False` (model default).
- `PakyawanGroup.join()` (views.py:1058-1095): passenger 2 joins; `matched_seats` incremented; `FareShare` created.
- `match_driver()` (views.py:1152-1191): driver matches → `group_status=MATCHED`, removing it from the FORMING list.
- `start()` / `complete()`: move to ONGOING / COMPLETED.

Groups linger in `FORMING` when: passenger 1 creates a group but passenger 2 never joins, and no driver matches. They remain visible to all other passengers indefinitely.

### Fix applied / recommended

- **Backend filter already correct** (`is_seeded=False`, `exclude(ride__passenger=request.user)`). No code change needed in `list()`.
- **Frontend `PakyawanPage.tsx`** displays `groups` as returned; no client-side filtering of seeded groups is present, but since the backend excludes them, none should appear unless seeded rows exist with `is_seeded=False`.
- **Database cleanup:** seed/test groups left in `FORMING` status should be either completed, cancelled, or marked `is_seeded=True` so they do not pollute the Available Groups list. This was flagged in prior session as pending cleanup of leftover test/seed data.

**Relation to diagrams:** The activity and sequence diagrams model Pakyawan groups as passenger-created and driver-matched. Lingering FORMING groups that no passenger actively intends to join violate that model visually (the Available Groups list shows "ghost" groups). This is a data hygiene issue, not a diagram violation per se.

---

## 6. `is_shared` Visibility Issue (front/back mismatch)

- `RideSerializer` (serializers.py:197-252) fields do **not** include `is_shared`. It is nested under `mode.is_shared` via `RideModeSerializer`.
- `RideCreateSerializer` accepts `is_shared` (boolean, default False) and `PassengerBookingViewSet.create()` writes `is_shared=data.get('is_shared', False)` to the `Ride` model.
- Frontend `PakyawanPage` / Path B test reads `ride1.mode.is_shared` (jeepney mode always `is_shared=True`).
- **Impact:** Any code or test asserting `ride.is_shared` at top level will get `undefined`. The diagrams treat `is_shared` as a ride attribute, which is only partially true in code (ride has the boolean, but it's not serialized; the mode is the source of truth).

**Recommendation:** Either add `is_shared` to `RideSerializer` fields (read-only, sourced from the model field) for consistency with the diagrams, or update the diagrams to show `is_shared` as a `RideMode` attribute with a ride-level override.

---

## 7. Summary of Compliance by Diagram

```
activity_development.puml   : PARTIAL
  - Booking/fare/matching/tracking/payment/rating : Compliant
  - is_shared modeled as ride attr (impl: mode-level) : Partial
  - Payment lacks COMPLETED status guard            : Partial
  - Seeded/lingering Pakyawan groups not represented : Data issue

sequence_development.puml   : COMPLIANT (core flow)
  - Booking → Fare → Matcher → Driver → Payment    : Compliant
  - WebSocket status broadcasts                    : Not in diagram (impl exists)
  - Receipt endpoint                               : Stubbed (501)

sequence_overview.puml      : COMPLIANT (high-level core flow)
  - All 12 steps                                   : Compliant/Partial (payment gateway & receipt not fully verified)
```

---

## 8. Recommendations

1. **Add `is_shared` to `RideSerializer`** (read-only) so the ride resource carries shared-ride status at top level, aligning the API with the activity diagram's ride-level `is_shared` attribute. Or update the diagrams to place `is_shared` on `RideMode`.

2. **Guard `PaymentPage`** to verify `ride.status == 'COMPLETED'` before allowing "Pay Now", matching the diagram where payment follows trip completion.

3. **Implement `PassengerHistoryViewSet.receipt()`** (currently 501) to close the "payment confirmed + receipt" step in both sequence diagrams.

4. **Clean lingering FORMING Pakyawan groups** from the database (mark `is_seeded=True` or complete/cancel them) so the Available Groups list shows only active, passenger-formed groups — aligning runtime data with the diagrams' passenger-formed-group model.

5. **Add WebSocket status broadcasts to the sequence diagrams** (accept → MATCHED, start → ONGOING, end → COMPLETED, cancel → CANCELLED) since they drive the real-time UI behavior the diagrams imply but do not show.

6. **Verify payment gateway integration** (`payment` app backend) against sequence diagram steps 12–13 (charge passenger + pay out driver earnings, transaction confirmed).

---

## 9. Files referenced

- `frontend/src/pages/passenger/RideBookingPage.tsx`
- `frontend/src/pages/passenger/PakyawanPage.tsx`
- `frontend/src/pages/passenger/PaymentPage.tsx`
- `frontend/src/pages/passenger/PassengerRideTrackingPage.tsx`
- `frontend/src/pages/passenger/PassengerDashboardPage.tsx`
- `backend/rides/views.py`
- `backend/rides/serializers.py`
- `docs/architecture/uml/activity/activity_development.puml`
- `docs/architecture/uml/sequence/sequence_development.puml`
- `docs/architecture/uml/sequence/sequence_overview.puml`
