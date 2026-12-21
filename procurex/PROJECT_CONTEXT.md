# ProcureX Project Context

## Verified Repository State

- Repository root: `d:\Internship Dpo\procurex\procurex`
- Frontend: React 18, Vite 5, React Router 6, Tailwind CSS, Axios, Recharts, Socket.IO client.
- Backend: Node.js/Express, Mongoose/MongoDB, JWT, bcrypt, Socket.IO.
- The project README describes the application as a procurement system covering requisition, multi-level approval, purchase orders, goods receipts, invoice three-way matching, and reports.
- No frontend or backend test scripts are currently declared.
- No `.env.example` files were found in the repository.

## Runtime Entry Points

- Frontend: `client/src/main.jsx`
- Frontend route composition: `client/src/App.jsx`
- Backend: `server/server.js`
- Backend database connection: `server/config/db.js`
- Backend API mount points are under `/api`:
  - `/api/auth`
  - `/api/vendors`
  - `/api/requisitions`
  - `/api/purchase-orders`
  - `/api/grns`
  - `/api/invoices`
  - `/api/reports`
  - `/api/users`
  - `/api/products`
  - `/api/health`

## Frontend Modules

The frontend routes are:

- `/login` — Login
- `/requisitions` — requisition list/create
- `/approvals` — approval queue
- `/purchase-orders` — purchase orders
- `/vendors` — vendor management
- `/employees` — employee management
- `/reports` — procurement reports

Shared UI includes `Layout` and `StatusBadge`; authentication state is managed by `AuthContext`.

## Backend Models

`server/models/index.js` defines:

- `User`
- `Vendor`
- `Product`
- `Requisition`
- `PurchaseOrder`
- `GoodsReceipt`
- `Invoice`

## Authentication and Authorization

- JWT authentication is implemented by `server/middleware/auth.js`.
- Role authorization is implemented by `server/middleware/requireRole.js`.
- Implemented roles are `requester`, `approver`, and `finance`.
- Employee management is restricted to approver-role users.

## Procurement Rules Documented in the Repository

The README and workflow define this lifecycle:

1. Employee/requester creates a requisition.
2. Manager/approver decides the requisition.
3. Approved requisitions are converted to purchase orders.
4. Goods are received and recorded as GRNs.
5. Vendor invoices are entered.
6. PO, receipt, and invoice data are checked for a three-way match.
7. Matching invoices proceed to payment/reporting.

Repository-defined approval levels:

- Up to PKR 50,000: approver
- Above 50,000 and up to 500,000: approver, then finance
- Above 500,000: approver, then finance, then finance

Three-way-match rules include:

- Received quantity cannot exceed ordered quantity.
- Invoice lines must exist on the PO.
- Billed quantity cannot exceed received quantity.
- Billed unit price must equal PO unit price.

## Verified Validation Status

- All backend JavaScript files passed `node --check`.
- `npm run build` for the frontend completed successfully.
- Vite emitted a bundle-size warning for the main JavaScript chunk (642.64 kB, 189.54 kB gzip).
- Runtime database/browser/API tests were not performed in this initial pass.
- No automated test suite is declared.
