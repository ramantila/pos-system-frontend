import { RESOURCES } from './resources';

// Sidebar structure. Items backed by the generic resource framework (lib/resources.js) pull
// their href/icon/permission from RESOURCES; bespoke pages (products, purchases, sales,
// stock, journal entries, reports) that carry line items or multi-step workflows are listed
// by hand here and live under their own app/dashboard/<slug> page.
const r = (slug) => {
    const res = RESOURCES[slug];
    return { label: res.title, href: res.href, icon: res.icon, permission: res.permissions.view };
};
const custom = (label, href, icon, permission) => ({ label, href, icon, permission });

export const NAV = [
    {
        section: 'Overview',
        items: [{ id: 'dashboard', label: 'Dashboard', icon: 'fa-house', href: '/dashboard', permission: 'DASHBOARD_VIEW' }],
    },

    {
        section: 'Sales & Till',
        items: [
            custom('POS', '/dashboard/sales', 'fa-cash-register', 'SALE_VIEW'),
            r('customers'),
        ],
    },
    {
        section: 'Catalog',
        items: [
            custom('Products', '/dashboard/products', 'fa-shirt', 'PRODUCT_VIEW'),
            r('branch-prices'),
            r('categories'),
            r('uom'),
        ],
    },
    {
        section: 'Purchasing',
        items: [
            custom('Purchases', '/dashboard/purchases', 'fa-truck-ramp-box', 'PURCHASE_VIEW'),
            r('shipments'),
            r('suppliers'),
            r('supplier-issues'),
            r('supplier-payments'),
        ],
    },
    {
        section: 'Inventory',
        items: [
            { ...custom('Stock', '/dashboard/stock', 'fa-warehouse', 'STOCK_VIEW'), children: 'stockByLocation' },
            { ...custom('Stock Transfers', '/dashboard/transfers', 'fa-truck-arrow-right', 'TRANSFER_VIEW'), badge: 'incomingTransfers' },
        ],
    },
    {
        section: 'Expenses',
        items: [
            r('expenses'),
            r('expense-categories'),
        ],
    },
      {
        section: 'Reports',
        items: [
            custom("Today's Report", '/dashboard/reports', 'fa-calendar-day', 'SUMMARY_REPORT_VIEW'),
            custom('Sales Report', '/dashboard/sales-report', 'fa-receipt', 'SALE_VIEW'),
            // custom('Profit Report', '/dashboard/profit-report', 'fa-sack-dollar', 'SALE_REPORT'),
        ],
    },
    {
        section: 'Administration',
        items: [
            r('stores'),
            r('branches'),
            r('users'),
            r('roles'),
        ],
    },
];

// Flat index of every leaf nav item, keyed by href, for breadcrumbs and the top-bar search.
export const NAV_ITEMS = NAV.flatMap(section => section.items.map(item => ({ ...item, section: section.section })));

export function matchRoute(pathname) {
    const item = NAV_ITEMS.find(i => pathname === i.href || pathname.startsWith(`${i.href}/`));
    return item ? { item } : null;
}

export function breadcrumbsFor(pathname) {
    const match = matchRoute(pathname);
    if (!match) return [{ label: 'Home', href: '/dashboard' }, { label: 'Dashboard' }];
    const { item } = match;
    if (item.href === '/dashboard') return [{ label: 'Home', href: '/dashboard' }, { label: 'Dashboard' }];
    return [
        { label: 'Home', href: '/dashboard' },
        { label: item.section },
        { label: item.label },
    ];
}
