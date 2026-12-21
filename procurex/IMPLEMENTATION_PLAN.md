# ProcureX Prioritized Implementation Plan

This plan is for approval before application source changes. It is based on source review and static/build evidence, not runtime-confirmed defects.

## P0 — Critical security/data integrity candidates

1. **Verify and fix requisition object-level authorization**
   - Problem: requester detail access may not be restricted to owned requisitions.
   - Evidence: `GET /api/requisitions/:id` has authentication only.
   - Proposed correction: requester ownership check; approver/finance role access according to documented requirements.
   - Verification: requester A/B, approver, finance API tests.

2. **Protect critical procurement state transitions**
   - Problem: approval, PO creation, GRNs, and invoices use read/check/save sequences with no apparent transactions or locking.
   - Proposed correction: transactions or atomic operations where MongoDB topology supports them, plus optimistic concurrency or idempotency for duplicate/repeated actions.
   - Verification: concurrent operation tests against disposable test data/database.

## P1 — Major validation and workflow candidates

1. **Harden GRN validation**
   - Validate finite positive quantities, duplicate lines, PO membership, cumulative received quantities, and PO status.
   - Add server-side tests for over-receipt and partial receipt.

2. **Harden invoice and three-way-match validation**
   - Validate PO line membership, finite quantities/prices, duplicate invoice lines, and omitted/extra lines according to documented business rules.
   - Confirm match behavior with mismatches and add API tests.

3. **Harden PO creation**
   - Prevent duplicate PO creation for a requisition and handle PO number generation safely.
   - Verify count-based PO numbering under concurrency.

4. **Complete route/role matrix tests**
   - Test every endpoint across requester, approver, and finance identities.
   - Include inactive users, missing records, invalid IDs, and cross-user access.

## P2 — Reliability, security, and usability

1. Add `.env.example` templates without secrets.
2. Evaluate/add rate limiting and brute-force protection.
3. Evaluate security headers and production CORS.
4. Add application-level tests and CI scripts.
5. Review local-storage session handling and 401 behavior.
6. Split or otherwise optimize the frontend bundle if justified after page-level profiling.

## P3 — Documentation and optional improvements

1. Maintain architecture, bug, test, security, deployment, and changelog documents.
2. Improve user-facing validation/loading/error states based on runtime findings.
3. Document backup/recovery and monitoring.

## Required Approval Gate

No application source changes should be made until the user approves a P0/P1 implementation batch. The first batch should be limited to the smallest set of confirmed, testable defects.
