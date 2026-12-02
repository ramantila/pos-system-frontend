"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV } from '@/lib/navigation';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { getIncomingTransferCount, TRANSFERS_CHANGED } from '@/services/transfers';
import { getStockValuation } from '@/services/stock';
import { loadLocations } from '@/lib/locations';
import { formatNumber } from '@/lib/format';
import { STOCK_BRANCH_SELECT, STOCK_BRANCH_CHANGED, STOCK_CHANGED, stockBranchFromUrl } from '@/lib/stockNav';

// A link is active on its own page (and any nested page under it, e.g. /dashboard/sales/123).
const isUnder = (pathname, href) => pathname === href || pathname.startsWith(`${href}/`);

export default function Sidebar({ onClose }) {
    const pathname = usePathname();
    const [ready, setReady] = useState(false);

    useEffect(() => { setReady(true); }, []);

    // Badge: stock sent to this user's branch that is waiting to be accepted.
    const [badges, setBadges] = useState({});
    useEffect(() => {
        if (!hasPermission('TRANSFER_RECEIVE')) return;
        let alive = true;
        const load = () => getIncomingTransferCount()
            .then(n => alive && setBadges(b => ({ ...b, incomingTransfers: n })))
            .catch(() => {});
        load();
        const timer = setInterval(load, 60000);
        window.addEventListener(TRANSFERS_CHANGED, load);
        return () => { alive = false; clearInterval(timer); window.removeEventListener(TRANSFERS_CHANGED, load); };
    }, []);

    // Under "Stock": pieces on hand at each branch and store (refreshed every minute and after stock moves).
    const [stockTree, setStockTree] = useState(null);
    const [openTree, setOpenTree] = useState(true);
    useEffect(() => {
        if (!hasPermission('STOCK_VIEW')) return;
        let alive = true;
        // Without STOCK_VIEW_ALL_BRANCHES a user only sees their own branch's stock.
        const mine = String(getCurrentUser().branchId || '');
        const all = hasPermission('STOCK_VIEW_ALL_BRANCHES');
        const load = () => loadLocations()
            .then(locs => Promise.all(locs.filter(l => all || String(l.id) === mine).map(l => getStockValuation(l.id)
                .then(v => ({ id: String(l.id), name: l.name, kind: l.kind, qty: Number(v?.totalQuantity) || 0, low: Number(v?.lowStockCount) || 0 }))
                .catch(() => ({ id: String(l.id), name: l.name, kind: l.kind, qty: null, low: 0 })))))
            .then(rows => alive && setStockTree(rows.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'STORE' ? 1 : -1))))
            .catch(() => {});
        load();
        const timer = setInterval(load, 60000);
        window.addEventListener(STOCK_CHANGED, load);
        window.addEventListener(TRANSFERS_CHANGED, load);
        return () => { alive = false; clearInterval(timer); window.removeEventListener(STOCK_CHANGED, load); window.removeEventListener(TRANSFERS_CHANGED, load); };
    }, []);

    // Which branch the Stock page is filtered to, for the highlight.
    const [stockBranch, setStockBranch] = useState('');
    useEffect(() => { setStockBranch(stockBranchFromUrl()); }, [pathname]);
    useEffect(() => {
        const onChange = (e) => setStockBranch(e.detail || '');
        window.addEventListener(STOCK_BRANCH_CHANGED, onChange);
        return () => window.removeEventListener(STOCK_BRANCH_CHANGED, onChange);
    }, []);
    const pickStockBranch = (id) => {
        // Already on the Stock page: filter it in place; otherwise the link's ?branch= does it.
        if (pathname === '/dashboard/stock') window.dispatchEvent(new CustomEvent(STOCK_BRANCH_SELECT, { detail: id }));
        onClose?.();
    };

    const can = (permission) => !ready || hasPermission(permission);

    return (
        <>
            <div className="sidebar-overlay" onClick={onClose} />
            <aside className="sidebar">
                <div className="sidebar-logo">
                    <span className="sidebar-logo-mark"><img src="/favicon/android-chrome-192x192.png" alt="" /></span>
                    <span className="sidebar-logo-text brand-stack">AJAY FASHION<small>COLLECTION</small></span>
                    <button className="sidebar-close-btn" onClick={onClose} aria-label="Close menu">
                        <i className="fa-solid fa-xmark" />
                    </button>
                </div>
                <nav className="sidebar-nav">
                    {NAV.map(section => {
                        const items = section.items.filter(i => can(i.permission));
                        if (!items.length) return null;
                        return (
                            <div key={section.section} className="sidebar-section">
                                <div className="sidebar-section-label">{section.section}</div>
                                {items.map(item => (
                                    <React.Fragment key={item.href}>
                                        <Link href={item.href}
                                            className={`sidebar-link ${isUnder(pathname, item.href) && !(item.children && stockBranch && pathname === item.href) ? 'active' : ''}`}
                                            onClick={() => item.children && pickStockBranch('')}>
                                            <span className="icon"><i className={`fa-solid ${item.icon}`} /></span>
                                            <span>{item.label}</span>
                                            {item.badge && badges[item.badge] > 0 && (
                                                <span className="sidebar-badge" title={`${badges[item.badge]} waiting to be accepted`}>{badges[item.badge]}</span>
                                            )}
                                            {item.children === 'stockByLocation' && stockTree?.length > 0 && (
                                                <span role="button" tabIndex={0} className="sidebar-tree-toggle" aria-expanded={openTree}
                                                    aria-label={openTree ? 'Hide stock per branch' : 'Show stock per branch'}
                                                    onClick={e => { e.preventDefault(); e.stopPropagation(); setOpenTree(o => !o); }}
                                                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setOpenTree(o => !o); } }}>
                                                    <i className={`fa-solid fa-chevron-${openTree ? 'down' : 'right'}`} />
                                                </span>
                                            )}
                                        </Link>
                                        {item.children === 'stockByLocation' && stockTree?.length > 0 && openTree && (
                                            <div className="sidebar-submenu open stock-tree">
                                                {stockTree.map(l => (
                                                    <Link key={l.id} href={`/dashboard/stock?branch=${l.id}`} onClick={() => pickStockBranch(l.id)}
                                                        className={`sidebar-sublink ${pathname === '/dashboard/stock' && stockBranch === l.id ? 'active' : ''}`}
                                                        title={`${l.name}${l.kind === 'STORE' ? ' (store)' : ''}: ${l.qty == null ? 'unknown' : formatNumber(l.qty)} pieces${l.low ? ` · ${l.low} low` : ''}`}>
                                                        <i className={`fa-solid ${l.kind === 'STORE' ? 'fa-warehouse' : 'fa-store'} stock-tree-icon`} />
                                                        <span className="stock-tree-name">{l.name}</span>
                                                        {l.low > 0 && <span className="stock-tree-low" aria-label={`${l.low} low stock`} />}
                                                        <span className="stock-tree-qty">{l.qty == null ? '—' : formatNumber(l.qty)}</span>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </React.Fragment>
                                ))}
                            </div>
                        );
                    })}
                </nav>
            </aside>
        </>
    );
}
