---
name: pakyawan-scope-changes-test-fixes
description: Pakyawan scope changes E2E test errors and fixes documentation
metadata:
  type: project
---

# Pakyawan Scope Changes E2E Test — Errors and Fixes

## Summary

Created `frontend/e2e/pakyawan-scope-changes.spec.ts` with 14 tests (TC-1 through TC-9) covering all Pakyawan scope change gaps from commit `cd1ca7d`. All 14 tests pass. Three errors were encountered and fixed during test development and execution.

## Error 1: Strict Mode Violation on `getByText('Matching')`

**Test**: TC-3 and TC-4 (Driver and Passenger page badge — Matching vs Closed)

**Error**: `getByText('Matching', { exact: false })` resolved to 3 elements:
1. The badge `<span>` with text exactly "Matching"
2. Parent `<p>` element containing "Matching" as substring
3. Another parent `<p>` element containing "Matching" as substring

This caused Playwright's strict mode violation, failing the test.

**Fix**: Changed selector to `getByText('Matching', { exact: true })` in both TC-3 and TC-4 test blocks so only the badge `<span>` whose text is exactly "Matching" is matched.

**Files**: `frontend/e2e/pakyawan-scope-changes.spec.ts`

## Error 2: `toasts.some is not a function` on NodeList

**Test**: TC-5 and TC-8 (positive control — joining forming group shows success toast)

**Error**: `page.waitForFunction()` predicate threw `TypeError: toasts.some is not a function`.

**Root Cause**: `document.querySelectorAll('[role="alert"]')` returns a `NodeList`, which does not have `.some()` method (only Arrays do).

**Fix**: Wrapped the result with `Array.from()`:
```
const toasts = Array.from(document.querySelectorAll('[role="alert"]'));
```

**Files**: `frontend/e2e/pakyawan-scope-changes.spec.ts`

## Error 3: Stale Driver Active Ride Blocking Serial Mode Tests

**Test**: TC-2 (Driver accepts non-shared ride — regression guard)

**Error**: TC-2 failed with "You already have an active ride" because driver Juan's MATCHED ride from TC-1 remained active in serial mode.

**Root Cause**: `test.afterEach` only cancelled Pakyawan groups via `cancelGroup()`, but did not cancel the driver's active rides. The MATCHED ride persisted into TC-2.

**Fix**: Added driver active ride cancellation to `test.afterEach`:
1. Logs in as driver (+639210000002)
2. Fetches all active rides via `GET /api/v1/driver/rides/`
3. Cancels each ride via `POST /api/v1/driver/rides/{ride_id}/cancel/` (best-effort)

**Files**: `frontend/e2e/pakyawan-scope-changes.spec.ts`

## Verification

- All 14 E2E tests pass (PASS 14, FAIL 0)
- TypeScript compiles cleanly (`npx tsc --noEmit`, no errors)
- Committed as `3eee025` "feat: add Playwright E2E tests for Pakyawan scope changes (commit cd1ca7d)"

**Related**: [[error-log-122]] — ERROR_LOG.md entry #122 with same errors and fixes.