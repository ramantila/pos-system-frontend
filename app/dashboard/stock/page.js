"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import RowActions from '@/components/RowActions';
import TablePagination from '@/components/TablePagination';
import StockAdjustmentModal from '@/components/StockAdjustmentModal';
import ReorderLevelModal from '@/components/ReorderLevelModal';
import StockControlTable from '@/components/StockControlTable';
import SelectField from '@/components/SelectField';
import useLookups from '@/lib/useLookups';
import { STOCK_BRANCH_SELECT, STOCK_BRANCH_CHANGED, stockBranchFromUrl, notifyStockChanged } from '@/lib/stockNav';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatDate, formatNumber, newestFirst } from '@/lib/format';
import { getStockControl, getStockLevels, getStockMovements, getStockAdjustments, getStockValuation, getStockAdjustmentById } from '@/services/stock';

const TABS = [
    { id: 'control', label: 'Stock control (by design)', icon: 'fa-clipboard-list' },
    { id: 'levels', label: 'Stock levels', icon: 'fa-warehouse' },
    { id: 'movements', label: 'Movements', icon: 'fa-right-left' },
    { id: 'adjustments', label: 'Adjustments', icon: 'fa-dolly' },
];

function AdjustmentDetailModal({ adjustment, onClose }) {
    return (
        <div className="modal-root" role="dialog" aria-modal="true">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel wide">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-dolly" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 className="fm-title">{adjustment.adjustmentNumber}</h3>
                        <p className="fm-subtitle">{adjustment.branchName} · {adjustment.reason}</p>
                    </div>
                    <button className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>
                <div className="detail-grid">
                    <div className="detail-row"><div className="detail-label">Adjusted at</div><div className="detail-value">{formatDate(adjustment.adjustedAt)}</div></div>
                    <div className="detail-row"><div className="detail-label">Total value</div><div className="detail-value">{formatMoney(adjustment.totalValue)}</div></div>
                    <div className="detail-row" style={{ gridColumn: '1 / -1' }}><div className="detail-label">Notes</div><div className="detail-value">{adjustment.notes || '—'}</div></div>
                </div>
                <div style={{ padding: '0 36px 20px', overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead><tr><th>Item</th><th>Qty change</th><th>Unit cost</th><th>Value change</th><th>Qty after</th></tr></thead>
                        <tbody>
                            {(adjustment.lines || []).map(l => (
                                <tr key={l.id}>
                                    <td>{l.productName} {[l.size, l.color].filter(Boolean).join(' / ')}</td>
                                    <td className="num">{l.quantityChange}</td>
                                    <td className="num">{formatMoney(l.unitCost)}</td>
                                    <td className="num">{formatMoney(l.valueChange)}</td>
                                    <td className="num">{l.quantityAfter}</td>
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

export default function StockPage() {
    const [tab, setTab] = useState('control');
    // null until the ?branch= in the URL has been read (the sidebar links here per branch/store).
    const [branchId, setBranchId] = useState(null);
    const [rows, setRows]       = useState([]);
    const [valuation, setValuation] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError]     = useState(null);
    const [search, setSearch]   = useState('');
    const [page, setPage]       = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [lowOnly, setLowOnly] = useState(false);
    const [reorderTarget, setReorderTarget] = useState(null);
    const [adjustmentOpen, setAdjustmentOpen] = useState(false);
    const [adjustmentView, setAdjustmentView] = useState(null);

    const { lookups } = useLookups(['locations']);
    const can = { view: hasPermission('STOCK_VIEW'), adjust: hasPermission('STOCK_ADJUST'), all: hasPermission('STOCK_VIEW_ALL_BRANCHES') };
    // Without STOCK_VIEW_ALL_BRANCHES the page is fixed to the user's own branch.
    const ownBranchId = String(getCurrentUser().branchId || '');

    // Each tab returns a different row shape, so only the latest request may fill the table.
    const requestId = useRef(0);
    const fetchRows = () => {
        const req = ++requestId.current;
        setLoading(true); setError(null);
        const branch = branchId ? { branchId } : {};
        const loader = tab === 'control' ? getStockControl({ ...branch, lowStockOnly: lowOnly })
            : tab === 'levels' ? getStockLevels({ ...branch, lowStockOnly: lowOnly })
            : tab === 'movements' ? getStockMovements()
            : getStockAdjustments();
        Promise.all([loader, tab === 'levels' || tab === 'control' ? getStockValuation(branchId || undefined) : Promise.resolve(null)])
            .then(([data, val]) => { if (req !== requestId.current) return; setRows(tab === 'movements' || tab === 'adjustments' ? newestFirst(data, 'adjustedAt') : data); if (val) setValuation(val); })
            .catch(err => { if (req === requestId.current) setError(apiErrorMessage(err, 'Failed to load stock data')); })
            .finally(() => { if (req === requestId.current) setLoading(false); });
    };

    // Clear the old tab's rows straight away so the next table never renders them.
    const switchTab = (id) => { if (id === tab) return; setRows([]); setLoading(true); setTab(id); };

    useEffect(() => { if (branchId !== null) fetchRows(); }, [tab, lowOnly, branchId]);

    useEffect(() => {
        if (!hasPermission('STOCK_VIEW_ALL_BRANCHES')) { setBranchId(String(getCurrentUser().branchId || '')); return; }
        setBranchId(stockBranchFromUrl());
        const onSelect = (e) => setBranchId(e.detail || '');
        window.addEventListener(STOCK_BRANCH_SELECT, onSelect);
        return () => window.removeEventListener(STOCK_BRANCH_SELECT, onSelect);
    }, []);
    // Keep the URL and the sidebar highlight in step with the branch filter.
    useEffect(() => {
        if (branchId === null) return;
        const url = new URL(window.location.href);
        if (branchId) url.searchParams.set('branch', branchId); else url.searchParams.delete('branch');
        window.history.replaceState(window.history.state, '', url);
        window.dispatchEvent(new CustomEvent(STOCK_BRANCH_CHANGED, { detail: branchId }));
    }, [branchId]);
    useEffect(() => { setPage(1); setSearch(''); }, [tab]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter(r => [r.productName, r.styleCode, r.sku, r.branchName, r.adjustmentNumber, r.type].some(v => String(v || '').toLowerCase().includes(q)));
    }, [rows, search]);
    const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

    const openAdjustment = async (row) => {
        try { setAdjustmentView(await getStockAdjustmentById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load adjustment')); }
    };

    if (!can.view) return (
        <>
            <PageHeader title="Stock" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view stock.</div>
        </>
    );

    return (
        <>
            {reorderTarget && <ReorderLevelModal row={reorderTarget} onClose={() => setReorderTarget(null)} onDone={fetchRows} />}
            {adjustmentOpen && <StockAdjustmentModal onClose={() => setAdjustmentOpen(false)} onSaved={() => { fetchRows(); notifyStockChanged(); }} />}
            {adjustmentView && <AdjustmentDetailModal adjustment={adjustmentView} onClose={() => setAdjustmentView(null)} />}

            <PageHeader title="Stock" />

            {valuation && (
                <div className="stats-grid">
                    <StatCard label="Items in stock" value={valuation.itemsInStock} icon="fa-boxes-stacked" tone="teal" />
                    <StatCard label="Total quantity" value={valuation.totalQuantity} icon="fa-cubes" tone="blue" />
                    <StatCard label="Stock value" value={valuation.totalValue} icon="fa-coins" tone="green" format="money" />
                    <StatCard label="Low stock items" value={valuation.lowStockCount} icon="fa-triangle-exclamation" tone="amber" />
                </div>
            )}

            <div className="card table-card">
                {loading && rows.length > 0 && <div className="table-loading"><i className="fa-solid fa-spinner fa-spin spin-lg" /></div>}

                <div className="table-toolbar">
                    <div className="select-outline">
                        <select value={tab} onChange={e => switchTab(e.target.value)}>
                            {TABS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                    </div>
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    {(tab === 'levels' || tab === 'control') && !can.all && (
                        <span className="status-chip tone-blue"><i className="fa-solid fa-store" /> {lookups?.locations?.map.get(ownBranchId) || getCurrentUser().branch || 'My branch'}</span>
                    )}
                    {(tab === 'levels' || tab === 'control') && can.all && (
                        <div style={{ width: 200 }}>
                            <SelectField id="stock-branch" value={branchId || ''} options={lookups?.locations?.options || []}
                                onChange={v => setBranchId(v || '')} placeholder="All branches & stores" />
                        </div>
                    )}
                    {(tab === 'levels' || tab === 'control') && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                            <input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)} /> Low stock only
                        </label>
                    )}
                    <div className="spacer" />
                    {tab === 'adjustments' && can.adjust && (
                        <button className="btn-primary" onClick={() => setAdjustmentOpen(true)}>
                            <i className="fa-solid fa-plus" /> New Adjustment
                        </button>
                    )}
                </div>

                <div style={{ overflowX: 'auto' }}>
                    {tab === 'control' && (
                        <StockControlTable rows={pageRows} loading={loading && !rows.length} error={error} branchSelected={!!branchId}
                            isBranch={!!branchId && (lookups?.locations?.rows || []).some(r => String(r.id) === String(branchId) && r.kind === 'BRANCH')} />
                    )}
                    {tab === 'levels' && (
                        <table className="data-table">
                            <thead><tr><th>Item</th><th>Branch</th><th>Qty</th><th>Avg cost</th><th>Value</th><th>Reorder level</th><th>Status</th><th style={{ width: 70 }}></th></tr></thead>
                            <tbody>
                                {loading ? <tr><td colSpan={8}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div></td></tr>
                                : error ? <tr><td colSpan={8}><div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{error}</div></td></tr>
                                : pageRows.length === 0 ? <tr><td colSpan={8}><div className="table-empty"><i className="fa-solid fa-inbox" />No stock records</div></td></tr>
                                : pageRows.map((r, i) => (
                                    <tr key={`${r.branchId ?? 'b'}-${r.variantId ?? r.id ?? i}`}>
                                        <td><div className="name-title">{r.productName}</div><div className="name-sub">{[r.size, r.color].filter(Boolean).join(' / ')} {r.sku ? `· ${r.sku}` : ''}</div></td>
                                        <td>{r.branchName}</td>
                                        <td className="num">{formatNumber(r.quantity)}</td>
                                        <td className="num">{formatMoney(r.averageCost)}</td>
                                        <td className="num">{formatMoney(r.stockValue)}</td>
                                        <td className="num">{r.reorderLevel ?? '—'}</td>
                                        <td>{r.lowStock ? <span className="status-chip tone-amber">Low</span> : <span className="status-chip tone-green">OK</span>}</td>
                                        <td style={{ textAlign: 'center' }}>
                                            <RowActions actions={[{ label: 'Set reorder level', icon: 'fa-gauge', onClick: () => setReorderTarget(r), hidden: !can.adjust }]} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'movements' && (
                        <table className="data-table">
                            <thead><tr><th>Item</th><th>Branch</th><th>Type</th><th>Qty change</th><th>Qty after</th><th>Reference</th><th>When</th></tr></thead>
                            <tbody>
                                {loading ? <tr><td colSpan={7}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div></td></tr>
                                : error ? <tr><td colSpan={7}><div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{error}</div></td></tr>
                                : pageRows.length === 0 ? <tr><td colSpan={7}><div className="table-empty"><i className="fa-solid fa-inbox" />No movements yet</div></td></tr>
                                : pageRows.map(r => (
                                    <tr key={r.id}>
                                        <td><div className="name-title">{r.productName}</div><div className="name-sub">{[r.size, r.color].filter(Boolean).join(' / ')}</div></td>
                                        <td>{r.branchName}</td>
                                        <td><span className="chip">{r.type}</span></td>
                                        <td className="num">{r.quantityChange}</td>
                                        <td className="num">{r.quantityAfter}</td>
                                        <td>{r.referenceNumber || '—'}</td>
                                        <td>{formatDate(r.createdAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'adjustments' && (
                        <table className="data-table">
                            <thead><tr><th>Adjustment</th><th>Branch</th><th>Reason</th><th>Value</th><th>When</th><th style={{ width: 70 }}></th></tr></thead>
                            <tbody>
                                {loading ? <tr><td colSpan={6}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div></td></tr>
                                : error ? <tr><td colSpan={6}><div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{error}</div></td></tr>
                                : pageRows.length === 0 ? <tr><td colSpan={6}><div className="table-empty"><i className="fa-solid fa-inbox" />No adjustments yet</div></td></tr>
                                : pageRows.map(r => (
                                    <tr key={r.id}>
                                        <td>{r.adjustmentNumber}</td>
                                        <td>{r.branchName}</td>
                                        <td><span className="chip">{r.reason}</span></td>
                                        <td className="num">{formatMoney(r.totalValue)}</td>
                                        <td>{formatDate(r.adjustedAt)}</td>
                                        <td style={{ textAlign: 'center' }}>
                                            <RowActions actions={[{ label: 'View details', icon: 'fa-eye', onClick: () => openAdjustment(r) }]} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <TablePagination page={page} pageSize={pageSize} total={visible.length} onPage={setPage} onPageSize={setPageSize} />
            </div>
        </>
    );
}
