"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import RowActions from '@/components/RowActions';
import TablePagination from '@/components/TablePagination';
import StockTransferFormModal from '@/components/StockTransferFormModal';
import StockTransferDetailModal, { TRANSFER_STATUS } from '@/components/StockTransferDetailModal';
import TransferActionModal from '@/components/TransferActionModal';
import SelectField from '@/components/SelectField';
import useLookups from '@/lib/useLookups';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatNumber, formatDate, newestFirst } from '@/lib/format';
import { getTransfers, getTransferById } from '@/services/transfers';

const TABS = [
    { key: 'all', label: 'All', icon: 'fa-list' },
    { key: 'incoming', label: 'Incoming', icon: 'fa-arrow-down' },
    { key: 'outgoing', label: 'Outgoing', icon: 'fa-arrow-up' },
];

// Name, user id and date of the sender / receiver in a table cell.
function ListUser({ name, id, at }) {
    if (!id && !name) return <span className="muted">—</span>;
    return (
        <div className="list-user">
            <div className="list-user-name">{name || 'Unknown user'}</div>
            {id && <div className="list-user-id" title={id}>ID: <code>{id}</code></div>}
            <div className="name-sub">{formatDate(at)}</div>
        </div>
    );
}

export default function TransfersPage() {
    const [me, setMe] = useState(null);
    const [can, setCan] = useState({});
    const [tab, setTab] = useState('all');
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [showForm, setShowForm] = useState(false);
    const [viewTarget, setViewTarget] = useState(null);
    const [action, setAction] = useState(null); // { kind, transfer }
    // Users who see every branch can look at Incoming / Outgoing from any branch or store ('' = all).
    const [focusId, setFocusId] = useState('');
    const { lookups } = useLookups(['locations']);

    useEffect(() => {
        const u = getCurrentUser();
        setMe(u);
        setCan({
            view: hasPermission('TRANSFER_VIEW'), add: hasPermission('TRANSFER_CREATE'),
            receive: hasPermission('TRANSFER_RECEIVE'), cancel: hasPermission('TRANSFER_CANCEL'),
            // Without it the backend returns only transfers to or from the user's branch.
            viewAll: hasPermission('TRANSFER_VIEW_ALL_BRANCHES'),
        });
    }, []);

    const myBranch = me?.branchId ? String(me.branchId) : null;
    // The branch Incoming / Outgoing are seen from: the one picked (all-branches users), else the user's own.
    const focus = (can.viewAll && focusId) || myBranch;
    const focusName = focus ? (lookups.locations?.map.get(focus) || (focus === myBranch ? me?.branch : '')) : '';

    const fetchRows = () => {
        if (!me) return;
        setLoading(true); setError(null);
        const params = tab === 'all'
            ? (can.viewAll && focusId ? { branchId: focusId } : {})
            : (focus ? { branchId: focus, direction: tab } : {});
        getTransfers(params)
            .then(r => setRows(newestFirst(r, 'sentAt')))
            .catch(err => setError(apiErrorMessage(err, 'Failed to load transfers')))
            .finally(() => setLoading(false));
    };

    useEffect(fetchRows, [me, tab, focusId]);
    useEffect(() => { setPage(1); }, [search, statusFilter, pageSize, tab, focusId]);

    // Who may do what on a transfer (the backend enforces the same branch rules).
    const isIncoming = (t) => !myBranch || String(t.toBranchId) === myBranch;
    const isOutgoing = (t) => !myBranch || String(t.fromBranchId) === myBranch;
    const canAccept = (t) => can.receive && t.status === 'IN_TRANSIT' && isIncoming(t);
    const canCancel = (t) => can.cancel && t.status === 'IN_TRANSIT' && isOutgoing(t);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(r =>
            (!statusFilter || r.status === statusFilter) &&
            (!q || [r.transferNumber, r.fromBranchName, r.toBranchName].some(v => String(v || '').toLowerCase().includes(q))));
    }, [rows, search, statusFilter]);
    const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

    const waiting = rows.filter(r => r.status === 'IN_TRANSIT' && isIncoming(r));
    const stats = [
        { label: tab === 'outgoing' ? 'In transit' : 'Awaiting acceptance', value: rows.filter(r => r.status === 'IN_TRANSIT').length, icon: 'fa-truck-fast', tone: 'amber' },
        { label: 'Received', value: rows.filter(r => r.status === 'RECEIVED').length, icon: 'fa-circle-check', tone: 'green' },
        { label: 'Rejected / cancelled', value: rows.filter(r => r.status === 'REJECTED' || r.status === 'CANCELLED').length, icon: 'fa-ban', tone: 'red' },
        { label: 'Value in transit', value: rows.filter(r => r.status === 'IN_TRANSIT').reduce((s, r) => s + (Number(r.totalValue) || 0), 0), icon: 'fa-coins', tone: 'blue', format: 'money' },
    ];

    const openView = async (row) => {
        try { setViewTarget(await getTransferById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load transfer')); }
    };

    const startAction = async (kind, row) => {
        try {
            const full = row.items?.length ? row : await getTransferById(row.id);
            setAction({ kind, transfer: full });
        } catch (err) { toast.error(apiErrorMessage(err, 'Failed to load transfer')); }
    };

    const afterAction = (updated) => {
        if (viewTarget && updated) setViewTarget(updated);
        fetchRows();
    };

    if (me && !can.view) return (
        <>
            <PageHeader title="Stock Transfers" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view stock transfers.</div>
        </>
    );

    return (
        <>
            {showForm && <StockTransferFormModal onClose={() => setShowForm(false)} onSaved={(t) => {
                // Show the new transfer: under Outgoing when it left this user's branch, otherwise under All.
                const next = myBranch && t && String(t.fromBranchId) === myBranch ? 'outgoing' : 'all';
                if (next === tab) fetchRows(); else setTab(next);
            }} />}
            {viewTarget && (
                <StockTransferDetailModal transfer={viewTarget} onClose={() => setViewTarget(null)}
                    onAccept={canAccept(viewTarget) ? () => setAction({ kind: 'accept', transfer: viewTarget }) : undefined}
                    onReject={canAccept(viewTarget) ? () => setAction({ kind: 'reject', transfer: viewTarget }) : undefined}
                    onCancel={canCancel(viewTarget) ? () => setAction({ kind: 'cancel', transfer: viewTarget }) : undefined} />
            )}
            {action && <TransferActionModal kind={action.kind} transfer={action.transfer} onClose={() => setAction(null)} onDone={afterAction} />}

            <PageHeader title="Stock Transfers" />

            <div className="transfer-head">
                <div className="pos-tabs" role="tablist" aria-label="Transfers">
                {TABS.filter(t => focus || t.key === 'all').map(t => (
                    <button key={t.key} role="tab" aria-selected={tab === t.key} type="button" className={`pos-tab${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
                        <i className={`fa-solid ${t.icon}`} /> {t.key === 'all'
                            ? (!can.viewAll ? 'All (my branch)' : focusId ? `All · ${focusName}` : 'All')
                            : `${t.label}${focusName ? ` · ${focusName}` : ''}`}
                        {t.key === 'incoming' && tab === 'incoming' && waiting.length > 0 && <span className="tab-count">{waiting.length}</span>}
                    </button>
                ))}
                </div>
                {can.viewAll && (
                    <div className="transfer-focus">
                        <SelectField id="trf-focus" value={focusId} options={lookups.locations?.options || []}
                            onChange={v => setFocusId(v || '')} placeholder={myBranch ? `My branch (${me?.branch || '—'})` : 'All branches & stores'} />
                    </div>
                )}
            </div>

            {can.receive && tab !== 'outgoing' && waiting.length > 0 && (
                <div className="alert tone-amber transfer-waiting">
                    <i className="fa-solid fa-box-open" style={{ marginTop: 2 }} />
                    <div style={{ flex: 1 }}>
                        <strong>{waiting.length} transfer{waiting.length === 1 ? '' : 's'} waiting for {myBranch ? 'your branch' : 'acceptance'}.</strong>{' '}
                        Check the goods when they arrive, then accept them to add them to stock.
                    </div>
                </div>
            )}

            <div className="stats-grid">
                {stats.map(s => <StatCard key={s.label} {...s} loading={loading && !rows.length} />)}
            </div>

            <div className="card table-card">
                {loading && rows.length > 0 && <div className="table-loading"><i className="fa-solid fa-spinner fa-spin spin-lg" /></div>}

                <div className="table-toolbar">
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search transfers…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <div className="select-outline">
                        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                            <option value="">All statuses</option>
                            {Object.entries(TRANSFER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                    </div>
                    <div className="spacer" />
                    {can.add && (
                        <button className="btn-primary" onClick={() => setShowForm(true)}>
                            <i className="fa-solid fa-truck-arrow-right" /> Send Stock
                        </button>
                    )}
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Transfer</th><th>From → To</th><th>Sent by</th><th>Received by</th><th>Qty</th><th>Value</th><th>Status</th>
                                <th style={{ textAlign: 'center', width: 150 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && !rows.length ? (
                                <tr><td colSpan={8}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading transfers…</div></td></tr>
                            ) : error ? (
                                <tr><td colSpan={8}><div className="table-empty error">
                                    <i className="fa-solid fa-circle-exclamation" />{error}
                                    <div><button className="btn-outline" onClick={fetchRows}><i className="fa-solid fa-rotate-right" /> Retry</button></div>
                                </div></td></tr>
                            ) : pageRows.length === 0 ? (
                                <tr><td colSpan={8}><div className="table-empty"><i className="fa-solid fa-inbox" />
                                    {rows.length ? 'No transfers match your search' : tab === 'incoming' ? 'No stock has been sent to your branch' : 'No transfers yet'}
                                </div></td></tr>
                            ) : pageRows.map(row => {
                                const st = TRANSFER_STATUS[row.status] || { label: row.status, tone: 'teal' };
                                const accept = canAccept(row);
                                return (
                                    <tr key={row.id} className={accept ? 'row-attention' : ''}>
                                        <td>
                                            <div className="name-cell">
                                                <span className="name-tile"><i className={`fa-solid ${st.icon || 'fa-truck'}`} /></span>
                                                <div>
                                                    <div className="name-title">{row.transferNumber}</div>
                                                    <div className="name-sub">{row.itemCount} line{row.itemCount === 1 ? '' : 's'}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td><span className="transfer-pair">{row.fromBranchName} <i className="fa-solid fa-arrow-right" aria-label="to" /> {row.toBranchName}</span></td>
                                        <td><ListUser name={row.sentByName} id={row.sentBy} at={row.sentAt} /></td>
                                        <td>
                                            {row.status === 'RECEIVED' ? <ListUser name={row.receivedByName} id={row.receivedBy} at={row.receivedAt} /> : <span className="muted">{row.status === 'IN_TRANSIT' ? 'Pending' : '—'}</span>}
                                        </td>
                                        <td className="num">{formatNumber(row.totalQuantity)}</td>
                                        <td className="num">{formatMoney(row.totalValue)}</td>
                                        <td><span className={`status-chip tone-${st.tone}`}>{st.label}</span></td>
                                        <td style={{ textAlign: 'center' }}>
                                            <div className="transfer-actions">
                                                {accept && (
                                                    <button className="btn-primary btn-sm" onClick={() => startAction('accept', row)}>
                                                        <i className="fa-solid fa-check" /> Accept
                                                    </button>
                                                )}
                                                <RowActions actions={[
                                                    { label: 'View details', icon: 'fa-eye', onClick: () => openView(row) },
                                                    { label: 'Accept received', icon: 'fa-check', onClick: () => startAction('accept', row), hidden: !accept },
                                                    { label: 'Reject', icon: 'fa-xmark', danger: true, onClick: () => startAction('reject', row), hidden: !accept },
                                                    { label: 'Cancel transfer', icon: 'fa-ban', danger: true, onClick: () => startAction('cancel', row), hidden: !canCancel(row) },
                                                ]} />
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <TablePagination page={page} pageSize={pageSize} total={visible.length} onPage={setPage} onPageSize={setPageSize} />
            </div>
        </>
    );
}
