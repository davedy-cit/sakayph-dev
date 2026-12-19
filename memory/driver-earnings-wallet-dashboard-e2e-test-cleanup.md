---
name: driver-earnings-wallet-dashboard-e2e-test-cleanup
description: Test data cleanup procedure for driver earnings/wallet/dashboard E2E tests
metadata:
  node_type: memory
  type: reference
  originSessionId: c6ae28bd-5bec-44f3-a98f-1b747ad9d74c
  modified: 2026-12-19T20:55:49.000Z
---

All 6 E2E tests pass at `frontend/e2e/driver-earnings-wallet-dashboard.spec.ts`. After running the tests, clean up test data for driver +639210000002 (user ID: `4d967249a395426a87d7db5f0d88dd65`, Juan Dela Cruz Jr):

**MySQL connection**: `mysql -h 127.0.0.1 -P 3307 -u sakayph -psakayph123 sakayph`

**Cleanup steps** (delete in dependency order with `FOREIGN_KEY_CHECKS=0`):
1. `start_votes_votes` — references start_votes
2. `start_votes` — references pakyawan_groups
3. `fare_shares` — references pakyawan_groups (column: `group_id`)
4. `pakyawan_groups` — references rides
5. `ratings` — references rides
6. `receipts` — references payments
7. `payments` — references rides
8. `ride_legs` — references rides
9. `driver_earnings` — references drivers
10. `payouts` — references drivers
11. `rides` — where `driver_id = '4d967249a395426a87d7db5f0d88dd65'`
12. Reset `drivers.total_trips = 0` and `drivers.rating = 0.0`

**Verification**: All counts should return 0 after cleanup. Driver +639210000002 user account is preserved.

**Related memories**: [[driver-reports-earnings-e2e-tests]], [[driver-wallet-earnings-payout-layout]], [[pakyawan-fare-breakdown-e2e-tests]]
