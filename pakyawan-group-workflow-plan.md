---
name: pakyawan-group-workflow-plan
description: "Scope, implications, and phased implementation plan for the Pakyawan group ride sharing workflow"
metadata:
  node_type: memory
  type: project
  originSessionId: c6ae28bd-5bec-44f3-a98f-1b747ad9d74c
  modified: 2026-12-16T10:38:18.470Z
---

A Pakyawan group ride sharing workflow plan is documented at `frontend/pakyawan-workflow-plan.html` (HTML, written but not yet published as an artifact — gateway credentials block artifact publishing in this session).

**Proposed workflow (9 steps):** (1) Passenger 1 books shared ride → PakyawanGroup created, redirect to group tracking page; (2) group "forming", members join, FareShare per passenger; (3) driver matches/declines → decline broadcasts "no driver accepted", accept → MATCHED synced to all members; (4) driver "Ask to Start" → StartVote with timer broadcast to all members; (5) passenger vote with timer extensions (max 3x), then 1-min countdown or driver force-start → ONGOING; (6) map animation while ongoing; (7) driver ends ride → COMPLETED; (8) per-passenger payment → FareShare.is_paid=true; (9) rating → receipt per passenger, workflow complete.

**Key architectural decision:** Keep all members on `/passenger/pakyawan/groups/:groupId` as the dedicated group tracking page (do not navigate away to `/passenger/rides/:rideId` on status change).

**Backend changes:** New StartVote + Vote models, FareShare.accepted field, PakyawanGroupViewSet actions (ask-start, vote-start, force-start, accept, decline, pay-share), WebSocket events (start_vote_opened, start_vote_updated, ride_declined, fare_share_paid).

**Frontend changes:** Rewrite PakyawanGroupDetailPage as group tracking page; new components PakyawanStartVoteTimer, PakyawanMemberStatus, FareSharePayButton, PakyawanReceipt; driver dashboard Pakyawan tab; DriverRideTrackingPage "Ask to Start"; new pakyawanApi methods; new types.

**Phases:** Phase 1 core start vote (1–2 wks), Phase 2 group tracking page (1 wk), Phase 3 payment→rating→receipt (1–2 wks).

**Why this approach:** single tracking surface for all members, timer-based start vote prevents driver starting early, reuses existing WebSocket/FareShare/PakyawanGroupViewSet infrastructure, consistent payment→rating→receipt close-out mirroring the private ride flow.

**Why:** user requested scope/analysis/plan before implementing; Pakyawan group notifications were previously broken (driver accept didn't notify all members, joiners redirected to book page) and this plan addresses those root causes.

**How to apply:** Review the HTML file, then implement Phase 1 backend models + viewset actions, then frontend components, iterating per phase.
