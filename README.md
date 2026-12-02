# POS Frontend

Admin & till portal for the `pos-system` backend (Spring Boot, port 8077). It is a Next.js 15
App Router app styled after `matundasi-frontend` — same sidebar/topbar shell, card/table/modal
design system, and resource-driven CRUD list+form pattern — wired to a point-of-sale /
accounting backend instead of an exploration database.

## Run

```bash
cp .env.example .env.local   # first time only
npm install
npm run dev                  # http://localhost:4700
```

The browser calls `/api/*` on the Next.js server, and `next.config.mjs` forwards it to
`BACKEND_URL`. The backend's CORS config does not include this origin by default, so this
proxy is required. Restart the dev server after changing `BACKEND_URL`.

| Variable | Default | Purpose |
|---|---|---|
| `BACKEND_URL` | `http://localhost:8077` | Spring Boot server that receives the proxied `/api/*` calls |
| `NEXT_PUBLIC_API_URL` | *(empty)* | Leave empty to use the proxy. Set it only if the backend allows CORS for this origin. |
| `NEXT_PUBLIC_AUTH_ENABLED` | `true` | The backend always requires a login; keep this `true` outside of UI-only experiments. |

The backend seeds an `admin` user (role Administrator) on first start if there are no users
yet — see `app.bootstrap.admin-username` / `app.bootstrap.admin-password` in its
`application.properties`. If no password is set, a random one is printed once in its log.

## Structure (same layout as matundasi-frontend)

```
app/
  layout.js                 fonts, icons, theme bootstrap
  login/page.js             login → sessionStorage 'posSession'
  dashboard/layout.js       Sidebar + Navbar + Footer + toasts, auth guard
  dashboard/page.js         overview (sales today/month, profit, stock value, payables, top products)
  dashboard/<module>/page.js        list page (create/edit open in a modal)
components/                 Sidebar, Navbar, ResourceListPage, ResourceFormModal, FormField, …
services/
  interceptor.js            axios instance (JWT header, 401 → refresh/login, unwrap helpers)
  <module>.js                get/getById/create/update/delete (or document-specific calls) for one backend module
lib/
  resources.js              ← one config per "flat" backend module (fields, sections, columns, stats, rules)
  navigation.js              sidebar sections/links, built from resources.js + the bespoke pages below
  variants.js                flattens products → sellable size/colour rows for pickers
  permissions.js, session.js, reportExport.js (Excel/PDF), format.js, …
```

### Generic resources (list + create/edit modal driven by `lib/resources.js`)

Branches, Categories, Units of measure, Customers, Suppliers, Chart of Accounts, Expense
Categories, Permissions, Roles, Users, Expenses, Supplier Payments. Expenses and Supplier
Payments are financial records: they can only be created and **voided** (a `VoidReasonModal`
row action), never edited or deleted in place — matching the backend, which has no
update/delete endpoint for either.

### Bespoke pages

Products, Purchases, Sales, Stock, Journal Entries and Reports have their own
`app/dashboard/<slug>/page.js` (plus a `components/<Name>FormModal.js`) instead of a
`lib/resources.js` entry, because they carry repeating line items (variants, purchase/sale
items, payments, journal lines) and multi-step workflows (draft → received/cancelled,
completed → voided, post → reverse) that the generic single-record form can't express.

- **Products** — a style plus its size/colour variants (SKU, barcode, price override).
- **Purchases** — draft → receive/cancel; items reference product variants.
- **Sales** — the till: pick items (by variant), optional per-line and sale-level discounts,
  split payments (cash may exceed the total; the rest is change), void with a reason.
- **Stock** — levels (with low-stock flag and reorder level), movements, and adjustments
  (opening stock, counts, damage, loss).
- **Journal Entries** — manual double-entry postings (capital, transfers, corrections);
  reversible. Automatic postings from sales/purchases/expenses/payments/adjustments show up
  here read-only.
- **Reports** — trial balance, profit & loss, balance sheet, account ledger.

## Adding a backend module

1. Write `services/<slug>.js` (copy any existing flat service and change `BASE` and the
   function names — they must match what `crud()` in `lib/resources.js` expects:
   `get<Plural>`, `get<Singular>ById`, `create<Singular>`, `update<Singular>`, `delete<Singular>`).
2. Add an entry to the list in `lib/resources.js`, with fields matching the `*Request` record.
3. Add it to `lib/navigation.js` (`r('slug')` for a generic resource).

For anything with repeating line items or a multi-step status workflow, follow the pattern in
`components/PurchaseFormModal.js` / `app/dashboard/purchases/page.js` instead.

## Permissions

The session's `permissions` array (from `/auth/login`'s `user.permissions`) is checked against
the backend's permission catalog (e.g. `SALE_CREATE`, `PRODUCT_MANAGE_STATUS`,
`ACCOUNTING_REPORT`) to decide what's visible. The Administrator role seeded on first start has
every permission.
