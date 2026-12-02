"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';

import StatCard from '@/components/StatCard';
import RowActions from '@/components/RowActions';
import TablePagination from '@/components/TablePagination';
import SaleDetailModal from '@/components/SaleDetailModal';
import VoidReasonModal from '@/components/VoidReasonModal';
import SaleReturnModal from '@/components/SaleReturnModal';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatDate, sum, newestFirst } from '@/lib/format';
import { getSales, getSaleById, voidSale } from '@/services/sales';
import { notifyStockChanged } from '@/lib/stockNav';

const VOID_RESOURCE = { singular: 'Sale', label: r => r.saleNumber };

export default function SalesHistory() {
    const [rows, setRows]       = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError]     = useState(null);
    const [search, setSearch]   = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [branchFilter, setBranchFilter] = useState('');
    const [page, setPage]       = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [viewTarget, setViewTarget]   = useState(null);
    const [voidTarget, setVoidTarget]   = useState(null);
    const [returnTarget, setReturnTarget] = useState(null);

    const can = { view: hasPermission('SALE_VIEW'), void: hasPermission('SALE_VOID'), ret: hasPermission('SALE_RETURN_CREATE'),
        // Administrators (SALE_VIEW_ALL_BRANCHES) see every branch; everyone else only their own branch's sales.
        all: hasPermission('SALE_VIEW_ALL_BRANCHES') };
    const [myBranch] = useState(() => getCurrentUser()?.branch || '');
    const branchOptions = useMemo(() => {
        const m = new Map();
        rows.forEach(r => r.branchId && m.set(String(r.branchId), r.branchName));
        return [...m].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    }, [rows]);

    const fetchRows = () => {
        setLoading(true); setError(null);
        getSales()
            .then(r => setRows(newestFirst(r, 'soldAt')))
            .catch(err => setError(apiErrorMessage(err, 'Failed to load sales')))
            .finally(() => setLoading(false));
    };

    useEffect(fetchRows, []);
    useEffect(() => { setPage(1); }, [search, statusFilter, branchFilter, pageSize]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(r =>
            (!statusFilter || r.status === statusFilter) &&
            (!branchFilter || String(r.branchId) === branchFilter) &&
            (!q || [r.saleNumber, r.customerName].some(v => String(v || '').toLowerCase().includes(q))));
    }, [rows, search, statusFilter, branchFilter]);

    const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

    const completed = rows.filter(r => r.status !== 'VOIDED');
    const stats = [
        { label: 'Total sales', value: rows.length, icon: 'fa-cash-register', tone: 'teal' },
        { label: 'Completed', value: completed.length, icon: 'fa-circle-check', tone: 'green' },
        { label: 'Cancelled', value: rows.filter(r => r.status === 'VOIDED').length, icon: 'fa-ban', tone: 'red' },
        { label: 'Revenue', value: sum(completed, 'total'), icon: 'fa-coins', tone: 'blue', format: 'money' },
    ];

    const openReturn = async (row) => {
        try { setReturnTarget(await getSaleById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load sale')); }
    };

    const openView = async (row) => {
        try { setViewTarget(await getSaleById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load sale')); }
    };

    if (!can.view) return (
        <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view sales.</div>
    );

    return (
        <>
            {viewTarget && <SaleDetailModal sale={viewTarget} onClose={() => setViewTarget(null)}
                onReturn={can.ret ? () => setReturnTarget(viewTarget) : undefined} />}
            {returnTarget && (
                <SaleReturnModal sale={returnTarget} onClose={() => setReturnTarget(null)}
                    onDone={async () => {
                        fetchRows();
                        if (viewTarget) { try { setViewTarget(await getSaleById(viewTarget.id)); } catch { /* keep the old copy */ } }
                    }} />
            )}
            {voidTarget && (
                <VoidReasonModal resource={VOID_RESOURCE} row={voidTarget} onClose={() => setVoidTarget(null)} onDone={fetchRows}
                    action={{
                        verb: 'sale', onConfirm: (id, reason) => voidSale(id, reason).then(r => { notifyStockChanged(); return r; }),
                        when: 'only for a sale made by mistake (wrong items, rung up twice, customer did not pay).',
                        effects: [
                            'The sale is marked Cancelled and no longer counts in revenue, profit or reports.',
                            'All its items go back into this branch’s stock.',
                            'It stays in the list with your reason, so you can still see it.',
                        ],
                        instead: 'Customer brought items back? Use “Return items” instead — that records a refund.',
                        placeholder: 'e.g. rung up twice',
                    }} />
            )}

            <div className="stats-grid">
                {stats.map(s => <StatCard key={s.label} {...s} loading={loading && !rows.length} />)}
            </div>

            <div className="card table-card">
                {loading && rows.length > 0 && <div className="table-loading"><i className="fa-solid fa-spinner fa-spin spin-lg" /></div>}

                <div className="table-toolbar">
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search sales…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <div className="select-outline">
                        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                            <option value="">All statuses</option>
                            <option value="COMPLETED">Completed</option>
                            <option value="VOIDED">Cancelled</option>
                        </select>
                    </div>
                    {can.all ? (
                        <div className="select-outline">
                            <select value={branchFilter} onChange={e => setBranchFilter(e.target.value)} aria-label="Branch">
                                <option value="">All branches</option>
                                {branchOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        </div>
                    ) : myBranch && (
                        <span className="muted"><i className="fa-solid fa-store" /> {myBranch} only</span>
                    )}
                    <div className="spacer" />
                    <button className="btn-outline" onClick={fetchRows}><i className="fa-solid fa-rotate-right" /> Refresh</button>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Sale</th>{can.all && <th>Branch</th>}<th>Customer</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th>
                                <th style={{ textAlign: 'center', width: 90 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && !rows.length ? (
                                <tr><td colSpan={can.all ? 8 : 7}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading sales…</div></td></tr>
                            ) : error ? (
                                <tr><td colSpan={can.all ? 8 : 7}><div className="table-empty error">
                                    <i className="fa-solid fa-circle-exclamation" />{error}
                                    <div><button className="btn-outline" onClick={fetchRows}><i className="fa-solid fa-rotate-right" /> Retry</button></div>
                                </div></td></tr>
                            ) : pageRows.length === 0 ? (
                                <tr><td colSpan={can.all ? 8 : 7}><div className="table-empty"><i className="fa-solid fa-inbox" />{rows.length ? 'No sales match your search' : 'No sales yet'}</div></td></tr>
                            ) : pageRows.map(row => (
                                <tr key={row.id}>
                                    <td>
                                        <div className="name-cell">
                                            <span className="name-tile"><i className="fa-solid fa-receipt" /></span>
                                            <div className="name-title">{row.saleNumber}</div>
                                        </div>
                                    </td>
                                    {can.all && <td>{row.branchName || '—'}</td>}
                                    <td>{row.customerName || 'Walk-in'}</td>
                                    <td>{formatDate(row.soldAt)}</td>
                                    <td className="num">{row.itemCount}</td>
                                    <td className="num">{formatMoney(row.total)}</td>
                                    <td><span className={`status-chip tone-${row.status === 'VOIDED' ? 'red' : 'green'}`}>{row.status === 'VOIDED' ? 'Cancelled' : 'Completed'}</span></td>
                                    <td style={{ textAlign: 'center' }}>
                                        <RowActions actions={[
                                            { label: 'View receipt', icon: 'fa-eye', onClick: () => openView(row) },
                                            { label: 'Return items', icon: 'fa-rotate-left', onClick: () => openReturn(row), hidden: !can.ret || row.status !== 'COMPLETED' },
                                            { label: 'Cancel sale', icon: 'fa-ban', danger: true, onClick: () => setVoidTarget(row), hidden: !can.void || row.status === 'VOIDED' },
                                        ]} />
                                    </td>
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
