"use client";
import React, { useState, useEffect, useMemo } from 'react';
import dayjs from 'dayjs';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import SelectField from '@/components/SelectField';
import { DailySalesChart } from '@/components/DashboardCharts';
import useLookups from '@/lib/useLookups';
import { hasPermission } from '@/lib/permissions';
import { getCurrentUser } from '@/lib/session';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, formatNumber, isBlank } from '@/lib/format';
import { exportReportToExcel, exportReportToPdf } from '@/lib/reportExport';
import { getSummaryReport } from '@/services/reports';

const F = 'YYYY-MM-DD';
const PERIODS = [
    { id: 'today',      label: 'Today',      range: () => [dayjs(), dayjs()] },
    { id: 'yesterday',  label: 'Yesterday',  range: () => [dayjs().subtract(1, 'day'), dayjs().subtract(1, 'day')] },
    { id: 'week',       label: 'This week',  range: () => [dayjs().subtract((dayjs().day() + 6) % 7, 'day'), dayjs()] },
    { id: 'month',      label: 'This month', range: () => [dayjs().startOf('month'), dayjs()] },
    { id: 'last-month', label: 'Last month', range: () => [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
    { id: 'year',       label: 'This year',  range: () => [dayjs().startOf('year'), dayjs()] },
    { id: 'custom',     label: 'Custom' },
];
const pct = (v) => (isBlank(v) ? '—' : `${Number(v).toFixed(1)}%`);
const neg = (v) => (Number(v) ? `− ${formatMoney(v)}` : formatMoney(0));

// One line of the profit statement. kind: plain | minus | total | grand
// outcome: colour the line green when the amount is a gain, red when it is a loss.
function Line({ label, value, kind = 'plain', hint, negative, outcome }) {
    if (outcome) {
        const loss = Number(value) < 0;
        return (
            <div className={`stmt-line ${kind} outcome ${loss ? 'is-loss' : 'is-gain'}`}>
                <span className="stmt-label">
                    <span><i className={`fa-solid ${loss ? 'fa-arrow-trend-down' : 'fa-arrow-trend-up'}`} /> {loss ? outcome.loss : outcome.gain}</span>
                    {hint && <span className="stmt-hint">{hint}</span>}
                </span>
                <span className="stmt-value">{formatMoney(Math.abs(Number(value) || 0))}</span>
            </div>
        );
    }
    return (
        <div className={`stmt-line ${kind}`}>
            <span className="stmt-label">{label}{hint && <span className="stmt-hint">{hint}</span>}</span>
            <span className={`stmt-value${negative || Number(value) < 0 && kind !== 'minus' ? ' text-danger' : ''}`}>
                {kind === 'minus' ? neg(value) : formatMoney(value)}
            </span>
        </div>
    );
}

export default function ReportsPage() {
    const [can, setCan] = useState(null);
    const [branchId, setBranchId] = useState('');
    const [period, setPeriod] = useState('today');
    const [dateFrom, setDateFrom] = useState(dayjs().format(F));
    const [dateTo, setDateTo] = useState(dayjs().format(F));
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const { lookups } = useLookups(['branches']);

    useEffect(() => {
        const u = getCurrentUser();
        if (u.branchId) setBranchId(String(u.branchId));
        setCan({ view: hasPermission('SUMMARY_REPORT_VIEW'), all: hasPermission('SALE_VIEW_ALL_BRANCHES') || !u.branchId });
    }, []);

    const pickPeriod = (id) => {
        setPeriod(id);
        const p = PERIODS.find(x => x.id === id);
        if (p.range) { const [a, b] = p.range(); setDateFrom(a.format(F)); setDateTo(b.format(F)); }
    };

    const rangeError = !dateFrom || !dateTo ? 'Choose both dates'
        : dateFrom > dateTo ? '"From" is after "to"'
        : dayjs(dateTo).diff(dayjs(dateFrom), 'day') > 365 ? 'At most 366 days' : null;

    const run = () => {
        if (rangeError) return;
        setLoading(true); setError(null);
        const params = { ...(branchId ? { branchId } : {}), ...(dateFrom === dateTo ? { date: dateFrom } : { dateFrom, dateTo }) };
        getSummaryReport(params)
            .then(setData)
            .catch(err => setError(apiErrorMessage(err, 'Failed to load the report')))
            .finally(() => setLoading(false));
    };
    // Presets run straight away; custom dates wait for "Run report".
    useEffect(() => { if (can?.view && period !== 'custom') run(); }, [can, period, branchId]);

    const branchName = branchId ? lookups?.branches?.map.get(branchId) : 'All branches';
    const periodText = data ? (data.dateFrom === data.dateTo ? dayjs(data.dateFrom).format('ddd, D MMM YYYY')
        : `${dayjs(data.dateFrom).format('D MMM YYYY')} – ${dayjs(data.dateTo).format('D MMM YYYY')}`) : '';
    const multiDay = data && data.days?.length > 1;
    const chartDays = useMemo(() => (data?.days || []).map(d => ({ date: d.date, total: d.netSales, salesCount: d.salesCount })), [data]);
    const maxCategory = Math.max(1, ...((data?.expensesByCategory || []).map(c => Number(c.amount) || 0)));

    const exportRows = () => (data?.days || []).map(d => ({
        date: d.date, salesCount: d.salesCount, netSales: Number(d.netSales), costOfSales: Number(d.costOfSales),
        expenses: Number(d.expenses), purchases: Number(d.purchases), profit: Number(d.profit),
    }));
    const exportCols = [
        { key: 'date', header: 'Date' }, { key: 'salesCount', header: 'Sales' }, { key: 'netSales', header: 'Net sales' },
        { key: 'costOfSales', header: 'Cost of sales' }, { key: 'expenses', header: 'Expenses' },
        { key: 'purchases', header: 'Purchases' }, { key: 'profit', header: 'Profit' },
    ];
    const doExport = (kind) => {
        const args = {
            title: `Summary report — ${branchName || ''}`, subtitle: `${periodText} · net sales ${formatMoney(data.netSales)} · profit ${formatMoney(data.totalProfit)}`,
            rows: exportRows(), columns: exportCols, filename: `summary-report-${data.dateFrom}-${data.dateTo}`,
        };
        kind === 'excel' ? exportReportToExcel(args) : exportReportToPdf(args);
    };

    if (can && !can.view) return (
        <>
            <PageHeader title="Today's Report" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view reports.</div>
        </>
    );

    const k = (key) => (loading && !data ? null : data ? data[key] : '—');
    const title = period === 'today' ? "Today's Report" : `${PERIODS.find(p => p.id === period)?.label || 'Summary'} Report`;

    return (
        <>
            <PageHeader title={title} />

            <div className="card report-filters">
                <div className="pos-tabs report-periods" role="tablist" aria-label="Period">
                    {PERIODS.map(p => (
                        <button key={p.id} type="button" role="tab" aria-selected={period === p.id}
                            className={`pos-tab${period === p.id ? ' active' : ''}`} onClick={() => pickPeriod(p.id)}>{p.label}</button>
                    ))}
                </div>
                <div className="report-filter-row">
                    <div style={{ width: 210 }}>
                        <SelectField id="rep-branch" value={branchId} options={can?.all ? [{ value: '', label: 'All branches' }, ...(lookups?.branches?.options || [])]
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
                    {data && (
                        <div className="report-actions">
                            <button className="btn-outline" onClick={() => doExport('excel')}><i className="fa-solid fa-file-excel" /> Excel</button>
                            <button className="btn-outline" onClick={() => doExport('pdf')}><i className="fa-solid fa-file-pdf" /> PDF</button>
                            <button className="btn-outline" onClick={() => window.print()}><i className="fa-solid fa-print" /> Print</button>
                        </div>
                    )}
                </div>
            </div>

            {error && <div className="alert tone-red" style={{ marginBottom: 18 }}><i className="fa-solid fa-circle-exclamation" style={{ marginTop: 2 }} /> {error}</div>}

            {data && <p className="muted report-caption"><strong>{branchName}</strong> · {periodText}{loading && <> · <i className="fa-solid fa-spinner fa-spin" /> updating…</>}</p>}

            <div className="stats-grid">
                <StatCard label="Net sales" value={k('netSales')} icon="fa-cash-register" tone="green" format="money" loading={k('netSales') === null} />
                <StatCard label="Expenses" value={k('totalExpenses')} icon="fa-money-bill-wave" tone="red" format="money" loading={k('totalExpenses') === null} />
                <StatCard label="Purchases" value={k('totalPurchases')} icon="fa-truck-ramp-box" tone="amber" format="money" loading={k('totalPurchases') === null} />
                <StatCard label="Total profit" value={k('totalProfit')} icon="fa-sack-dollar" tone={Number(data?.totalProfit) < 0 ? 'red' : 'green'} format="money" loading={k('totalProfit') === null} />
                <StatCard label="Profit margin" value={data ? pct(data.profitMargin) : k('profitMargin')} icon="fa-percent" tone="blue" loading={k('profitMargin') === null} />
                <StatCard label="Cash balance" value={k('cashBalance')} icon="fa-wallet" tone={Number(data?.cashBalance) < 0 ? 'red' : 'teal'} format="money" loading={k('cashBalance') === null} />
            </div>

            {data && Number(data.uncostedSales) > 0 && (
                <div className="alert tone-amber" style={{ marginBottom: 18 }}>
                    <i className="fa-solid fa-circle-info" style={{ marginTop: 2 }} />
                    <div>{formatMoney(data.uncostedSales)} of sales were items with no buying price set, so they have no known cost and their profit may be overstated. Set a buying price on those products.</div>
                </div>
            )}

            {data && (
                <>
                    {multiDay && (
                        <div className="card chart-card">
                            <div className="panel-header"><span className="panel-title">Net sales per day</span></div>
                            <div className="panel-body"><DailySalesChart days={chartDays} periodLabel={`${data.days.length} days`} /></div>
                        </div>
                    )}

                    <div className="dash-grid report-grid">
                        <div className="card">
                            <div className="panel-header"><span className="panel-title">Profit</span><span className="muted" style={{ fontSize: 13 }}>{formatNumber(data.salesCount)} sales · {formatNumber(data.piecesSold)} pcs</span></div>
                            <div className="panel-body stmt">
                                <Line label="Gross sales" value={data.grossSales} />
                                <Line label="Discounts" value={data.discounts} kind="minus" />
                                <Line label="Customer refunds" value={data.refunds} kind="minus" hint={`${formatNumber(data.returnsCount)} return${data.returnsCount === 1 ? '' : 's'}`} />
                                <Line label="Net sales" value={data.netSales} kind="total" />
                                <Line label="Cost of goods sold" value={data.costOfSales ?? data.costOfGoodsSold} kind="minus" hint="product buying price × pieces sold" />
                                <Line label="Gross profit" value={data.grossProfit} kind="total" outcome={{ gain: 'Gross profit', loss: 'Gross loss' }} />
                                <Line label="Expenses" value={data.totalExpenses} kind="minus" />
                                <Line label="Total profit" value={data.totalProfit} kind="grand" outcome={{ gain: 'Total profit', loss: 'Total loss' }}
                                    hint={Number(data.totalProfit) < 0 ? 'The shop spent more than it earned' : 'The shop earned more than it spent'} />
                                <div className="stmt-foot">Margin {pct(data.profitMargin)} of net sales</div>
                                {Number(data.stockWrittenOff) > 0 && (
                                    <div className="stmt-note">
                                        <i className="fa-solid fa-circle-info" /> Stock written off (damaged, lost): <strong>{formatMoney(data.stockWrittenOff)}</strong> — shown for information, not taken off the profit above.
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="card">
                            <div className="panel-header"><span className="panel-title">Expenses by category</span><span className="muted" style={{ fontSize: 13 }}>{formatNumber(data.expensesCount)} recorded</span></div>
                            <div className="panel-body">
                                {(data.expensesByCategory || []).length ? (
                                    <ul className="hbar-list">
                                        {data.expensesByCategory.map(c => (
                                            <li key={c.categoryId || c.categoryName} className="hbar-row">
                                                <div className="hbar-head">
                                                    <span className="hbar-name">{c.categoryName}</span>
                                                    <span className="hbar-value">{formatMoney(c.amount)}</span>
                                                </div>
                                                <div className="hbar-track"><div className="hbar-fill cost" style={{ width: `${Math.max(2, (Number(c.amount) / maxCategory) * 100)}%` }} /></div>
                                                <div className="hbar-sub" style={{ paddingLeft: 0 }}>{formatNumber(c.count)} expense{c.count === 1 ? '' : 's'} · {pct((Number(c.amount) / (Number(data.totalExpenses) || 1)) * 100)}</div>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <div className="table-empty"><i className="fa-solid fa-inbox" />No expenses in this period</div>}
                            </div>
                        </div>
                    </div>

                    {multiDay && (
                        <div className="card table-card">
                            <div className="panel-header" style={{ padding: '16px 20px 0' }}><span className="panel-title">Day by day</span></div>
                            <div style={{ overflowX: 'auto' }}>
                                <table className="data-table">
                                    <thead><tr>
                                        <th>Date</th><th className="num">Sales</th><th className="num">Net sales</th><th className="num">Cost of sales</th>
                                        <th className="num">Expenses</th><th className="num">Purchases</th><th className="num">Profit</th>
                                    </tr></thead>
                                    <tbody>
                                        {[...data.days].reverse().map(d => (
                                            <tr key={d.date} className={!d.salesCount && !Number(d.expenses) && !Number(d.purchases) ? 'row-quiet' : ''}>
                                                <td>{dayjs(d.date).format('ddd, D MMM YYYY')}</td>
                                                <td className="num">{formatNumber(d.salesCount)}</td>
                                                <td className="num">{formatMoney(d.netSales)}</td>
                                                <td className="num">{formatMoney(d.costOfSales)}</td>
                                                <td className="num">{formatMoney(d.expenses)}</td>
                                                <td className="num">{formatMoney(d.purchases)}</td>
                                                <td className={`num ${Number(d.profit) < 0 ? 'text-danger' : ''}`}><strong>{formatMoney(d.profit)}</strong></td>
                                            </tr>
                                        ))}
                                        <tr className="row-total">
                                            <td><strong>Total</strong></td>
                                            <td className="num"><strong>{formatNumber(data.salesCount)}</strong></td>
                                            <td className="num"><strong>{formatMoney(data.netSales)}</strong></td>
                                            <td className="num"><strong>{formatMoney(data.costOfSales)}</strong></td>
                                            <td className="num"><strong>{formatMoney(data.totalExpenses)}</strong></td>
                                            <td className="num"><strong>{formatMoney(data.totalPurchases)}</strong></td>
                                            <td className={`num ${Number(data.totalProfit) < 0 ? 'text-danger' : ''}`}><strong>{formatMoney(data.totalProfit)}</strong></td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}
        </>
    );
}
