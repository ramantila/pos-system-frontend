"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import RowActions from '@/components/RowActions';
import ConfirmModal from '@/components/ConfirmModal';
import TablePagination from '@/components/TablePagination';
import PurchaseFormModal from '@/components/PurchaseFormModal';
import PurchaseDetailModal, { PURCHASE_STATUS_TONE as STATUS_TONE } from '@/components/PurchaseDetailModal';
import ReceivePurchaseModal from '@/components/ReceivePurchaseModal';
import { PRODUCTION_STATUS, PRODUCTION_STATUS_OPTIONS, SHIPPING_STATUS } from '@/lib/resources';
import { hasPermission } from '@/lib/permissions';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatDate, sum, newestFirst } from '@/lib/format';
import { getPurchases, getPurchaseById, deletePurchase, cancelPurchase } from '@/services/purchases';

export default function PurchasesPage() {
    const [rows, setRows]       = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError]     = useState(null);
    const [search, setSearch]   = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [productionFilter, setProductionFilter] = useState('');
    const [receiveTarget, setReceiveTarget] = useState(null);
    const [page, setPage]       = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [viewTarget, setViewTarget]   = useState(null);
    const [formTarget, setFormTarget]   = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [busyId, setBusyId]   = useState(null);

    const can = {
        view: hasPermission('PURCHASE_VIEW'), add: hasPermission('PURCHASE_CREATE'),
        edit: hasPermission('PURCHASE_UPDATE'), delete: hasPermission('PURCHASE_DELETE'),
        receive: hasPermission('PURCHASE_RECEIVE'), cancel: hasPermission('PURCHASE_CANCEL'),
    };

    const fetchRows = () => {
        setLoading(true); setError(null);
        getPurchases()
            .then(r => setRows(newestFirst(r, 'purchaseDate')))
            .catch(err => setError(apiErrorMessage(err, 'Failed to load purchases')))
            .finally(() => setLoading(false));
    };

    useEffect(fetchRows, []);
    useEffect(() => { setPage(1); }, [search, statusFilter, productionFilter, pageSize]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(r =>
            (!statusFilter || r.status === statusFilter) &&
            (!productionFilter || r.productionStatus === productionFilter) &&
            (!q || [r.purchaseNumber, r.supplierName, r.supplierInvoiceNo].some(v => String(v || '').toLowerCase().includes(q))));
    }, [rows, search, statusFilter, productionFilter]);

    const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

    const stats = [
        { label: 'Total purchases', value: rows.length, icon: 'fa-truck-ramp-box', tone: 'teal' },
        { label: 'Draft', value: rows.filter(r => r.status === 'DRAFT').length, icon: 'fa-pen', tone: 'amber' },
        { label: 'Received', value: rows.filter(r => r.status === 'RECEIVED').length, icon: 'fa-circle-check', tone: 'green' },
        { label: 'Landed cost', value: rows.filter(r => r.status !== 'CANCELLED').reduce((t, r) => t + (Number(r.landedTotal ?? r.totalAmount) || 0), 0), icon: 'fa-coins', tone: 'blue', format: 'money' },
        { label: 'Balance owed (RMB)', value: sum(rows.filter(r => r.status !== 'CANCELLED'), 'balance'), icon: 'fa-yen-sign', tone: 'red', format: 'money', currency: 'RMB' },
    ];

    const openReceive = async (row) => {
        try { setReceiveTarget(await getPurchaseById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load purchase')); }
    };

    const openView = async (row) => {
        try { setViewTarget(await getPurchaseById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load purchase')); }
    };

    const act = async (row, label, fn) => {
        setBusyId(row.id);
        try {
            await fn(row.id);
            toast.success(`Purchase ${label}`);
            fetchRows();
        } catch (err) {
            toast.error(apiErrorMessage(err, `Failed to ${label} purchase`));
        } finally {
            setBusyId(null);
        }
    };

    const handleDeleteConfirm = async () => {
        setDeleting(true);
        try {
            await deletePurchase(deleteTarget.id);
            toast.success('Purchase deleted');
            setDeleteTarget(null);
            fetchRows();
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to delete purchase'));
        } finally {
            setDeleting(false);
        }
    };

    if (!can.view) return (
        <>
            <PageHeader title="Purchases" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view purchases.</div>
        </>
    );

    return (
        <>
            {deleteTarget && (
                <ConfirmModal title="Delete purchase"
                    message={<>Are you sure you want to delete draft purchase <strong>{deleteTarget.purchaseNumber}</strong>?</>}
                    onConfirm={handleDeleteConfirm} onCancel={() => setDeleteTarget(null)} loading={deleting} />
            )}
            {viewTarget && (
                <PurchaseDetailModal purchase={viewTarget} onClose={() => setViewTarget(null)}
                    onEdit={can.edit && viewTarget.status === 'DRAFT' ? () => { setFormTarget({ id: viewTarget.id }); setViewTarget(null); } : undefined}
                    onReceive={can.receive && viewTarget.status === 'DRAFT' ? () => setReceiveTarget(viewTarget) : undefined} />
            )}
            {receiveTarget && (
                <ReceivePurchaseModal purchase={receiveTarget} onClose={() => setReceiveTarget(null)}
                    onDone={(updated) => { if (viewTarget && updated) setViewTarget(updated); fetchRows(); }} />
            )}
            {formTarget && <PurchaseFormModal id={formTarget.id} onClose={() => setFormTarget(null)} onSaved={fetchRows} />}

            <PageHeader title="Purchases" />

            <div className="stats-grid">
                {stats.map(s => <StatCard key={s.label} {...s} loading={loading && !rows.length} />)}
            </div>

            <div className="card table-card">
                {loading && rows.length > 0 && <div className="table-loading"><i className="fa-solid fa-spinner fa-spin spin-lg" /></div>}

                <div className="table-toolbar">
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search purchases…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <div className="select-outline">
                        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                            <option value="">All statuses</option>
                            <option value="DRAFT">Draft</option>
                            <option value="RECEIVED">Received</option>
                            <option value="CANCELLED">Cancelled</option>
                        </select>
                    </div>
                    <div className="select-outline">
                        <select value={productionFilter} onChange={e => setProductionFilter(e.target.value)} aria-label="Production status">
                            <option value="">All production</option>
                            {PRODUCTION_STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                    </div>
                    <div className="spacer" />
                    {can.add && (
                        <button className="btn-primary" onClick={() => setFormTarget({})}>
                            <i className="fa-solid fa-plus" /> New Purchase
                        </button>
                    )}
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Purchase</th><th>Supplier</th><th>Date</th><th>Production</th><th>Shipping</th><th>Landed cost</th><th>Balance (RMB)</th><th>Status</th>
                                <th style={{ textAlign: 'center', width: 90 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && !rows.length ? (
                                <tr><td colSpan={9}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading purchases…</div></td></tr>
                            ) : error ? (
                                <tr><td colSpan={9}><div className="table-empty error">
                                    <i className="fa-solid fa-circle-exclamation" />{error}
                                    <div><button className="btn-outline" onClick={fetchRows}><i className="fa-solid fa-rotate-right" /> Retry</button></div>
                                </div></td></tr>
                            ) : pageRows.length === 0 ? (
                                <tr><td colSpan={9}><div className="table-empty"><i className="fa-solid fa-inbox" />{rows.length ? 'No purchases match your search' : 'No purchases yet'}</div></td></tr>
                            ) : pageRows.map(row => (
                                <tr key={row.id}>
                                    <td>
                                        <div className="name-cell">
                                            <span className="name-tile"><i className="fa-solid fa-truck-ramp-box" /></span>
                                            <div>
                                                <div className="name-title">{row.purchaseNumber}</div>
                                                <div className="name-sub">{row.supplierInvoiceNo || '—'}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>{row.supplierName}</td>
                                    <td>{formatDate(row.purchaseDate)}</td>
                                    <td>{row.productionStatus
                                        ? <span className={`status-chip tone-${PRODUCTION_STATUS[row.productionStatus]?.tone || 'teal'}`}>{PRODUCTION_STATUS[row.productionStatus]?.label || row.productionStatus}</span>
                                        : <span className="muted">—</span>}
                                        {row.expectedCompletionDate && !row.actualCompletionDate && <div className="name-sub">due {formatDate(row.expectedCompletionDate)}</div>}
                                    </td>
                                    <td>{row.shipmentId
                                        ? <span className={`status-chip tone-${SHIPPING_STATUS[row.shippingStatus]?.tone || 'teal'}`}><i className={`fa-solid ${SHIPPING_STATUS[row.shippingStatus]?.icon || 'fa-ship'}`} /> {SHIPPING_STATUS[row.shippingStatus]?.label || row.shippingStatus}</span>
                                        : <span className="muted">—</span>}</td>
                                    <td className="num">{formatMoney(row.landedTotal ?? row.totalAmount)}<div className="name-sub">{row.itemCount} line{row.itemCount === 1 ? '' : 's'}</div></td>
                                    <td className="num">{Number(row.balance) > 0 ? formatMoney(row.balance, 'RMB') : <span className="muted">—</span>}</td>
                                    <td><span className={`status-chip tone-${STATUS_TONE[row.status] || 'teal'}`}>{row.status}</span></td>
                                    <td style={{ textAlign: 'center' }}>
                                        {busyId === row.id ? <i className="fa-solid fa-spinner fa-spin" /> : (
                                            <RowActions actions={[
                                                { label: 'View details', icon: 'fa-eye', onClick: () => openView(row) },
                                                { label: 'Edit', icon: 'fa-pen', onClick: () => setFormTarget({ id: row.id }), hidden: !can.edit || row.status !== 'DRAFT' },
                                                { label: 'Receive goods', icon: 'fa-box-open', onClick: () => openReceive(row), hidden: !can.receive || row.status !== 'DRAFT' },
                                                { label: 'Cancel', icon: 'fa-ban', onClick: () => act(row, 'cancelled', cancelPurchase), hidden: !can.cancel || row.status !== 'DRAFT' },
                                                { label: 'Delete', icon: 'fa-trash', danger: true, onClick: () => setDeleteTarget(row), hidden: !can.delete || row.status !== 'DRAFT' },
                                            ]} />
                                        )}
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
