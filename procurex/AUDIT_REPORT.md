# Initial Evidence-Based Audit Report

## Scope and Method

This is the initial read-only audit. It covers repository structure, package manifests, entry points, models, routes, middleware, services, and build/syntax verification. It does not claim database or browser runtime coverage.

## Confirmed Technical Checks

- Server JavaScript passed `node --check` across non-dependency source files.
- Frontend `npm run build` passed.
- Vite reported a main-bundle size warning:
  - main JS: 642.64 kB minified
  - gzip: 189.54 kB
- No test scripts are declared in either package manifest.
- No `.env.example` files were found.

## Initial Source-Review Findings

### P0/P1 — Object-level authorization and workflow integrity require verification

1. **Requisition detail route lacks ownership/role filtering**
   - Evidence: `server/routes/requisitions.js` `GET /:id` only applies `auth`; it returns any found requisition.
   - Risk: requester may be able to read requisitions belonging to another requester by ID.
   - Status: potential object-level authorization issue; confirm with runtime tests.

2. **Goods receipt quantities are not adequately validated before persistence**
   - Evidence: `server/routes/goodsReceipts.js` checks only for a non-empty array and PO membership, then creates receipt lines using `Number(qty)`.
   - Risks: negative, zero, non-numeric, NaN, duplicate-item, and cumulative quantities exceeding PO quantities may be accepted.
   - Status: potential data-integrity issue; confirm Mongoose behavior and runtime responses.

3. **Concurrent workflow operations are not protected by transactions/locking**
   - Evidence: approval, PO creation, receipt, and invoice operations perform read/check/save sequences without an apparent transaction or optimistic concurrency control.
   - Risk: duplicate POs/status races/concurrent state transitions.
   - Status: needs database/runtime verification and data model review.

### P1 — Requisition and approval edge cases

1. **Approval step mutates embedded state without concurrency protection.**
2. **Requisition detail and list authorization behavior should be tested together.**
3. **PO creation should guard against converting the same requisition repeatedly.** Source currently checks approved status then sets it to ordered; concurrent requests may both pass before one save.

### P1/P2 — Receipt and three-way match validation

1. GRN route should validate finite positive quantities, duplicate lines, cumulative received quantities, and PO quantity limits.
2. Invoice matching should be checked for malformed values and invoice line duplication/omission behavior.
3. Three-way matching service compares item names and strict numeric unit prices; source should be verified for equivalent numeric representations and duplicate/ambiguous catalog lines.

### P2 — Security and deployment

1. CORS is allowlist-oriented, but the exact origins and production configuration require environment review without exposing secrets.
2. No explicit rate limiting or brute-force controls were identified in the initial route scan.
3. Security headers (for example Helmet) were not identified.
4. Socket.IO currently applies CORS origins but does not appear to authenticate socket connections; assess whether exposed events/data require protection.
5. README deployment guidance recommends broad MongoDB network access (`0.0.0.0/0`) and environment values should be production-reviewed.

### P2 — Testing and quality

- No automated tests or test scripts were found.
- No `.env.example` files were found.
- Critical flows cannot be declared passing without database/API/browser evidence.
- Frontend role-based UI restrictions should be compared against backend authorization.

## Runtime/Environment Limitations

- MongoDB connectivity and credentials were not used or exposed.
- Live API endpoints were not exercised.
- Browser interactions were not exercised.
- No destructive security tests or data-changing tests were run.
- The application may contain additional defects not visible in static source review.

## Next Phase

Before source modifications, continue with:

1. Complete route and frontend component/API mapping.
2. Inspect current UI/API payloads and role behavior.
3. Identify testable P0/P1 cases and proposed corrections.
4. Present a prioritized implementation plan and request approval for substantial changes.

## Frontend/API Mapping Review

- `AuthContext` stores the JWT and user in `localStorage` and applies the token through an Axios request interceptor.
- `App.jsx` protects authenticated layout routes only by the presence of `user`; direct URLs are not role-gated at the route level. Navigation hides unauthorized items by role, but backend middleware remains the primary control.
- Frontend pages call the following primary API areas:
  - Requisitions: `/requisitions`
  - Approvals: `/requisitions/queue`, `/requisitions/:id/decision`
  - Purchase orders/GRNs/invoices: `/purchase-orders`, `/grns`, `/invoices`
  - Vendors: `/vendors`
  - Employees: `/users`
  - Reports: `/reports/summary`
- `PurchaseOrders.jsx` combines PO creation, detail loading, GRN entry, and invoice entry in one page/component.
- No frontend test framework or test files were identified.

This static mapping is consistent at a high level, but payload and runtime response behavior remains unverified.
