"use client";
import React, { useState, useEffect, useMemo } from 'react';
import dayjs from 'dayjs';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import SelectField from '@/components/SelectField';
import TablePagination from '@/components/TablePagination';
import useLookups from '@/lib/useLookups';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatNumber, isBlank } from '@/lib/format';
import { exportReportToExcel } from '@/lib/reportExport';
import { getProfitReport, getSalesReport } from '@/services/sales';

const pct = (v) => (isBlank(v) ? '—' : `${Number(v).toFixed(1)}%`);

export default function ProfitReportPage() {
    const [can, setCan] = useState(null);
    const [branchId, setBranchId] = useState('');
    const [dateFrom, setDateFrom] = useState(dayjs().startOf('month').format('YYYY-MM-DD'));
    const [dateTo, setDateTo] = useState(dayjs().format('YYYY-MM-DD'));
    const [data, setData] = useState(null);
    const [takings, setTakings] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const { lookups } = useLookups(['branches']);

    useEffect(() => {
        const u = getCurrentUser();
        if (u.branchId) setBranchId(String(u.branchId));
        setCan({ view: hasPermission('SALE_REPORT'), all: hasPermission('SALE_VIEW_ALL_BRANCHES') || !u.branchId });
    }, []);

    const run = () => {
        setLoading(true); setError(null);
        const params = { ...(branchId ? { branchId } : {}), dateFrom, dateTo };
        Promise.all([getProfitReport(params), getSalesReport(params).catch(() => null)])
            .then(([p, s]) => { setData(p); setTakings(s); setPage(1); })
            .catch(err => setError(apiErrorMessage(err, 'Failed to load the profit report')))
            .finally(() => setLoading(false));
    };
    useEffect(() => { if (can?.view) run(); }, [can]);
    useEffect(() => { setPage(1); }, [search, pageSize]);

    const lines = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (data?.lines || []).filter(l => !q || [l.productName, l.size, l.color, l.sku].some(v => String(v || '').toLowerCase().includes(q)));
    }, [data, search]);
    const pageLines = lines.slice((page - 1) * pageSize, page * pageSize);

    const exportExcel = () => exportReportToExcel({
        title: 'Profit report', subtitle: `${dateFrom} to ${dateTo}`, filename: `profit-report-${dateFrom}-${dateTo}`,
        columns: [
            { key: 'productName', header: 'Product' }, { key: 'size', header: 'Size' }, { key: 'color', header: 'Colour' }, { key: 'sku', header: 'SKU' },
            { key: 'sellingPrice', header: 'Selling price' }, { key: 'discountPerPiece', header: 'Discount / pc' }, { key: 'actualSellingPrice', header: 'Actual price' },
            { key: 'landedCostPerPiece', header: 'Buying price / pc' }, { key: 'profitPerPiece', header: 'Profit / pc' }, { key: 'profitMargin', header: 'Margin %' },
            { key: 'quantitySold', header: 'Qty sold' }, { key: 'totalSales', header: 'Total sales' }, { key: 'totalCost', header: 'Total cost' }, { key: 'totalProfit', header: 'Total profit' },
        ],
        rows: lines,
    });

    if (can && !can.view) return (
        <>
            <PageHeader title="Profit Report" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view sales reports.</div>
        </>
    );

    const s = (k) => (loading && !data ? null : data ? data[k] : '—');

    return (
        <>
            <PageHeader title="Profit Report" />

            <div className="card table-card" style={{ marginBottom: 18 }}>
                <div className="table-toolbar">
                    <div style={{ width: 200 }}>
                        <SelectField id="pr-branch" value={branchId} options={can?.all ? [{ value: '', label: 'All branches' }, ...(lookups?.branches?.options || [])]
                                : (lookups?.branches?.options || []).filter(o => String(o.value) === String(branchId))} onChange={v => setBranchId(v || '')} placeholder="All branches"
                            clearable={false} />
                    </div>
                    <input type="date" className="form-input" style={{ height: 42, width: 160 }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} aria-label="From" />
                    <span className="muted">to</span>
                    <input type="date" className="form-input" style={{ height: 42, width: 160 }} value={dateTo} onChange={e => setDateTo(e.target.value)} aria-label="To" />
                    <button className="btn-primary" onClick={run} disabled={loading}>
                        {loading ? <><i className="fa-solid fa-spinner fa-spin" /> Loading…</> : <><i className="fa-solid fa-magnifying-glass-chart" /> Run report</>}
                    </button>
                </div>
            </div>

            {error && <div className="alert tone-red" style={{ marginBottom: 18 }}><i className="fa-solid fa-circle-exclamation" /> {error}</div>}

            <div className="stats-grid">
                <StatCard label="Sales (after discounts & returns)" value={s('totalSales')} icon="fa-cash-register" tone="green" format="money" loading={s('totalSales') === null} />
                <StatCard label="Cost of goods sold (buying price)" value={s('totalCost')} icon="fa-truck-ramp-box" tone="amber" format="money" loading={s('totalCost') === null} />
                <StatCard label="Real profit" value={s('totalProfit')} icon="fa-sack-dollar" tone="green" format="money" loading={s('totalProfit') === null} />
                <StatCard label="Margin" value={data ? pct(data.profitMargin) : s('profitMargin')} icon="fa-percent" tone="blue" loading={s('profitMargin') === null} />
                <StatCard label="Pieces sold" value={s('quantitySold')} icon="fa-shirt" tone="teal" loading={s('quantitySold') === null} />
                {takings && <StatCard label={`Refunds (${formatNumber(takings.returnsCount)} returns)`} value={takings.refundsTotal} icon="fa-rotate-left" tone="red" format="money" />}
            </div>

            {data && Number(data.uncostedSales) > 0 && (
                <div className="alert tone-amber" style={{ marginBottom: 18 }}>
                    <i className="fa-solid fa-circle-info" style={{ marginTop: 2 }} />
                    <div>{formatMoney(data.uncostedSales)} of sales were items with no buying price, so they have no known cost and are left out of the figures above. Set a buying price on those products.</div>
                </div>
            )}

            <div className="card table-card">
                <div className="table-toolbar">
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search items…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <div className="spacer" />
                    <button className="btn-outline" onClick={exportExcel} disabled={!lines.length}><i className="fa-solid fa-file-excel" /> Export</button>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Item</th><th className="num">Selling price</th><th className="num">Discount / pc</th><th className="num">Actual price</th>
                                <th className="num">Buying / pc</th><th className="num">Profit / pc</th><th className="num">Margin</th>
                                <th className="num">Qty sold</th><th className="num">Sales</th><th className="num">Profit</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan={10}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div></td></tr>
                            : !pageLines.length ? <tr><td colSpan={10}><div className="table-empty"><i className="fa-solid fa-inbox" />No sales in this period</div></td></tr>
                            : pageLines.map(l => (
                                <tr key={l.variantId}>
                                    <td><div className="name-title">{l.productName}</div><div className="name-sub">{[l.size, l.color, l.sku].filter(Boolean).join(' · ')}</div></td>
                                    <td className="num">{formatMoney(l.sellingPrice)}</td>
                                    <td className="num">{Number(l.discountPerPiece) ? formatMoney(l.discountPerPiece) : '—'}</td>
                                    <td className="num">{formatMoney(l.actualSellingPrice)}</td>
                                    <td className="num">{formatMoney(l.landedCostPerPiece)}</td>
                                    <td className={`num ${Number(l.profitPerPiece) < 0 ? 'text-danger' : ''}`}>{formatMoney(l.profitPerPiece)}</td>
                                    <td className={`num ${Number(l.profitMargin) < 0 ? 'text-danger' : ''}`}>{pct(l.profitMargin)}</td>
                                    <td className="num">{formatNumber(l.quantitySold)}</td>
                                    <td className="num">{formatMoney(l.totalSales)}</td>
                                    <td className={`num ${Number(l.totalProfit) < 0 ? 'text-danger' : ''}`}><strong>{formatMoney(l.totalProfit)}</strong></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <TablePagination page={page} pageSize={pageSize} total={lines.length} onPage={setPage} onPageSize={setPageSize} />
            </div>
        </>
    );
}
