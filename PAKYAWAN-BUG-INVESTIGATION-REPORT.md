# Pakyawan Group Ride — Driver Accept Bug Investigation Report

**Date:** 2026-12-17
**Project:** Sakay.ph (MIT CCS670 Capstone)
**Scope:** Pakyawan group ride flow — passenger books jeepney Pakyawan → waits on PakyawanGroupDetailPage → driver accepts → driver redirected to DriverPakyawanTrackingPage → all passengers notified via WebSocket
**Status:** Investigation complete — root cause identified, no fix applied yet

---

## Executive Summary

**Root cause:** Both `DriverPakyawanTrackingPage.tsx` and `PakyawanGroupDetailPage.tsx` handle the WebSocket `status_changed` event by showing a toast notification but **never call `loadAllRef.current()`** to refresh group/ride data. When the driver accepts via the `match_driver` endpoint, the backend correctly broadcasts `status_changed` with `status: 'matched'`, and both driver and passenger pages receive it — but the local React state stays stale (`group.group_status = 'forming'`, `ride.status = 'requested'`). This causes all three observed symptoms: badges stuck on "forming", driver control buttons hidden, map not rendered, and "Waiting for Driver" persisting indefinitely.

**Backend is NOT the bug.** The `match_driver` action correctly sets `Ride.status = 'matched'` and `PakyawanGroup.group_status = 'matched'`, then broadcasts `status_changed`. The defect is entirely frontend-side.

---

## Complete Trace: Passenger Books → Driver Accepts → WebSocket Delivery

### Step 1: Passenger 1 books a Pakyawan group ride (jeepney mode)

Frontend creates a ride with `is_shared=true` and mode `jeepney` (which has `is_shared=true` in the DB). The backend's `PassengerBookingViewSet.create()` (`backend/rides/views.py:67-217`) creates the `Ride` with `status='requested'` and `is_shared=true`.

### Step 2: Pakyawan group created

Frontend calls `PakyawanGroupViewSet.create_group()` (`backend/rides/views.py:1218-1271`), which:
- Validates `ride.mode.is_shared == true`
- Creates `PakyawanGroup` with `group_status='forming'`, `matched_seats=1`
- Creates a `FareShare` for the owner
- Returns 201 with the group

### Step 3: Other passengers join (optional but typical)

Each joining passenger calls `PakyawanGroupViewSet.join()` (`backend/rides/views.py:1143-1215`), which:
- Validates `group_status == 'forming'`
- Calls `group.add_passenger()` (increments `matched_seats`)
- Creates a `FareShare`
- Broadcasts `pakyawan.passenger_joined` via WebSocket

### Step 4: Driver accepts the pakyawan group

Driver calls `PakyawanGroupViewSet.match_driver()` (`backend/rides/views.py:1282-1330`):

```python
# lines 1299-1319
group = PakyawanGroup.objects.select_for_update().get(id=pk)
ride = Ride.objects.select_for_update().get(id=group.ride_id)

# Validates group.group_status == 'forming'

ride.driver = request.user
ride.status = Ride.RideStatus.MATCHED          # 'matched'
ride.matched_at = timezone.now()
ride.save(update_fields=['driver', 'status', 'matched_at'])

group.group_status = PakyawanGroup.GroupStatus.MATCHED  # 'matched'
group.save(update_fields=['group_status'])

# Broadcast to all participants
_broadcast_ride_status(ride, ride.status, group_id=group.id)
```

**`_broadcast_ride_status`** (`backend/rides/views.py:39-58`) sends to channel `ride_{ride.id}`:

```json
{
  "type": "ride.status_changed",
  "ride_id": "...",
  "status": "matched",
  "group_id": "...",
  "timestamp": "..."
}
```

### Step 5: WebSocket consumer delivers to all connected clients

`RideTrackingConsumer.ride_status_changed` (`backend/rides/consumers.py:187-194`) sends to each WebSocket client:

```json
{
  "type": "status_changed",
  "ride_id": "...",
  "status": "matched",
  "timestamp": "..."
}
```

### Step 6: Frontend receives `status_changed` — THE BUG

**DriverPakyawanTrackingPage.tsx** (lines 146-177) and **PakyawanGroupDetailPage.tsx** (lines 165-199) both handle `status_changed` by showing a toast only:

```typescript
if (data.type === 'status_changed') {
  const status = data.status;
  if (status === 'matched') {
    setDeclined(false);
    showToast({ type: 'info', title: 'Ride Matched', message: '...' });
    // ❌ MISSING: loadAllRef.current() — group and ride data never refresh
  }
}
```

Neither page calls `loadAllRef.current()` in the `status_changed` handler. `loadAllRef.current()` is only called for:
- `pakyawan.passenger_joined` / `pakyawan.passenger_left` / `pakyawan.group_cancelled` (both pages)
- `fare_share_paid` (driver page only)

**Result:** The toast appears, but `group.group_status` stays `'forming'` and `ride.status` stays `'requested'` in local React state.

---

## Backend Analysis — Correct Behavior

| Component | File | Lines | Behavior |
|-----------|------|-------|----------|
| `match_driver` action | `backend/rides/views.py` | 1282-1330 | ✅ Sets `ride.status='matched'`, `ride.driver`, `ride.matched_at`; sets `group.group_status='matched'`; broadcasts `status_changed` |
| `_broadcast_ride_status` | `backend/rides/views.py` | 39-58 | ✅ Broadcasts to `ride_{ride.id}` channel with `ride_id`, `status`, `group_id`, `timestamp` |
| `RideTrackingConsumer` | `backend/rides/consumers.py` | 187-194 | ✅ Forwards `status_changed` to all connected WebSocket clients |
| `RideTrackingConsumer.connect` | `backend/rides/consumers.py` | 28-54 | ✅ Authenticates participant (owner, driver, or fare share member) |
| `PakyawanGroup.decline` | `backend/rides/views.py` | 1747-1805 | ✅ Returns group to `forming`, broadcasts `ride.declined` |

**Verdict:** Backend correctly updates both `Ride.status` and `PakyawanGroup.group_status` to `'matched'` and broadcasts the event. No backend fix needed.

---

## Frontend Analysis — The Bug

### DriverPakyawanTrackingPage.tsx

**File:** `frontend/src/pages/driver/DriverPakyawanTrackingPage.tsx`

**WebSocket effect:** lines 107-261

**`status_changed` handler:** lines 146-177 — shows toast for `matched`/`ongoing`/`completed`/`cancelled`, but **no `loadAllRef.current()` call**.

**`loadAllRef.current()` is called for:** `pakyawan.passenger_joined`/`passenger_left`/`group_cancelled` (lines 137-144), `fare_share_paid` (line 195).

**UI elements that depend on fresh `group.group_status` / `ride.status`:**

| UI element | Condition | Line(s) | Effect of stale data |
|------------|-----------|---------|---------------------|
| Group status badge | `group.group_status` | 508-521 | Shows "Forming" instead of "Matched" |
| Start Vote "Ask to Start" | `group.group_status === 'matched' && !startVote` | 650 | Hidden — driver can't open start vote |
| Start Vote "Force Start" | `group.group_status === 'matched'` (inside startVote block) | 676-694 | Hidden |
| Driver Actions "Start Ride" | `group.group_status === 'matched' && !declined` | 733 | Hidden — driver can't start the ride |
| Driver Actions "Decline Group" | `group.group_status === 'matched' && !declined` | 733 | Hidden |
| "Waiting for Driver" card | `['matched','driver_en_route'].includes(ride.status) && !mapDriverPosition` | 577-592 | Shows if ride.status loaded as matched, but persists until driver sends location |
| Live tracking map | `['matched','driver_en_route','ongoing'].includes(ride.status)` | 595-612 | Hidden if ride.status is stale 'requested' |

### PakyawanGroupDetailPage.tsx (passenger side)

**File:** `frontend/src/pages/passenger/PakyawanGroupDetailPage.tsx`

**WebSocket effect:** lines 134-263

**`status_changed` handler:** lines 165-199 — shows toast for `matched`/`ongoing`/`completed`/`cancelled`, but **no `loadAllRef.current()` call**.

**`loadAllRef.current()` is called for:** `pakyawan.passenger_joined`/`passenger_left`/`group_cancelled` (lines 156-163).

**UI elements that depend on fresh `group.group_status` / `ride.status`:**

| UI element | Condition | Line(s) | Effect of stale data |
|------------|-----------|---------|---------------------|
| Header group badge | `group.group_status === 'forming' ? 'info' : 'matched' ? 'success' : ...` | 508-526 | Shows "Forming" instead of "Matched" |
| Group Members badge | `group.group_status.charAt(0).toUpperCase() + ...` | PakyawanGroupMembers.tsx:27-29 | Shows "Forming" instead of "Matched" |
| Live tracking map | `['matched','driver_en_route','ongoing'].includes(ride.status)` | 633-649 | Hidden — no map rendered |
| "Waiting for Driver" card | `['matched','driver_en_route'].includes(ride.status) && !mapDriverPosition` | 615-630 | Not shown if ride.status is stale 'requested'; appears after refresh if mapDriverPosition is null |

---

## Symptom Mapping

### Symptom (a): Driver stuck on infinite "Waiting for Driver", control buttons not visible

**Root cause:** On the driver page, if `group.group_status` was loaded as `'forming'` (stale, before match-driver committed) or if a subsequent `status_changed` event arrives without a reload, the `group.group_status` stays `'forming'`. The Start Vote buttons (line 650) and Driver Actions buttons (line 733) both require `group.group_status === 'matched'`, so they remain hidden.

The "Waiting for Driver" card (lines 577-592) shows when `ride.status` is `'matched'`/`'driver_en_route'` AND `!mapDriverPosition`. It persists indefinitely because:
1. `ride.status` may be `'matched'` from the initial page load (driver just accepted, so ride is matched)
2. `mapDriverPosition` is `null` until the driver sends a `driver_location` WebSocket message
3. No reload happens to change this state

**Fix needed:** Add `loadAllRef.current()` call in the driver page's `status_changed` handler when `status === 'matched'`.

### Symptom (b): Two badge statuses stuck on "forming"

**Root cause:** Both badges depend on `group.group_status`:
1. Header badge (PakyawanGroupDetailPage.tsx lines 508-526 / DriverPakyawanTrackingPage.tsx lines 508-521): uses `group.group_status` to compute `statusLabel` and badge variant
2. Group Members badge (PakyawanGroupMembers.tsx lines 27-29): renders `{group.group_status.charAt(0).toUpperCase() + group.group_status.slice(1)}`

Since `loadAllRef.current()` is never called after `status_changed`, `group.group_status` stays `'forming'` and both badges show "Forming".

**Fix needed:** Add `loadAllRef.current()` call in both pages' `status_changed` handlers.

### Symptom (c): Passenger toast appears, badges don't update, no map, refresh needed

**Root cause:** Same missing `loadAllRef.current()` in PakyawanGroupDetailPage.tsx's `status_changed` handler (lines 165-199):
- Toast shows (line 170-174) ✅
- Badges stay "Forming" (depend on stale `group.group_status`) ❌
- Map not rendered: `['matched','driver_en_route','ongoing'].includes(ride.status)` is false because `ride.status` is stale `'requested'` ❌
- After manual refresh: `loadAllRef.current()` runs on mount (line 128-131), loading fresh data with `group.group_status='matched'` and `ride.status='matched'` — map shows, but "Waiting for Driver" may still show until `mapDriverPosition` receives a location update

**Fix needed:** Add `loadAllRef.current()` call in the passenger page's `status_changed` handler.

---

## Recommended Fixes

### Fix 1: DriverPakyawanTrackingPage.tsx — Add `loadAllRef.current()` in `status_changed` handler

**File:** `frontend/src/pages/driver/DriverPakyawanTrackingPage.tsx`, lines 146-177

**Change:** Add `loadAllRef.current()` call after showing the toast in each `status_changed` branch (or at least once after the toast block):

```typescript
if (data.type === 'status_changed') {
  const status = data.status;
  if (status === 'matched') {
    setDeclined(false);
    showToast({
      type: 'info',
      title: 'Ride Matched',
      message: 'A driver has accepted your pakyawan group ride.',
    });
    loadAllRef.current();  // ← ADD THIS
  } else if (status === 'ongoing') {
    showToast({...});
    setDeclined(false);
    loadAllRef.current();  // ← ADD THIS
  } else if (status === 'completed') {
    showToast({...});
    loadAllRef.current();  // ← ADD THIS
  } else if (status === 'cancelled') {
    showToast({...});
    navigate(`/driver/pakyawan`);
    // loadAllRef not needed — navigating away
  }
}
```

### Fix 2: PakyawanGroupDetailPage.tsx — Add `loadAllRef.current()` in `status_changed` handler

**File:** `frontend/src/pages/passenger/PakyawanGroupDetailPage.tsx`, lines 165-199

**Change:** Add `loadAllRef.current()` call after showing the toast in each `status_changed` branch:

```typescript
if (data.type === 'status_changed') {
  const status = data.status;
  if (status === 'matched') {
    console.log(`[PakyawanGroupDetailPage] Ride matched, staying on group page`);
    showToast({ type: 'info', title: 'Ride Matched', message: 'A driver has accepted your pakyawan group ride.' });
    setDeclined(false);
    loadAllRef.current();  // ← ADD THIS
  } else if (status === 'ongoing') {
    ...
    loadAllRef.current();  // ← ADD THIS
  } else if (status === 'completed') {
    ...
    loadAllRef.current();  // ← ADD THIS
  } else if (status === 'cancelled') {
    ...
    loadAllRef.current();  // ← ADD THIS
  }
}
```

### Why `loadAllRef.current()` and not direct state updates?

The `loadAll()` function (`loadGroup()` → `loadRide()` → `loadFareShares()`) fetches the complete, authoritative group/ride state from the backend. This is the same pattern already used for `pakyawan.passenger_joined`, `pakyawan.passenger_left`, `pakyawan.group_cancelled`, and `fare_share_paid` events. Using `loadAllRef.current()` ensures consistency with the existing refresh pattern and avoids duplicating API logic.

---

## Files Involved

| File | Role | Lines |
|------|------|-------|
| `backend/rides/views.py` | `match_driver` action + `_broadcast_ride_status` | 39-58, 1282-1330 | ✅ Correct, no fix needed |
| `backend/rides/consumers.py` | WebSocket consumer, `ride_status_changed` handler | 187-194 | ✅ Correct, no fix needed |
| `backend/rides/models.py` | `Ride`, `PakyawanGroup` models and status enums | 129-256, 376-436 | ✅ Correct, no fix needed |
| `frontend/src/pages/driver/DriverPakyawanTrackingPage.tsx` | Driver tracking page — **BUG: missing `loadAllRef.current()` in `status_changed`** | 146-177 | ❌ Fix needed |
| `frontend/src/pages/passenger/PakyawanGroupDetailPage.tsx` | Passenger group detail page — **BUG: missing `loadAllRef.current()` in `status_changed`** | 165-199 | ❌ Fix needed |
| `frontend/src/components/pakyawan/PakyawanGroupMembers.tsx` | Group members badge (depends on `group.group_status`) | 27-29 | ✅ Correct UI, stale data is the cause |
| `frontend/src/components/pakyawan/PakyawanGroupCard.tsx` | Group card badge (depends on `group.group_status`) | 39-48, 51-52 | ✅ Correct UI, stale data is the cause |

---

## Evidence from Code Reading

1. **`match_driver` sets both statuses** (`views.py:1311-1316`):
   ```python
   ride.status = Ride.RideStatus.MATCHED
   ...
   group.group_status = PakyawanGroup.GroupStatus.MATCHED
   group.save(update_fields=['group_status'])
   ```

2. **`_broadcast_ride_status` broadcasts to `ride_{ride.id}`** (`views.py:46-54`):
   ```python
   async_to_sync(channel_layer.group_send)(
       f'ride_{ride.id}',
       {'type': 'ride.status_changed', 'ride_id': str(ride.id), 'status': status, ...}
   )
   ```

3. **Consumer forwards `status_changed` to clients** (`consumers.py:187-194`):
   ```typescript
   await self.send(text_data=json.dumps({
       'type': 'status_changed', 'ride_id': event['ride_id'], 'status': event['status'], ...
   }))
   ```

4. **Driver page `status_changed` has no `loadAllRef.current()`** (`DriverPakyawanTrackingPage.tsx:146-177`): confirmed by reading — only toast + `setDeclined(false)`.

5. **Passenger page `status_changed` has no `loadAllRef.current()`** (`PakyawanGroupDetailPage.tsx:165-199`): confirmed by reading — only toast + `setDeclined(false)`.

6. **Other WebSocket events DO call `loadAllRef.current()`** — both pages call it for `pakyawan.passenger_joined`/`passenger_left`/`group_cancelled`, confirming the pattern is known and intentional; `status_changed` was simply overlooked.

---

## Conclusion

The bug is a **frontend-only defect**: both Pakyawan tracking pages fail to refresh group/ride data when receiving the `status_changed` WebSocket event that signals the driver has accepted. The backend correctly updates `Ride.status` to `'matched'` and `PakyawanGroup.group_status` to `'matched'`, then broadcasts the event. Adding `loadAllRef.current()` to the `status_changed` handler in both `DriverPakyawanTrackingPage.tsx` and `PakyawanGroupDetailPage.tsx` will resolve all three observed symptoms.