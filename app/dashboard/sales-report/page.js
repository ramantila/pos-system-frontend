"use client";
import React, { useState, useEffect, useMemo } from 'react';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import PageHeader from '@/components/PageHeader';
import SelectField from '@/components/SelectField';
import TablePagination from '@/components/TablePagination';
import SaleDetailModal from '@/components/SaleDetailModal';
import useLookups from '@/lib/useLookups';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatNumber, newestFirst } from '@/lib/format';
import { exportReportToExcel, exportReportToPdf } from '@/lib/reportExport';
import { getSales, getSaleById, getProfitReport } from '@/services/sales';

const F = 'YYYY-MM-DD';
const PERIODS = [
    { id: 'today',      label: 'Today',      range: () => [dayjs(), dayjs()] },
    { id: 'yesterday',  label: 'Yesterday',  range: () => [dayjs().subtract(1, 'day'), dayjs().subtract(1, 'day')] },
    { id: 'week',       label: 'This week',  range: () => [dayjs().subtract((dayjs().day() + 6) % 7, 'day'), dayjs()] },
    { id: 'month',      label: 'This month', range: () => [dayjs().startOf('month'), dayjs()] },
    { id: 'last-month', label: 'Last month', range: () => [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
    { id: 'custom',     label: 'Custom' },
];

// Every completed sale in the period (the list endpoint pages at 100).
async function loadAllSales(params) {
    const all = [];
    for (let page = 0; page < 50; page++) {
        const rows = await getSales({ ...params, status: 'COMPLETED', page, size: 100 });
        all.push(...rows);
        if (rows.length < 100) break;
    }
    return all;
}

const when = (v) => (v ? dayjs(v).format('D MMM YYYY, HH:mm') : '—');

export default function SalesReportPage() {
    const [can, setCan] = useState(null);
    const [view, setView] = useState('sales');            // sales | items
    const [branchId, setBranchId] = useState('');
    const [period, setPeriod] = useState('today');
    const [dateFrom, setDateFrom] = useState(dayjs().format(F));
    const [dateTo, setDateTo] = useState(dayjs().format(F));
    const [sales, setSales] = useState(null);
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [viewSale, setViewSale] = useState(null);
    const { lookups } = useLookups(['branches']);

    useEffect(() => {
        const u = getCurrentUser();
        if (u.branchId) setBranchId(String(u.branchId));
        setCan({ sales: hasPermission('SALE_VIEW'), items: hasPermission('SALE_REPORT'), all: hasPermission('SALE_VIEW_ALL_BRANCHES') || !u.branchId });
    }, []);
    useEffect(() => { if (can && !can.sales && can.items) setView('items'); }, [can]);

    const pickPeriod = (id) => {
        setPeriod(id);
        const p = PERIODS.find(x => x.id === id);
        if (p.range) { const [a, b] = p.range(); setDateFrom(a.format(F)); setDateTo(b.format(F)); }
    };
    const rangeError = !dateFrom || !dateTo ? 'Choose both dates' : dateFrom > dateTo ? '"From" is after "to"' : null;

    const run = () => {
        if (rangeError || !can) return;
        setLoading(true); setError(null);
        const params = { ...(branchId ? { branchId } : {}), dateFrom, dateTo };
        Promise.all([
            can.sales ? loadAllSales(params) : Promise.resolve(null),
            can.items ? getProfitReport(params) : Promise.resolve(null),
        ])
            .then(([s, p]) => { setSales(s ? newestFirst(s, 'soldAt') : null); setItems(p?.lines || null); setPage(1); })
            .catch(err => setError(apiErrorMessage(err, 'Failed to load the sales report')))
            .finally(() => setLoading(false));
    };
    useEffect(() => { if (can && (can.sales || can.items) && period !== 'custom') run(); }, [can, period, branchId]);
    useEffect(() => { setPage(1); }, [search, pageSize, view]);

    const q = search.trim().toLowerCase();
    const saleRows = useMemo(() => (sales || []).filter(s => !q ||
        [s.saleNumber, s.customerName, s.soldByName, s.branchName].some(v => String(v || '').toLowerCase().includes(q))), [sales, q]);
    const itemRows = useMemo(() => (items || []).filter(l => !q ||
        [l.productName, l.size, l.color, l.sku].some(v => String(v || '').toLowerCase().includes(q))), [items, q]);

    const rows = view === 'sales' ? saleRows : itemRows;
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

    // Footer totals cover every row that matches the search, not just this page.
    const totalItems = view === 'sales'
        ? saleRows.reduce((t, s) => t + (Number(s.itemCount) || 0), 0)
        : itemRows.reduce((t, l) => t + (Number(l.quantitySold) || 0), 0);
    const totalRevenue = view === 'sales'
        ? saleRows.reduce((t, s) => t + (Number(s.total) || 0), 0)
        : itemRows.reduce((t, l) => t + (Number(l.totalSales) || 0), 0);

    const branchName = branchId ? lookups?.branches?.map.get(branchId) : 'All branches';
    const periodText = dateFrom === dateTo ? dayjs(dateFrom).format('ddd, D MMM YYYY')
        : `${dayjs(dateFrom).format('D MMM YYYY')} – ${dayjs(dateTo).format('D MMM YYYY')}`;

    const openSale = async (row) => {
        try { setViewSale(await getSaleById(row.id)); }
        catch (err) { toast.error(apiErrorMessage(err, 'Failed to load the sale')); }
    };

    const doExport = (kind) => {
        const isSales = view === 'sales';
        const args = {
            title: `Sales report — ${branchName || ''}`,
            subtitle: `${periodText} · total items ${formatNumber(totalItems)} · total revenue ${formatMoney(totalRevenue)}`,
            filename: `sales-report-${isSales ? 'sales' : 'items'}-${dateFrom}-${dateTo}`,
            columns: isSales
                ? [{ key: 'saleNumber', header: 'Sale no.' }, { key: 'soldAt', header: 'Date' }, { key: 'branchName', header: 'Branch' },
                   { key: 'customerName', header: 'Customer' }, { key: 'soldByName', header: 'Sold by' }, { key: 'itemCount', header: 'Items' }, { key: 'total', header: 'Revenue' }]
                : [{ key: 'productName', header: 'Product' }, { key: 'size', header: 'Size' }, { key: 'color', header: 'Colour' }, { key: 'sku', header: 'SKU' },
                   { key: 'actualSellingPrice', header: 'Price' }, { key: 'quantitySold', header: 'Qty sold' }, { key: 'totalSales', header: 'Revenue' }],
            rows: [
                ...(isSales
                    ? saleRows.map(s => ({ ...s, soldAt: when(s.soldAt), customerName: s.customerName || 'Walk-in', total: Number(s.total) }))
                    : itemRows.map(l => ({ ...l, actualSellingPrice: Number(l.actualSellingPrice), quantitySold: Number(l.quantitySold), totalSales: Number(l.totalSales) }))),
                isSales
                    ? { saleNumber: 'TOTAL', itemCount: totalItems, total: totalRevenue }
                    : { productName: 'TOTAL', quantitySold: totalItems, totalSales: totalRevenue },
            ],
        };
        kind === 'excel' ? exportReportToExcel(args) : exportReportToPdf(args);
    };

    if (can && !can.sales && !can.items) return (
        <>
            <PageHeader title="Sales Report" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view sales.</div>
        </>
    );

    const cols = view === 'sales' ? 7 : 5;

    return (
        <>
            <PageHeader title="Sales Report" />

            <div className="card report-filters">
                <div className="pos-tabs report-periods" role="tablist" aria-label="Period">
                    {PERIODS.map(p => (
                        <button key={p.id} type="button" role="tab" aria-selected={period === p.id}
                            className={`pos-tab${period === p.id ? ' active' : ''}`} onClick={() => pickPeriod(p.id)}>{p.label}</button>
                    ))}
                </div>
                <div className="report-filter-row">
                    <div style={{ width: 210 }}>
                        <SelectField id="sr-branch" value={branchId} options={can?.all ? [{ value: '', label: 'All branches' }, ...(lookups?.branches?.options || [])]
                                : (lookups?.branches?.options || []).filter(o => String(o.value) === String(branchId))}
                            onChange={v => setBranchId(v || '')} placeholder="All branches"
                            clearable={false} />
                    </div>
                    {period === 'custom' && (
                        <>
                            <input type="date" className="form-input" style={{ height: 42, width: 160 }} value={dateFrom} max={dateTo || undefined}
                                onChange={e => setDateFrom(e.target.value)} aria-label="From" />
                            <span className="muted">to</span>
                            <input type="date" className="form-input" style={{ height: 42, width: 160 }} value={dateTo} min={dateFrom || undefined}
                                max={dayjs().format(F)} onChange={e => setDateTo(e.target.value)} aria-label="To" />
                            <button className="btn-primary" onClick={run} disabled={loading || !!rangeError}>
                                {loading ? <><i className="fa-solid fa-spinner fa-spin" /> Loading…</> : <><i className="fa-solid fa-magnifying-glass-chart" /> Run report</>}
                            </button>
                            {rangeError && <span className="form-error">{rangeError}</span>}
                        </>
                    )}
                    <div className="spacer" />
                    <div className="report-actions">
                        <button className="btn-outline" onClick={() => doExport('excel')} disabled={!rows.length}><i className="fa-solid fa-file-excel" /> Excel</button>
                        <button className="btn-outline" onClick={() => doExport('pdf')} disabled={!rows.length}><i className="fa-solid fa-file-pdf" /> PDF</button>
                        <button className="btn-outline" onClick={() => window.print()} disabled={!rows.length}><i className="fa-solid fa-print" /> Print</button>
                    </div>
                </div>
            </div>

            {error && <div className="alert tone-red" style={{ marginBottom: 18 }}><i className="fa-solid fa-circle-exclamation" style={{ marginTop: 2 }} /> {error}</div>}

            <p className="muted report-caption"><strong>{branchName}</strong> · {periodText}{loading && <> · <i className="fa-solid fa-spinner fa-spin" /> updating…</>}</p>

            <div className="card table-card">
                <div className="table-toolbar">
                    {can?.sales && can?.items && (
                        <div className="pos-tabs" role="tablist" aria-label="Report view" style={{ marginBottom: 0 }}>
                            <button type="button" role="tab" aria-selected={view === 'sales'} className={`pos-tab${view === 'sales' ? ' active' : ''}`} onClick={() => setView('sales')}>
                                <i className="fa-solid fa-receipt" /> Sales
                            </button>
                            <button type="button" role="tab" aria-selected={view === 'items'} className={`pos-tab${view === 'items' ? ' active' : ''}`} onClick={() => setView('items')}>
                                <i className="fa-solid fa-shirt" /> Items sold
                            </button>
                        </div>
                    )}
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder={view === 'sales' ? 'Search sale no., customer, cashier…' : 'Search items…'}
                            value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            {view === 'sales' ? (
                                <tr><th>Sale no.</th><th>Date</th><th>Branch</th><th>Customer</th><th>Sold by</th><th className="num">Items</th><th className="num">Revenue</th></tr>
                            ) : (
                                <tr><th>Item</th><th>SKU</th><th className="num">Price</th><th className="num">Qty sold</th><th className="num">Revenue</th></tr>
                            )}
                        </thead>
                        <tbody>
                            {loading && !(view === 'sales' ? sales : items)
                                ? <tr><td colSpan={cols}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div></td></tr>
                            : !pageRows.length
                                ? <tr><td colSpan={cols}><div className="table-empty"><i className="fa-solid fa-inbox" />No sales in this period</div></td></tr>
                            : view === 'sales' ? pageRows.map(s => (
                                <tr key={s.id} className="row-click" onClick={() => openSale(s)} title="View sale">
                                    <td><strong>{s.saleNumber}</strong></td>
                                    <td>{when(s.soldAt)}</td>
                                    <td>{s.branchName}</td>
                                    <td>{s.customerName || <span className="muted">Walk-in</span>}</td>
                                    <td>{s.soldByName || '—'}</td>
                                    <td className="num">{formatNumber(s.itemCount)}</td>
                                    <td className="num"><strong>{formatMoney(s.total)}</strong></td>
                                </tr>
                            )) : pageRows.map(l => (
                                <tr key={l.variantId}>
                                    <td><div className="name-title">{l.productName}</div><div className="name-sub">{[l.size, l.color].filter(Boolean).join(' / ') || '—'}</div></td>
                                    <td>{l.sku || '—'}</td>
                                    <td className="num">{formatMoney(l.actualSellingPrice)}</td>
                                    <td className="num">{formatNumber(l.quantitySold)}</td>
                                    <td className="num"><strong>{formatMoney(l.totalSales)}</strong></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="sales-report-foot">
                    <div className="sales-report-totals">
                        <div className="srt">
                            <span className="srt-label"><i className="fa-solid fa-boxes-stacked" /> Total items</span>
                            <span className="srt-value">{formatNumber(totalItems)}</span>
                        </div>
                        <div className="srt">
                            <span className="srt-label"><i className="fa-solid fa-coins" /> Total revenue</span>
                            <span className="srt-value">{formatMoney(totalRevenue)}</span>
                        </div>
                        {view === 'sales' && (
                            <div className="srt">
                                <span className="srt-label"><i className="fa-solid fa-receipt" /> Sales</span>
                                <span className="srt-value">{formatNumber(saleRows.length)}</span>
                            </div>
                        )}
                    </div>
                    <TablePagination page={page} pageSize={pageSize} total={rows.length} onPage={setPage} onPageSize={setPageSize} />
                </div>
            </div>

            <p className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>
                {view === 'sales'
                    ? 'Completed sales only (cancelled sales are left out). Items counts the item lines on each sale; revenue is the sale total after discounts.'
                    : 'Pieces sold per size/colour, after discounts and net of customer returns made in the period.'}
            </p>

            {viewSale && <SaleDetailModal sale={viewSale} onClose={() => setViewSale(null)} />}
        </>
    );
}
