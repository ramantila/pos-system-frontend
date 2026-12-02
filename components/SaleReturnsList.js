"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import StatCard from '@/components/StatCard';
import RowActions from '@/components/RowActions';
import TablePagination from '@/components/TablePagination';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatDate, formatNumber, sum, newestFirst } from '@/lib/format';
import { getSaleReturns, getSaleReturnById } from '@/services/saleReturns';

function ReturnDetailModal({ ret, onClose }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);
    const rows = [
        ['Sale', ret.saleNumber], ['Branch', ret.branchName], ['Returned', formatDate(ret.returnedAt)],
        ['Recorded by', ret.createdByName || '—'], ['Refunded by', (ret.refundMethod || '').replace(/_/g, ' ').toLowerCase()],
        ['Refund total', formatMoney(ret.refundTotal)], ['Back into stock at', formatMoney(ret.costTotal)],
    ];
    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="ret-d-title">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel wide">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-rotate-left" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="ret-d-title" className="fm-title">{ret.returnNumber}</h3>
                        <p className="fm-subtitle">Customer return</p>
                    </div>
                    <button className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>
                <div className="detail-grid">
                    {rows.map(([l, v]) => <div key={l} className="detail-row"><div className="detail-label">{l}</div><div className="detail-value">{v}</div></div>)}
                    <div className="detail-row" style={{ gridColumn: '1 / -1' }}><div className="detail-label">Reason</div><div className="detail-value">{ret.reason}</div></div>
                </div>
                <div style={{ padding: '0 36px 20px', overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead><tr><th>Item</th><th>Qty</th><th>Refund</th><th>Cost / pc</th></tr></thead>
                        <tbody>
                            {(ret.lines || []).map(l => (
                                <tr key={l.id}>
                                    <td>{l.productName} {[l.size, l.color].filter(Boolean).join(' / ')}</td>
                                    <td className="num">{formatNumber(l.quantity)}</td>
                                    <td className="num">{formatMoney(l.refundAmount)}</td>
                                    <td className="num">{formatMoney(l.unitCost)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="fm-footer"><button className="btn-outline-primary" onClick={onClose}>Close</button></div>
            </div>
        </div>
    );
}

export default function SaleReturnsList() {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [view, setView] = useState(null);

    const fetchRows = () => {
        setLoading(true); setError(null);
        getSaleReturns().then(r => setRows(newestFirst(r, 'returnedAt')))
            .catch(err => setError(apiErrorMessage(err, 'Failed to load returns')))
            .finally(() => setLoading(false));
    };
    useEffect(fetchRows, []);
    useEffect(() => { setPage(1); }, [search, pageSize]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(r => !q || [r.returnNumber, r.saleNumber, r.reason, r.branchName].some(v => String(v || '').toLowerCase().includes(q)));
    }, [rows, search]);
    const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

    const openView = async (row) => {
        try { setView(await getSaleReturnById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load return')); }
    };

    return (
        <>
            {view && <ReturnDetailModal ret={view} onClose={() => setView(null)} />}
            <div className="stats-grid">
                <StatCard label="Returns" value={rows.length} icon="fa-rotate-left" tone="amber" loading={loading && !rows.length} />
                <StatCard label="Refunded" value={sum(rows, 'refundTotal')} icon="fa-coins" tone="red" format="money" loading={loading && !rows.length} />
                <StatCard label="Back into stock (cost)" value={sum(rows, 'costTotal')} icon="fa-warehouse" tone="blue" format="money" loading={loading && !rows.length} />
            </div>
            <div className="card table-card">
                <div className="table-toolbar">
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search returns…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <div className="spacer" />
                    <span className="muted" style={{ fontSize: 13 }}>To record a return, open the sale in Sales history → Return items.</span>
                    <button className="btn-outline" onClick={fetchRows}><i className="fa-solid fa-rotate-right" /> Refresh</button>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead><tr><th>Return</th><th>Sale</th><th>Date</th><th>Reason</th><th>Refund</th><th>Method</th><th>By</th><th style={{ width: 70 }}></th></tr></thead>
                        <tbody>
                            {loading && !rows.length ? <tr><td colSpan={8}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading returns…</div></td></tr>
                            : error ? <tr><td colSpan={8}><div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{error}</div></td></tr>
                            : pageRows.length === 0 ? <tr><td colSpan={8}><div className="table-empty"><i className="fa-solid fa-inbox" />{rows.length ? 'No returns match your search' : 'No customer returns yet'}</div></td></tr>
                            : pageRows.map(r => (
                                <tr key={r.id}>
                                    <td><div className="name-cell"><span className="name-tile"><i className="fa-solid fa-rotate-left" /></span><div className="name-title">{r.returnNumber}</div></div></td>
                                    <td>{r.saleNumber}</td>
                                    <td>{formatDate(r.returnedAt)}</td>
                                    <td style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.reason}>{r.reason}</td>
                                    <td className="num">{formatMoney(r.refundTotal)}</td>
                                    <td><span className="chip">{(r.refundMethod || '').replace(/_/g, ' ')}</span></td>
                                    <td>{r.createdByName || '—'}</td>
                                    <td style={{ textAlign: 'center' }}><RowActions actions={[{ label: 'View details', icon: 'fa-eye', onClick: () => openView(r) }]} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <TablePagination page={page} pageSize={pageSize} total={visible.length} onPage={setPage} onPageSize={setPageSize} />
            </div>
        </>
    );
}
