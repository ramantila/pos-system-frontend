"use client";
import React, { useState } from 'react';
import { formatMoney, formatNumber } from '@/lib/format';

// Columns of StockControlFigures, in the order a stock count reads:
// current ≈ opening + received + returns − sold − damaged − lost ± adjustments ± transfers
const ALL_COLS = [
    { key: 'ordered', label: 'Ordered', storeOnly: true },
    { key: 'onOrder', label: 'On order', hint: 'On draft purchases, not yet received', storeOnly: true },
    { key: 'received', label: 'Received' },
    { key: 'shortReceived', label: 'Short', tone: 'bad', hint: 'Ordered but missing from deliveries' },
    { key: 'openingStock', label: 'Opening' },
    { key: 'sold', label: 'Sold' },
    { key: 'returns', label: 'Returned', hint: 'Brought back by customers' },
    { key: 'damaged', label: 'Damaged', tone: 'bad' },
    { key: 'lost', label: 'Lost', tone: 'bad' },
    { key: 'otherAdjustments', label: 'Adj.', signed: true, hint: 'Count corrections and other adjustments' },
    { key: 'transfers', label: 'Transfers', signed: true, hint: 'Transfers in − out' },
];

const n = (v, col) => {
    const x = Number(v) || 0;
    if (!x) return <span className="muted">0</span>;
    const text = `${col?.signed && x > 0 ? '+' : ''}${formatNumber(x)}`;
    return col?.tone === 'bad' ? <span className="text-danger">{text}</span> : text;
};

// Purchases are received only into stores, so a branch never has anything ordered or on order:
// those columns are hidden when a branch is selected (shown for a store or all locations).
export default function StockControlTable({ rows, loading, error, branchSelected, isBranch }) {
    const COLS = isBranch ? ALL_COLS.filter(c => !c.storeOnly) : ALL_COLS;
    const [open, setOpen] = useState(() => new Set());
    const toggle = (id) => setOpen(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
    const span = COLS.length + 4;

    return (
        <table className="data-table stock-control">
            <thead>
                <tr>
                    <th style={{ minWidth: 220 }}>Design</th>
                    {COLS.map(c => <th key={c.key} className="num" title={c.hint}>{c.label}</th>)}
                    <th className="num">In stock</th>
                    <th className="num">Value</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                {loading ? <tr><td colSpan={span}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div></td></tr>
                : error ? <tr><td colSpan={span}><div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{error}</div></td></tr>
                : rows.length === 0 ? <tr><td colSpan={span}><div className="table-empty"><i className="fa-solid fa-inbox" />No designs to show</div></td></tr>
                : rows.map(p => {
                    const isOpen = open.has(p.productId);
                    const s = p.stock || {};
                    return (
                        <React.Fragment key={p.productId}>
                            <tr className="sc-product" onClick={() => toggle(p.productId)} style={{ cursor: 'pointer' }} aria-expanded={isOpen}>
                                <td>
                                    <div className="name-cell">
                                        <i className={`fa-solid fa-chevron-${isOpen ? 'down' : 'right'} sc-caret`} />
                                        <div>
                                            <div className="name-title">{p.productName}</div>
                                            <div className="name-sub">{p.styleCode || '—'} · {(p.variants || []).length} size/colour{(p.variants || []).length === 1 ? '' : 's'}</div>
                                        </div>
                                    </div>
                                </td>
                                {COLS.map(c => <td key={c.key} className="num">{n(s[c.key], c)}</td>)}
                                <td className="num"><strong>{formatNumber(s.currentStock || 0)}</strong></td>
                                <td className="num">{formatMoney(s.stockValue)}</td>
                                <td>{s.lowStock ? <span className="status-chip tone-amber">Low</span> : <span className="status-chip tone-green">OK</span>}</td>
                            </tr>
                            {isOpen && (p.variants || []).map(v => {
                                const f = v.stock || {};
                                return (
                                    <tr key={v.variantId} className="sc-variant">
                                        <td>
                                            <div className="sc-variant-name">{[v.size, v.color].filter(Boolean).join(' / ') || 'Default'}</div>
                                            <div className="name-sub">{v.sku || '—'}{branchSelected && v.reorderLevel != null ? ` · reorder at ${formatNumber(v.reorderLevel)}` : ''}</div>
                                        </td>
                                        {COLS.map(c => <td key={c.key} className="num">{n(f[c.key], c)}</td>)}
                                        <td className="num"><strong>{formatNumber(f.currentStock || 0)}</strong></td>
                                        <td className="num">{formatMoney(f.stockValue)}</td>
                                        <td>{f.lowStock ? <span className="status-chip tone-amber">Low</span> : ''}</td>
                                    </tr>
                                );
                            })}
                        </React.Fragment>
                    );
                })}
            </tbody>
        </table>
    );
}
