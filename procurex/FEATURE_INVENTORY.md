# ProcureX Feature Inventory

Status values are based on source review and build evidence. “NOT VERIFIED” means source exists but end-to-end runtime behavior was not exercised.

| Feature | Frontend | Backend endpoint(s) | Model(s) | Auth/Roles | Status |
|---|---|---|---|---|---|
| Login/session | `Login`, `AuthContext` | `POST /api/auth/login`, `GET /api/auth/me` | `User` | Public login; authenticated `/me` | NOT VERIFIED |
| Requisition list/create | `Requisitions` | `GET/POST /api/requisitions` | `Requisition`, `Product`, `User` | Authenticated; create requester | PARTIALLY IMPLEMENTED |
| Requisition detail | `Requisitions`/API usage | `GET /api/requisitions/:id` | `Requisition` | Authenticated | NOT VERIFIED |
| Approval queue/decision | `Approvals` | `GET /api/requisitions/queue`, `POST /api/requisitions/:id/decision` | `Requisition`, `User` | Approver/finance | NOT VERIFIED |
| Vendor management | `Vendors` | `GET/POST /api/vendors` | `Vendor` | Read authenticated; create finance | NOT VERIFIED |
| Purchase order list/detail/create | `PurchaseOrders` | `GET/POST /api/purchase-orders`, `GET /api/purchase-orders/:id` | `PurchaseOrder`, `Requisition`, `Vendor`, `GoodsReceipt`, `Invoice` | Authenticated read; create finance | NOT VERIFIED |
| Goods receipt/GRN | `PurchaseOrders` or detail UI | `POST /api/grns` | `GoodsReceipt`, `PurchaseOrder` | Requester/finance | PARTIALLY IMPLEMENTED |
| Invoice entry/matching | `PurchaseOrders`/detail UI | `GET/POST /api/invoices` | `Invoice`, `PurchaseOrder`, `GoodsReceipt` | Read finance/approver; create finance | PARTIALLY IMPLEMENTED |
| Reports | `Reports` | `GET /api/reports/summary` | Requisition/PO/Invoice data | Approver/finance | NOT VERIFIED |
| Employee management | `Employees` | `GET/POST/PATCH /api/users`, status PATCH | `User` | Approver | NOT VERIFIED |
| Product management | API/client use to be verified | `GET/POST/PATCH /api/products` | `Product` | Read authenticated; write finance | NOT VERIFIED |
| Health check | None | `GET /api/health` | None | Public | IMPLEMENTED (source) |

## Automated Testing Status

- Frontend package scripts: `dev`, `build`, `preview`; no test runner/script.
- Backend package scripts: `start`, `dev`, `seed`; no test runner/script.
- No test files or test configuration were identified in the initial repository scan.
