# Residual Test Data Report — Pakyawan Scope Changes E2E Tests

**Date:** 2026-12-17
**Spec:** `frontend/e2e/pakyawan-scope-changes.spec.ts` (commit 3eee025)
**Test run:** All 14 tests passed (PASS 14, FAIL 0)
**Backend:** Django DRF on port 8000 (Daphne ASGI), Redis on 6379

---

## Summary

After running the full Pakyawan scope changes E2E test suite (TC-1 through TC-9, serial mode), all Pakyawan groups and driver rides are properly cleaned up by the `test.afterEach` hook. However, **7 REQUESTED (unmatched) passenger rides remain in the database** across 2 users — these are residual test data left behind by cleanup gaps in the spec.

---

## Residual Data by User

### Sofia Garcia (+639210000011) — Group Creator / Owner

| Metric | Count |
|--------|-------|
| Total rides | 41 |
| Cancelled rides | 38 (cleaned up) |
| REQUESTED rides (residual) | **3** |
| Pakyawan groups | 0 (all cancelled in cleanup) |

**Residual REQUESTED rides (no driver assigned):**

| Ride ID | Status | Requested At |
|---------|--------|--------------|
| 83320bad-6f11-4867-a89b-023fdd0af991 | requested | 2026-12-17T16:51:40 |
| 574fec2f-1bf3-4696-9781-2bdb68c48698 | requested | 2026-12-17T16:52:26 |
| 9066f418-23af-46c1-8166-84845ff1a3d9 | requested | 2026-12-17T16:53:19 |

### Ranel Diabordo / coco (+639210000013) — Joining Passenger

| Metric | Count |
|--------|-------|
| Total rides | 5 |
| Cancelled rides | 1 (cleaned up) |
| REQUESTED rides (residual) | **4** |
| Pakyawan groups | 0 (all cancelled in cleanup) |

**Residual REQUESTED rides (no driver assigned):**

| Ride ID | Status | Requested At |
|---------|--------|--------------|
| 3863c712-2bab-47bd-8245-393b4bf3ff22 | requested | 2026-12-17T16:56:39 |
| 4957f28f-37d6-450b-8528-c03fb0468f73 | requested | 2026-12-17T16:56:45 |
| 53c76718-94ba-4c82-8035-99a3d7870d30 | requested | 2026-12-17T16:57:58 |
| 61dd396b-0d13-432f-a1b2-f3a72c4bfeec | requested | 2026-12-17T16:58:05 |

### Mark Bautista (+639210000012)

| Metric | Count |
|--------|-------|
| Total rides | 0 |
| Pakyawan groups | 0 |

Note: Mark is not used in the tests — `THIRD_PASSENGER_PHONE` (+639210000013, Ranel) is the "coco" user in TC-7 and TC-8.

### Juan Dela Cruz Jr / Driver (+639210000002)

| Metric | Count |
|--------|-------|
| Total active rides | 0 |

All driver-side rides are properly cleaned up by the `afterEach` driver ride cancellation loop.

---

## Cleanup Gaps Identified

### Gap 1: coco/Ranel's rides not tracked in cleanupResources

In **TC-7** (line 785) and **TC-8 test 1** (line 846), the spec calls:

```ts
await bookJeepneyRide(request, cocoTokens.access_token, true);
```

This creates a shared ride for Ranel (coco) that is **never added to `cleanupResources`** and **never cancelled** in `afterEach`. The `cleanupResources` array only tracks `{ groupId, ownerToken }` — coco's ride IDs are never recorded.

**Residual:** 2 REQUESTED rides for Ranel (TC-7 + TC-8 test 1).

### Gap 2: Cancelled Pakyawan group rides not automatically cancelled

When `cancelGroup()` is called in `afterEach` for each entry in `cleanupResources`, it only calls `POST /passenger/pakyawan/groups/{groupId}/cancel/`. This cancels the group but **does not cancel the underlying ride** if it was never matched to a driver (still in REQUESTED status).

Affected tests:
- **TC-7**: formingGroup ride — group created but never matched to driver; group cancelled in cleanup, ride stays REQUESTED
- **TC-8 test 2** (positive control): forming group ride — group created, coco joins via UI, group cancelled in cleanup, ride stays REQUESTED

**Residual:** At least 1 REQUESTED ride for Sofia per affected test.

### Gap 3: No passenger-side ride cleanup in afterEach

The `afterEach` hook only cancels **driver** active rides (via `GET /api/v1/driver/rides/`). It does not cancel **passenger** rides that are still REQUESTED and unmatched. Any passenger-created ride that never gets matched to a driver and is not part of a tracked group will persist.

---

## Mapping Residual Rides to Test Cases

| Test | Action | Ride Created | Tracked in cleanupResources? | Cancelled in afterEach? | Residual? |
|------|--------|-------------|------------------------------|------------------------|-----------|
| TC-1 | bookJeepneyRide + group + matchDriver | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |
| TC-2 | bookJeepneyRide (non-shared) + accept | Sofia ride | No | Yes (driver ride cancellation) | No |
| TC-3 | bookJeepneyRide + group + matchDriver | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |
| TC-4 | bookJeepneyRide + group + matchDriver | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |
| TC-5 (×3) | bookJeepneyRide + group + matchDriver (+start) | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |
| TC-6 (×2) | bookJeepneyRide + group + matchDriver | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |
| TC-7 | bookJeepneyRide + formingGroup (no match) | Sofia ride | Yes (via groupId) | No (group cancelled, ride not) | **Yes** |
| TC-7 | bookJeepneyRide (coco) | Ranel ride | **No** | **No** | **Yes** |
| TC-8 test 1 | bookJeepneyRide + group + matchDriver | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |
| TC-8 test 1 | bookJeepneyRide (coco) | Ranel ride | **No** | **No** | **Yes** |
| TC-8 test 2 | bookJeepneyRide + formingGroup (coco joins via UI) | Sofia ride | Yes (via groupId) | No (group cancelled, ride not) | **Yes** |
| TC-9 (×2) | bookJeepneyRide + group + matchDriver (+start) | Sofia ride | Yes (via groupId) | Yes (driver ride cancellation) | No |

---

## Recommendations

### 1. Track coco's rides in cleanupResources

Add `rideId` to coco's bookings in TC-7 and TC-8 test 1, push to `cleanupResources`, and cancel those rides in `afterEach`:

```ts
// In TC-7, after line 785:
const cocoRide = await bookJeepneyRide(request, cocoTokens.access_token, true);
// track for cleanup (add rideId to cleanupResources type)

// In afterEach, also cancel passenger REQUESTED rides:
for (const { rideId, ownerToken } of cleanupResources) {
  if (rideId) {
    await request.post(`${API_BASE}/passenger/rides/${rideId}/cancel/`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
  }
}
```

### 2. Cancel underlying ride when cancelling a Pakyawan group

When `cancelGroup()` is called, also cancel the associated ride if it's still REQUESTED/unmatched. This can be done either in the backend (cascade cancel) or in the spec's cleanup:

```ts
async function cancelGroup(request, token, groupId, rideId?) {
  try {
    await request.post(`${PAKYAWAN_GROUPS}${groupId}/cancel/`, { ... });
    if (rideId) {
      await request.post(`${API_BASE}/passenger/rides/${rideId}/cancel/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch { /* best-effort */ }
}
```

### 3. Add passenger ride sweep to afterEach

As a safety net, add a passenger-side ride cancellation sweep in `afterEach` similar to the driver sweep, targeting REQUESTED rides owned by the test users:

```ts
const passengerResp = await request.get(`${API_BASE}/passenger/rides/`, {
  headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
});
const rides = passengerResp.rides || passengerResp;
for (const ride of rides) {
  if (ride.status === 'requested') {
    await request.post(`${API_BASE}/passenger/rides/${ride.id}/cancel/`, { ... });
  }
}
```

---

## Files Referenced

- `frontend/e2e/pakyawan-scope-changes.spec.ts` — the E2E spec with cleanup gaps
- `frontend/e2e/pakyawan-scope-changes-test-scoping.html` — HTML scoping document (commit 3eee025)
- `docs/ERROR_LOG.md` — error log entry #122 (commit c856b34)
- `memory/pakyawan-scope-changes-test-fixes.md` — memory of test fixes (commit c856b34)
- `file_creation_report.md` — Phase 71 entries (orders 521-523, commit c856b34)