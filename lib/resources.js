import dayjs from 'dayjs';
import { countDistinct, countWhere, sum } from './format';

import * as branches from '@/services/branches';
import * as stores from '@/services/stores';
import * as branchPrices from '@/services/branchPrices';
import { getProducts } from '@/services/products';
import { loadLocations, locationLabel } from './locations';
import * as categories from '@/services/categories';
import * as uom from '@/services/uom';
import * as customers from '@/services/customers';
import * as suppliers from '@/services/suppliers';
import * as expenseCategories from '@/services/expenseCategories';
import * as permissions from '@/services/permissions';
import * as roles from '@/services/roles';
import * as users from '@/services/users';
import * as expenses from '@/services/expenses';
import * as supplierPayments from '@/services/supplierPayments';
import * as shipments from '@/services/shipments';
import * as supplierIssues from '@/services/supplierIssues';
import { getPurchases } from '@/services/purchases';
import { loadVariantOptions } from './variants';
import ChangePasswordModal from '@/components/ChangePasswordModal';
import VoidReasonModal from '@/components/VoidReasonModal';

/*
 * One entry per "flat" backend module (no line items / workflow states beyond void).
 * Field names, types and validation mirror the Spring Boot request records
 * (modules/<name>/payload/*Request.java). Products, purchases, sales, stock and journal
 * entries have their own bespoke pages under app/dashboard/<slug> because they carry
 * repeating line items and multi-step workflows that this generic list/form can't express.
 *
 * Field types: text | textarea | integer | decimal | date | boolean | select | relation | multirelation | password
 * Column formats: text | number | date | money | chip | bool | relation | status
 */

// ── Field helpers ───────────────────────────────────────────
const text    = (name, label, o = {}) => ({ name, label, type: 'text', maxLength: 255, ...o });
const area    = (name, label, o = {}) => ({ name, label, type: 'textarea', span: 'full', ...o });
const dec     = (name, label, o = {}) => ({ name, label, type: 'decimal', ...o });
const date    = (name, label, o = {}) => ({ name, label, type: 'date', ...o });
const bool    = (name, label, o = {}) => ({ name, label, type: 'boolean', ...o });
const choice  = (name, label, options, o = {}) => ({ name, label, type: 'select', options, ...o });
const rel     = (name, label, ref, o = {}) => ({ name, label, type: 'relation', ref, ...o });
const multi   = (name, label, ref, o = {}) => ({ name, label, type: 'multirelation', ref, span: 'full', ...o });

// Permission names are MODULE_ACTION (e.g. SUPPLIER_PAYMENT_VOID). Longest module prefix wins.
const PERMISSION_MODULES = [
    ['SUPPLIER_PAYMENT', 'Supplier Payments'], ['SUPPLIER_PERFORMANCE', 'Supplier Performance'],
    ['SUPPLIER_ISSUE', 'Supplier Issues'], ['SUMMARY_REPORT', 'Reports'], ['SALE_RETURN', 'Customer Returns'], ['SHIPMENT', 'Shipments'],
    ['EXPENSE_CATEGORY', 'Expense Categories'],
    ['BRANCH_PRICE', 'Branch Prices'], ['BRANCH', 'Branches'], ['STORE', 'Stores'],
    ['CATEGORY', 'Categories'], ['CUSTOMER', 'Customers'], ['DASHBOARD', 'Dashboard'], ['EXPENSE', 'Expenses'],
    ['PERMISSION', 'Permissions'], ['PRODUCT', 'Products'], ['PURCHASE', 'Purchases'],
    ['ROLE', 'Roles'], ['SALE', 'POS / Sales'], ['STOCK', 'Stock'], ['SUPPLIER', 'Suppliers'], ['TRANSFER', 'Stock Transfers'],
    ['UOM', 'Units of Measure'], ['USER', 'Users'],
];
const titleCase = (s) => s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
const permissionModule = (name) => {
    const n = String(name);
    const hit = PERMISSION_MODULES.find(([prefix]) => n === prefix || n.startsWith(`${prefix}_`));
    return hit || [n.split('_').slice(0, -1).join('_') || n, titleCase(n.split('_').slice(0, -1).join('_') || n)];
};
const permissionGroup  = (o) => permissionModule(o.label)[1];
const permissionAction = (o) => {
    const [prefix] = permissionModule(o.label);
    const action = String(o.label).slice(prefix.length + 1);
    return action ? titleCase(action) : 'Access';
};
const secret  = (name, label, o = {}) => ({ name, label, type: 'password', ...o });

const REQ   = { required: true };
const PAST  = { pastOrPresent: true };
const today = () => dayjs().format('YYYY-MM-DD');
const toOptions = (values) => values.map(v => ({ value: v, label: v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') }));

const PAYMENT_METHODS = toOptions(['CASH', 'MOBILE_MONEY', 'CARD', 'BANK_TRANSFER']);
export const SALE_TYPE_OPTIONS = toOptions(['RETAIL', 'WHOLESALE']);

// ── Column / stat helpers ────────────────────────────────────
const col = (key, label, format = 'text', o = {}) => ({ key, label, format, ...o });
const total = (label, icon) => (rows) => ({ label, value: rows.length, icon, tone: 'teal' });
const activeStatus = (r) => r.active ? { label: 'Active', tone: 'green' } : { label: 'Inactive', tone: 'amber' };

const crud = (svc, plural, singular) => ({
    list:   svc[`get${plural}`],
    get:    svc[`get${singular}ById`],
    create: svc[`create${singular}`],
    update: svc[`update${singular}`],
    remove: svc[`delete${singular}`],
});

const withRows = (service, fn) => ({
    ...service,
    list: async (params) => (await service.list(params)).map(fn),
    get:  async (id) => fn(await service.get(id)),
});

// The logged-in user's branch, as the default on new records.
const defaultBranch = () => {
    try { const s = JSON.parse(sessionStorage.getItem('posSession') || 'null'); return s?.branchId ? String(s.branchId) : ''; }
    catch { return ''; }
};

const fullName = (r) => [r.firstName, r.middleName, r.lastName].filter(Boolean).join(' ');
const PHONE = { regex: /^\+?[0-9]{7,15}$/, message: 'Enter 7–15 digits, optionally starting with +' };
const CODE10 = { regex: /^[A-Za-z0-9]{1,10}$/, message: '1–10 letters or digits' };
const USER_STATUS = {
    ACTIVE:    { label: 'Active',    tone: 'green' },
    INACTIVE:  { label: 'Inactive',  tone: 'amber' },
    SUSPENDED: { label: 'Suspended', tone: 'red' },
};
const USER_STATUS_OPTIONS = Object.entries(USER_STATUS).map(([value, s]) => ({ value, label: s.label }));
// Where an import is on its way from China.
export const SHIPPING_STATUS = {
    CHINA:     { label: 'In China',   tone: 'amber', icon: 'fa-industry' },
    ON_SEA:    { label: 'On sea',     tone: 'blue',  icon: 'fa-ship' },
    TANZANIA:  { label: 'In Tanzania', tone: 'teal', icon: 'fa-location-dot' },
    DELIVERED: { label: 'Delivered',  tone: 'green', icon: 'fa-circle-check' },
};
export const SHIPPING_STATUS_OPTIONS = Object.entries(SHIPPING_STATUS).map(([value, s]) => ({ value, label: s.label }));
// Where the supplier is with the order (information only).
export const PRODUCTION_STATUS = {
    PENDING:    { label: 'Pending',       tone: 'amber' },
    PRODUCTION: { label: 'In production', tone: 'blue' },
    READY:      { label: 'Ready',         tone: 'teal' },
    SHIPPED:    { label: 'Shipped',       tone: 'green' },
};
export const PRODUCTION_STATUS_OPTIONS = Object.entries(PRODUCTION_STATUS).map(([value, s]) => ({ value, label: s.label }));
export const ISSUE_TYPES = {
    WRONG_COLOR:        { label: 'Wrong colour',          tone: 'amber' },
    WRONG_SIZE_CUTTING: { label: 'Wrong size / cutting',  tone: 'amber' },
    QUALITY:            { label: 'Quality problem',       tone: 'red' },
    MISSING_PIECES:     { label: 'Missing pieces',        tone: 'red' },
    OTHER:              { label: 'Other',                 tone: 'teal' },
};
const ISSUE_TYPE_OPTIONS = Object.entries(ISSUE_TYPES).map(([value, s]) => ({ value, label: s.label }));

const DOC_STATUS = {
    RECORDED: { label: 'Recorded', tone: 'green' },
    PAID:     { label: 'Paid',     tone: 'green' },
    VOIDED:   { label: 'Cancelled', tone: 'red' },
};

const LIST = [
    // ════════════════ CATALOG ════════════════
    {
        slug: 'categories', title: 'Categories', singular: 'Category', icon: 'fa-tags', group: 'catalog',
        service: crud(categories, 'Categories', 'Category'),
        label: r => r.categoryName,
        primary: { key: 'categoryName', sub: 'description' },
        columns: [],
        status: activeStatus,
        stats: [
            total('Total categories', 'fa-tags'),
            rows => ({ label: 'Active', value: countWhere(rows, r => r.active), icon: 'fa-circle-check', tone: 'green' }),
        ],
        sections: [{ title: 'Category', icon: 'fa-tags', fields: [text('categoryName', 'Category name', REQ), area('description', 'Description'), bool('active', 'Active', { default: true })] }],
    },
    {
        slug: 'uom', title: 'Units of Measure', singular: 'Unit', icon: 'fa-ruler', group: 'catalog',
        service: crud(uom, 'Uoms', 'Uom'),
        label: r => `${r.name} (${r.code})`,
        primary: { key: 'name', sub: 'code' },
        columns: [col('code', 'Code', 'chip')],
        status: activeStatus,
        stats: [total('Total units', 'fa-ruler')],
        sections: [{ title: 'Unit of measure', icon: 'fa-ruler', fields: [text('code', 'Code', { ...REQ, placeholder: 'e.g. PCS' }), text('name', 'Name', REQ), area('description', 'Description'), bool('active', 'Active', { default: true })] }],
    },

    // ════════════════ PARTNERS ════════════════
    {
        slug: 'customers', title: 'Customers', singular: 'Customer', icon: 'fa-user-group', group: 'partners',
        service: crud(customers, 'Customers', 'Customer'),
        label: r => r.name,
        primary: { key: 'name', sub: 'email' },
        columns: [col('phone', 'Phone'), col('city', 'City'), col('tin', 'TIN', 'chip')],
        status: activeStatus,
        filter: { key: 'city', label: 'cities' },
        stats: [
            total('Total customers', 'fa-user-group'),
            rows => ({ label: 'Active', value: countWhere(rows, r => r.active), icon: 'fa-circle-check', tone: 'green' }),
            rows => ({ label: 'Cities', value: countDistinct(rows, 'city'), icon: 'fa-city', tone: 'blue' }),
        ],
        sections: [
            { title: 'Customer', icon: 'fa-user-group', fields: [text('name', 'Name', REQ), bool('active', 'Active', { default: true })] },
            { title: 'Contact', icon: 'fa-address-book', fields: [text('phone', 'Phone', { pattern: PHONE, icon: 'fa-solid fa-phone' }), text('email', 'Email'), text('poBox', 'P.O. box'), text('city', 'City'), text('tin', 'TIN'), area('address', 'Address')] },
        ],
    },
    {
        slug: 'suppliers', title: 'Suppliers', singular: 'Supplier', icon: 'fa-truck-field', group: 'partners',
        service: crud(suppliers, 'Suppliers', 'Supplier'),
        label: r => r.name,
        primary: { key: 'name', sub: 'contactPerson' },
        columns: [col('code', 'Code', 'chip'), col('phone', 'Phone'), col('tin', 'TIN')],
        status: activeStatus,
        stats: [
            total('Total suppliers', 'fa-truck-field'),
            rows => ({ label: 'Active', value: countWhere(rows, r => r.active), icon: 'fa-circle-check', tone: 'green' }),
        ],
        sections: [
            { title: 'Supplier', icon: 'fa-truck-field', fields: [text('name', 'Name', REQ), text('code', 'Code', { pattern: CODE10, maxLength: 10 }), bool('active', 'Active', { default: true })] },
            { title: 'Contact', icon: 'fa-address-book', fields: [text('contactPerson', 'Contact person'), text('phone', 'Phone', { pattern: PHONE, icon: 'fa-solid fa-phone' }), text('email', 'Email'), text('tin', 'TIN'), area('address', 'Address')] },
        ],
    },

    // ════════════════ IMPORTS ════════════════
    {
        slug: 'shipments', title: 'Shipments', singular: 'Shipment', icon: 'fa-ship', group: 'imports',
        service: withRows(crud(shipments, 'Shipments', 'Shipment'), r => ({
            ...r,
            purchaseIds: r.purchases ? r.purchases.map(p => String(p.purchaseId)) : r.purchaseIds,
            title: r.cartonNumber ? `Carton ${r.cartonNumber}` : (r.shippingAgent || 'Shipment'),
            purchaseCount: r.purchaseCount ?? r.purchases?.length ?? 0,
        })),
        label: r => r.title || r.cartonNumber || 'Shipment',
        primary: { key: 'title', sub: 'shippingAgent' },
        columns: [
            col('shippingDate', 'Shipped', 'date'), col('expectedArrivalDate', 'Expected', 'date'),
            col('purchaseCount', 'Purchases', 'number'), col('cbm', 'CBM', 'number'), col('totalCost', 'Total cost', 'money'),
        ],
        status: r => SHIPPING_STATUS[r.status] ?? { label: r.status || '—', tone: 'teal' },
        filter: { key: 'status', label: 'statuses' },
        stats: [
            total('Total shipments', 'fa-ship'),
            rows => ({ label: 'On the way', value: countWhere(rows, r => r.status === 'CHINA' || r.status === 'ON_SEA'), icon: 'fa-ship', tone: 'blue' }),
            rows => ({ label: 'Delivered', value: countWhere(rows, r => r.status === 'DELIVERED'), icon: 'fa-circle-check', tone: 'green' }),
            rows => ({ label: 'Shipping, tax & other', value: sum(rows, 'totalCost'), icon: 'fa-coins', tone: 'amber', format: 'money' }),
        ],
        sections: [
            { title: 'Shipment', icon: 'fa-ship', fields: [
                text('shippingAgent', 'Shipping agent', { maxLength: 150 }), text('cartonNumber', 'Carton / bale no.', { maxLength: 100 }),
                choice('status', 'Shipping status', SHIPPING_STATUS_OPTIONS, { default: 'CHINA' }),
                date('shippingDate', 'Shipping date'), date('expectedArrivalDate', 'Expected arrival'), date('actualArrivalDate', 'Actual arrival', PAST),
            ] },
            { title: 'Size', icon: 'fa-box', fields: [
                { name: 'numberOfCartons', label: 'Number of cartons', type: 'integer', min: 0 },
                dec('cbm', 'CBM', { min: 0 }), dec('weightKg', 'Weight (kg)', { min: 0 }),
            ] },
            { title: 'Costs (TZS) — shared over the purchases by buying value', icon: 'fa-coins', fields: [
                dec('shippingCost', 'Shipping cost', { min: 0, prefix: 'TZS' }), dec('customsTax', 'Customs / tax', { min: 0, prefix: 'TZS' }),
                dec('otherCharges', 'Other charges', { min: 0, prefix: 'TZS' }),
            ] },
            { title: 'Purchases on this shipment', icon: 'fa-truck-ramp-box', fields: [
                multi('purchaseIds', 'Purchases', 'purchase-options', { hint: 'Only draft purchases can be added. Costs lock once any purchase on it is received.' }),
                area('notes', 'Notes'),
            ] },
        ],
        rules: [p => (p.expectedArrivalDate && p.shippingDate && p.expectedArrivalDate < p.shippingDate ? { expectedArrivalDate: 'Cannot be before the shipping date' } : null),
                p => (p.actualArrivalDate && p.shippingDate && p.actualArrivalDate < p.shippingDate ? { actualArrivalDate: 'Cannot be before the shipping date' } : null)],
        detailExclude: ['title', 'purchases', 'purchaseCount', 'totalCost'],
    },
    {
        slug: 'supplier-issues', title: 'Supplier Issues', singular: 'Supplier Issue', icon: 'fa-triangle-exclamation', group: 'imports',
        service: withRows(crud(supplierIssues, 'SupplierIssues', 'SupplierIssue'), r => ({
            ...r,
            typeLabel: ISSUE_TYPES[r.type]?.label || r.type,
            item: r.productName ? [r.productName, [r.size, r.color].filter(Boolean).join(' / ')].filter(Boolean).join(' · ') : null,
        })),
        label: r => `${r.typeLabel || r.type} · ${r.supplierName || ''}`,
        primary: { key: 'supplierName', sub: 'notes' },
        order: undefined,
        columns: [
            col('typeLabel', 'Issue', 'chip'), col('purchaseNumber', 'Purchase'), col('item', 'Item'),
            col('quantity', 'Pieces', 'number'), col('reportedOn', 'Reported', 'date'), col('createdByName', 'Logged by'),
        ],
        filter: { key: 'typeLabel', label: 'issue types' },
        stats: [
            total('Issues logged', 'fa-triangle-exclamation'),
            rows => ({ label: 'Pieces affected', value: sum(rows, 'quantity'), icon: 'fa-shirt', tone: 'amber' }),
            rows => ({ label: 'Suppliers', value: countDistinct(rows, 'supplierName'), icon: 'fa-truck-field', tone: 'blue' }),
        ],
        sections: [
            { title: 'Issue', icon: 'fa-triangle-exclamation', fields: [
                choice('type', 'Issue type', ISSUE_TYPE_OPTIONS, REQ),
                rel('purchaseId', 'Purchase', 'purchase-options', { hint: 'Optional — the supplier is taken from it' }),
                rel('supplierId', 'Supplier', 'suppliers', { hint: 'Needed when no purchase is chosen' }),
                rel('variantId', 'Item (size / colour)', 'variant-options'),
                dec('quantity', 'Pieces affected', { min: 0 }),
                date('reportedOn', 'Reported on', { ...PAST, default: today }),
                area('notes', 'What was wrong?', REQ),
            ] },
        ],
        rules: [p => (!p.purchaseId && !p.supplierId ? { supplierId: 'Choose a supplier or a purchase' } : null),
                p => (p.quantity != null && p.quantity <= 0 ? { quantity: 'Must be greater than 0' } : null)],
        detailExclude: ['typeLabel', 'item', 'supplierName', 'purchaseNumber', 'productName', 'size', 'color'],
    },

    // ── Lookup-only sources (no page): option lists for the forms above.
    {
        slug: 'purchase-options', lookupOnly: true, title: 'Purchases', singular: 'Purchase', icon: 'fa-truck-ramp-box',
        service: { list: () => getPurchases().then(rows => rows.filter(r => r.status !== 'CANCELLED')) },
        label: r => [r.purchaseNumber, r.supplierName, r.status === 'DRAFT' ? null : r.status.toLowerCase()].filter(Boolean).join(' · '),
        columns: [], stats: [], sections: [],
    },
    {
        slug: 'received-purchases', lookupOnly: true, title: 'Purchases', singular: 'Purchase', icon: 'fa-truck-ramp-box',
        service: { list: () => getPurchases({ status: 'RECEIVED' }) },
        label: r => `${r.purchaseNumber} · ${r.supplierName}`,
        columns: [], stats: [], sections: [],
    },
    {
        slug: 'product-options', lookupOnly: true, title: 'Products', singular: 'Product', icon: 'fa-shirt',
        service: { list: () => getProducts() },
        label: r => (r.styleCode ? `${r.productName} (${r.styleCode})` : r.productName),
        columns: [], stats: [], sections: [],
    },
    {
        slug: 'variant-options', lookupOnly: true, title: 'Items', singular: 'Item', icon: 'fa-shirt',
        service: { list: () => loadVariantOptions().then(opts => opts.map(o => ({ id: o.value, label: o.label }))) },
        label: r => r.label,
        columns: [], stats: [], sections: [],
    },

    // ════════════════ ACCOUNTING ════════════════
    {
        slug: 'expense-categories', title: 'Expense Categories', singular: 'Expense Category', icon: 'fa-receipt', group: 'accounting',
        service: crud(expenseCategories, 'ExpenseCategories', 'ExpenseCategory'),
        lookup: () => expenseCategories.getExpenseCategories({ activeOnly: true }),   // inactive ones can't be newly picked
        label: r => r.name,
        primary: { key: 'name', sub: 'description' },
        columns: [col('createdByName', 'Created by')],
        status: activeStatus,
        stats: [
            total('Total categories', 'fa-receipt'),
            rows => ({ label: 'Active', value: countWhere(rows, r => r.active), icon: 'fa-circle-check', tone: 'green' }),
        ],
        sections: [{ title: 'Expense category', icon: 'fa-receipt', fields: [text('name', 'Name', { ...REQ, placeholder: 'e.g. Rent, Transport, Salaries' }), area('description', 'Description'), bool('active', 'Active', { default: true })] }],
        detailExclude: ['createdBy'],
    },
    {
        slug: 'expenses', title: 'Expenses', singular: 'Expense', icon: 'fa-money-bill-wave', group: 'accounting',
        service: withRows({ ...crud(expenses, 'Expenses', 'Expense'), list: expenses.getAllExpenses }, r => ({ ...r })),
        // Period buttons above the list; the server filters by expenseDate.
        periods: { default: 'month' },
        branchFilter: true,
        label: r => r.expenseNumber || r.payee || 'Expense',
        primary: { key: 'expenseNumber', sub: 'payee' },
        columns: [col('branchName', 'Branch'), col('categoryName', 'Category', 'chip'), col('paymentMethod', 'Method', 'chip'), col('expenseDate', 'Date', 'date'), col('createdByName', 'Recorded by'), col('amount', 'Amount', 'money', { afterStatus: true })],
        footerTotal: { key: 'amount', label: 'expenses', note: 'cancelled not counted', include: r => r.status !== 'VOIDED' },
        editable: r => r.status !== 'VOIDED',
        status: r => DOC_STATUS[r.status] ?? { label: r.status || '—', tone: 'teal' },
        filter: { key: 'categoryName', label: 'categories' },
        stats: [
            rows => ({ label: 'Expenses', value: countWhere(rows, r => r.status !== 'VOIDED'), icon: 'fa-money-bill-wave', tone: 'teal' }),
            (rows, ctx) => ({ label: `Total spent · ${ctx?.periodLabel || 'all time'}`, value: sum(rows.filter(r => r.status !== 'VOIDED'), 'amount'), icon: 'fa-coins', tone: 'amber', format: 'money' }),
            rows => {
                const live = rows.filter(r => r.status !== 'VOIDED');
                const byCat = {};
                live.forEach(r => { byCat[r.categoryName || 'Other'] = (byCat[r.categoryName || 'Other'] || 0) + (Number(r.amount) || 0); });
                const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
                return { label: top ? `Biggest: ${top[0]}` : 'Biggest category', value: top ? top[1] : 0, icon: 'fa-chart-pie', tone: 'blue', format: 'money' };
            },
            rows => ({ label: 'Cancelled', value: countWhere(rows, r => r.status === 'VOIDED'), icon: 'fa-ban', tone: 'red' }),
        ],
        sections: [
            { title: 'Expense', icon: 'fa-money-bill-wave', fields: [rel('branchId', 'Branch / store', 'locations', { ...REQ, lockOnEdit: true, default: defaultBranch }), rel('categoryId', 'Category', 'expense-categories', REQ), date('expenseDate', 'Date', { ...PAST, default: today }), dec('amount', 'Amount', { ...REQ, min: 0 }), choice('paymentMethod', 'Payment method', PAYMENT_METHODS, REQ)] },
            { title: 'Details', icon: 'fa-note-sticky', fields: [text('payee', 'Payee'), text('reference', 'Reference'), area('description', 'Description')] },
        ],
        rowActions: [{ label: 'Cancel expense', icon: 'fa-ban', permission: 'EXPENSE_VOID', Modal: VoidReasonModal, verb: 'expense', onConfirm: (id, reason) => expenses.voidExpense(id, reason),
            when: 'only for an expense recorded by mistake.',
            effects: ['The expense is marked Cancelled and no longer counts in expenses or profit.', 'It stays in the list with your reason.'],
            instead: 'Just a wrong amount, date or category? Use “Edit” instead.',
            placeholder: 'e.g. recorded twice' }],
        detailExclude: ['branchName', 'categoryName', 'voidedAt', 'voidReason', 'createdBy'],
    },
    {
        slug: 'supplier-payments', title: 'Supplier Payments', singular: 'Supplier Payment', icon: 'fa-money-bill-transfer', group: 'accounting',
        service: withRows(crud(supplierPayments, 'SupplierPayments', 'SupplierPayment'), r => ({ ...r })),
        label: r => r.paymentNumber || r.supplierName || 'Payment',
        primary: { key: 'paymentNumber', sub: 'supplierName' },
        columns: [col('branchName', 'Branch'), col('amount', 'Amount', 'money'), col('method', 'Method', 'chip'), col('paymentDate', 'Date', 'date'), col('purchaseNumber', 'Purchase', 'chip')],
        status: r => DOC_STATUS[r.status] ?? { label: r.status || '—', tone: 'teal' },
        stats: [
            total('Total payments', 'fa-money-bill-transfer'),
            rows => ({ label: 'Total paid', value: sum(rows.filter(r => r.status !== 'VOIDED'), 'amount'), icon: 'fa-coins', tone: 'amber', format: 'money' }),
            rows => ({ label: 'Cancelled', value: countWhere(rows, r => r.status === 'VOIDED'), icon: 'fa-ban', tone: 'red' }),
        ],
        sections: [
            { title: 'Payment', icon: 'fa-money-bill-transfer', fields: [rel('branchId', 'Branch / store', 'locations', { ...REQ, default: defaultBranch }), rel('supplierId', 'Supplier', 'suppliers', REQ),
                rel('purchaseId', 'Purchase (optional)', 'received-purchases', { hint: 'A received purchase from this supplier' }), date('paymentDate', 'Date', { ...PAST, default: today }), dec('amount', 'Amount', { ...REQ, min: 0 }), choice('method', 'Payment method', PAYMENT_METHODS, REQ)] },
            { title: 'Details', icon: 'fa-note-sticky', fields: [text('reference', 'Reference'), area('notes', 'Notes')] },
        ],
        rowActions: [{ label: 'Cancel payment', icon: 'fa-ban', permission: 'SUPPLIER_PAYMENT_VOID', Modal: VoidReasonModal, verb: 'payment', onConfirm: (id, reason) => supplierPayments.voidSupplierPayment(id, reason),
            when: 'only for a payment recorded by mistake.',
            effects: ['The payment is marked Cancelled and no longer counts as paid.', 'The amount is added back to what you owe this supplier.', 'It stays in the list with your reason.'],
            placeholder: 'e.g. wrong supplier' }],
        detailExclude: ['branchName', 'supplierName', 'purchaseNumber', 'voidedAt', 'voidReason', 'createdBy'],
    },

    // ════════════════ ADMINISTRATION ════════════════
    {
        slug: 'branches', title: 'Branches', singular: 'Branch', icon: 'fa-code-branch', group: 'admin',
        service: crud(branches, 'Branches', 'Branch'),
        label: r => r.name,
        primary: { key: 'name', sub: 'code' },
        columns: [col('saleType', 'Sale type', 'chip')],
        filter: { key: 'saleType', label: 'sale types' },
        stats: [
            total('Total branches', 'fa-code-branch'),
            rows => ({ label: 'Retail', value: countWhere(rows, r => (r.saleType || 'RETAIL') === 'RETAIL'), icon: 'fa-shirt', tone: 'green' }),
            rows => ({ label: 'Wholesale', value: countWhere(rows, r => r.saleType === 'WHOLESALE'), icon: 'fa-boxes-stacked', tone: 'blue' }),
        ],
        sections: [{ title: 'Branch', icon: 'fa-code-branch', fields: [text('name', 'Name', REQ), text('code', 'Code', { ...REQ, pattern: CODE10, maxLength: 10, placeholder: 'e.g. MAIN' }),
            choice('saleType', 'Sale type', SALE_TYPE_OPTIONS, { ...REQ, default: 'RETAIL', hint: 'Retail charges the normal price; wholesale charges the wholesale price' })] }],
    },
    {
        // Each branch's own price per product (all sizes). The till charges it instead of the
        // product's retail/wholesale price; buying price is for the margin only.
        slug: 'branch-prices', title: 'Branch Prices', singular: 'Branch Price', icon: 'fa-tags', group: 'catalog',
        service: crud(branchPrices, 'BranchPrices', 'BranchPrice'),
        branchFilter: true,
        label: r => `${r.productName} · ${r.branchName}`,
        primary: { key: 'productName', sub: 'styleCode' },
        columns: [col('branchName', 'Branch'), col('saleType', 'Sale type', 'chip'), col('defaultSellingPrice', 'Product price', 'money'),
            col('sellingPrice', 'Branch selling', 'money'), col('effectiveBuyingPrice', 'Buying', 'money'),
            col('margin', 'Margin', 'money'), col('marginPercent', 'Margin %', 'number')],
        filter: { key: 'branchName', label: 'branches' },
        stats: [
            total('Branch prices', 'fa-tags'),
            rows => ({ label: 'Branches with own prices', value: countDistinct(rows, 'branchId'), icon: 'fa-code-branch', tone: 'blue' }),
        ],
        sections: [{ title: 'Branch price', icon: 'fa-tags', fields: [
            rel('branchId', 'Branch', 'branches', { ...REQ, ownBranch: true }),
            rel('productId', 'Product', 'product-options', REQ),
            dec('sellingPrice', 'Selling price', { ...REQ, min: 0, prefix: 'TZS', hint: 'Charged at this branch for every size of the product' }),
            dec('buyingPrice', 'Buying price', { min: 0, prefix: 'TZS', hint: "Optional: the branch's planning cost, for the margin only. Profit uses the product's buying price" }),
        ] }],
        detailExclude: ['createdBy'],
    },
    {
        slug: 'stores', title: 'Stores', singular: 'Store', icon: 'fa-warehouse', group: 'admin',
        service: crud(stores, 'Stores', 'Store'),
        label: r => r.name,
        primary: { key: 'name', sub: 'code' },
        columns: [col('location', 'Location')],
        stats: [
            total('Total stores', 'fa-warehouse'),
        ],
        sections: [{ title: 'Store (warehouse)', icon: 'fa-warehouse', fields: [
            text('name', 'Name', { ...REQ, placeholder: 'e.g. Kurasini Godown' }),
            text('code', 'Code', { ...REQ, pattern: CODE10, maxLength: 10, placeholder: 'e.g. KRS', hint: 'Used in purchase numbers, e.g. PUR/KRS/2026/0001' }),
            text('location', 'Location', { maxLength: 255, placeholder: 'e.g. Kurasini, Dar es Salaam' }),
        ] }],
    },
    {
        // Lookup only: branches and stores together, for anything that holds stock.
        slug: 'locations', title: 'Locations', singular: 'Location', icon: 'fa-location-dot', lookupOnly: true,
        service: { list: loadLocations },
        label: locationLabel,
        columns: [], stats: [], sections: [],
    },
    {
        slug: 'users', title: 'Users', singular: 'User', icon: 'fa-users', group: 'admin',
        service: withRows(crud(users, 'Users', 'User'), r => ({
            ...r, fullName: fullName(r), roles: [...(r.roleNames || [])].sort().join(', '),
        })),
        label: r => fullName(r) || r.username,
        primary: { key: 'username', sub: 'fullName' },
        columns: [col('phone', 'Phone'), col('branchName', 'Branch'), col('roles', 'Roles')],
        status: r => USER_STATUS[r.status] ?? { label: r.status || '—', tone: 'teal' },
        filter: { key: 'branchName', label: 'branches' },
        stats: [
            total('Total users', 'fa-users'),
            rows => ({ label: 'Active', value: countWhere(rows, r => r.status === 'ACTIVE'), icon: 'fa-user-check', tone: 'green' }),
            rows => ({ label: 'Branches', value: countDistinct(rows, 'branchName'), icon: 'fa-code-branch', tone: 'blue' }),
        ],
        sections: [
            { title: 'Personal details', icon: 'fa-id-card', fields: [text('firstName', 'First name', { ...REQ, maxLength: 100 }), text('middleName', 'Middle name', { maxLength: 100 }), text('lastName', 'Last name', { ...REQ, maxLength: 100 }), text('phone', 'Phone', { ...REQ, pattern: PHONE, icon: 'fa-solid fa-phone', placeholder: '+255…' })] },
            { title: 'Account', icon: 'fa-user-lock', fields: [text('username', 'Username', { ...REQ, minLength: 3, maxLength: 100, icon: 'fa-solid fa-at' }), secret('password', 'Password', { ...REQ, minLength: 8, createOnly: true }), rel('branchId', 'Branch / store', 'locations', { hint: 'Where this user works. Leave empty for administrators, who work across all branches' }), choice('status', 'Status', USER_STATUS_OPTIONS, { ...REQ, default: 'ACTIVE' }), multi('roleIds', 'Roles', 'roles')] },
        ],
        rowActions: [{ label: 'Reset password', icon: 'fa-key', permission: 'edit', Modal: ChangePasswordModal }],
        detailExclude: ['branchName', 'roleNames', 'roles', 'fullName', 'status'],
    },
    {
        slug: 'roles', title: 'Roles', singular: 'Role', icon: 'fa-user-shield', group: 'admin',
        service: withRows(crud(roles, 'Roles', 'Role'), r => ({
            ...r, permissionIds: (r.permissions || []).map(p => p.id), permissionCount: (r.permissions || []).length,
        })),
        lookup: () => roles.getRoles({ activeOnly: true }),   // deactivated roles can't be newly assigned
        label: r => r.name,
        primary: { key: 'name', sub: 'description' },
        columns: [col('permissionCount', 'Permissions', 'number')],
        status: activeStatus,
        stats: [
            total('Total roles', 'fa-user-shield'),
            rows => ({ label: 'Active', value: countWhere(rows, r => r.active), icon: 'fa-circle-check', tone: 'green' }),
        ],
        sections: [
            { title: 'Role', icon: 'fa-user-shield', fields: [text('name', 'Name', { ...REQ, maxLength: 100 }), bool('active', 'Active', { default: true }), area('description', 'Description')] },
            { title: 'Permissions', icon: 'fa-key', fields: [multi('permissionIds', 'Permissions', 'permissions', { ...REQ, groupBy: permissionGroup, itemLabel: permissionAction })] },
        ],
        detailExclude: ['permissions'],
    },
    {
        slug: 'permissions', title: 'Permissions', singular: 'Permission', icon: 'fa-key', group: 'admin',
        service: crud(permissions, 'Permissions', 'Permission'),
        label: r => r.name,
        primary: { key: 'name' },
        columns: [],
        stats: [total('Total permissions', 'fa-key')],
        sections: [{ title: 'Permission', icon: 'fa-key', fields: [text('name', 'Name', { ...REQ, maxLength: 100, span: 'full', placeholder: 'e.g. SALE_CREATE' })] }],
    },
];

export const GROUPS = {
    catalog:    { label: 'Catalog',        icon: 'fa-boxes-stacked' },
    partners:   { label: 'Partners',       icon: 'fa-handshake' },
    accounting: { label: 'Expenses',       icon: 'fa-money-bill-wave' },
    admin:      { label: 'Administration', icon: 'fa-users-gear' },
    imports:    { label: 'Imports',        icon: 'fa-ship' },
};

// Backend permission names are <KEY>_<ACTION> (see PermissionCatalog.java).
const PERMISSION_KEYS = {
    'categories': 'CATEGORY', 'uom': 'UOM', 'customers': 'CUSTOMER', 'suppliers': 'SUPPLIER',
    'expense-categories': 'EXPENSE_CATEGORY', 'expenses': 'EXPENSE', 'supplier-payments': 'SUPPLIER_PAYMENT',
    'branches': 'BRANCH', 'branch-prices': 'BRANCH_PRICE', 'stores': 'STORE', 'users': 'USER', 'roles': 'ROLE', 'permissions': 'PERMISSION',
    'shipments': 'SHIPMENT', 'supplier-issues': 'SUPPLIER_ISSUE',
};
const permissionKey = (slug) => PERMISSION_KEYS[slug] ?? slug.replace(/-/g, '_').toUpperCase();

export const RESOURCES = Object.fromEntries(LIST.map(r => [r.slug, {
    ...r,
    href: `/dashboard/${r.slug}`,
    fields: r.sections.flatMap(s => s.fields),
    permissions: {
        view:   `${permissionKey(r.slug)}_VIEW`,
        add:    `${permissionKey(r.slug)}_CREATE`,
        // Expenses have EXPENSE_UPDATE (edit while RECORDED) but no DELETE; supplier payments have
        // neither — names that are never granted keep those buttons hidden. Void has its own permission.
        edit:   `${permissionKey(r.slug)}_UPDATE`,
        delete: `${permissionKey(r.slug)}_DELETE`,
    },
}]));

export const RESOURCE_LIST = Object.values(RESOURCES).filter(r => !r.lookupOnly);

// Reusable field helpers + option lists for the bespoke pages (products, purchases, sales,
// stock, journal entries) that need their own forms because they carry repeating line items.
export { text, area, dec, date, bool, choice, rel, multi, secret, REQ, PAST, today, toOptions, PAYMENT_METHODS, col, activeStatus };
