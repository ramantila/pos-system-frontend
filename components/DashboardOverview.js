"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import StatCard from './StatCard';
import ProductThumb from './ProductThumb';
import { getDashboardOverview } from '@/services/dashboard';
import { formatMoney, formatNumber, isBlank } from '@/lib/format';

const RANGES = [
    { id: 'month', label: 'This month', from: () => dayjs().startOf('month') },
    { id: '30d', label: 'Last 30 days', from: () => dayjs().subtract(29, 'day') },
    { id: 'quarter', label: 'Last 3 months', from: () => dayjs().subtract(3, 'month').add(1, 'day') },
    { id: 'year', label: 'This year', from: () => dayjs().startOf('year') },
];
const pct = (v) => (isBlank(v) ? '—' : `${Number(v).toFixed(1)}%`);

function Designs({ items, empty, metric }) {
    if (!items?.length) return <div className="table-empty"><i className="fa-solid fa-inbox" />{empty}</div>;
    return (
        <ul className="design-list">
            {items.map((d, i) => (
                <li key={d.productId} className="design-row">
                    <div className="top-product-pic">
                        <ProductThumb src={d.imageUrl} />
                        <span className="top-product-rank">{i + 1}</span>
                    </div>
                    <div className="design-body">
                        <div className="design-head">
                            <span className="hbar-name" title={d.productName}>{d.productName}</span>
                            {metric === 'sales'
                                ? <span className="hbar-value">{formatNumber(d.piecesSold)} sold</span>
                                : <span className="hbar-value">{formatNumber(d.piecesInStock)} in stock</span>}
                        </div>
                        <div className="design-sub">
                            {d.styleCode && <span className="chip">{d.styleCode}</span>}
                            {metric === 'sales'
                                ? <span>{formatMoney(d.totalSales)} · profit {formatMoney(d.totalProfit)} ({pct(d.profitMargin)})</span>
                                : <span>{formatNumber(d.piecesSold)} sold in period</span>}
                        </div>
                    </div>
                </li>
            ))}
        </ul>
    );
}

function Ranked({ items, empty }) {
    if (!items?.length) return <div className="table-empty"><i className="fa-solid fa-inbox" />{empty}</div>;
    const max = Math.max(1, ...items.map(r => Number(r.piecesSold) || 0));
    return (
        <ul className="hbar-list">
            {items.map(r => (
                <li key={r.name} className="hbar-row">
                    <div className="hbar-head">
                        <span className="hbar-name">{r.name || '—'}</span>
                        <span className="hbar-value">{formatNumber(r.piecesSold)} pcs</span>
                    </div>
                    <div className="hbar-track" title={`${formatMoney(r.totalSales)} · profit ${formatMoney(r.totalProfit)}`}>
                        <div className="hbar-fill" style={{ width: `${Math.max(2, (Number(r.piecesSold) / max) * 100)}%` }} />
                    </div>
                    <div className="hbar-sub" style={{ paddingLeft: 0 }}>{formatMoney(r.totalSales)} · profit {formatMoney(r.totalProfit)}</div>
                </li>
            ))}
        </ul>
    );
}

export default function DashboardOverview({ branchId }) {
    const [range, setRange] = useState('month');
    const [data, setData] = useState(null);   // null loading, undefined failed

    useEffect(() => {
        setData(null);
        const r = RANGES.find(x => x.id === range);
        getDashboardOverview({ ...(branchId ? { branchId } : {}), dateFrom: r.from().format('YYYY-MM-DD'), dateTo: dayjs().format('YYYY-MM-DD') })
            .then(setData).catch(() => setData(undefined));
    }, [range, branchId]);

    const loading = data === null;
    const v = (k) => (loading ? null : data ? data[k] : '—');

    const costs = [
        { label: 'Purchases (buying cost)', value: v('totalPurchases'), icon: 'fa-truck-ramp-box', tone: 'teal', format: 'money' },
        { label: 'Shipping', value: v('totalShippingCost'), icon: 'fa-ship', tone: 'blue', format: 'money' },
        { label: 'Customs / tax', value: v('totalCustomsTax'), icon: 'fa-building-columns', tone: 'amber', format: 'money' },
        { label: 'Other costs', value: v('totalOtherCosts'), icon: 'fa-receipt', tone: 'purple', format: 'money' },
        { label: 'Total landed cost', value: v('totalLandedCost'), icon: 'fa-coins', tone: 'red', format: 'money' },
    ];
    const results = [
        { label: 'Sales (net of returns)', value: v('totalSales'), icon: 'fa-cash-register', tone: 'green', format: 'money' },
        { label: 'Real profit', value: v('totalProfit'), icon: 'fa-sack-dollar', tone: 'green', format: 'money' },
        { label: 'Profit margin', value: loading ? null : data ? pct(data.profitMargin) : '—', icon: 'fa-percent', tone: 'blue' },
        { label: 'Pieces sold', value: v('piecesSold'), icon: 'fa-shirt', tone: 'teal' },
        { label: 'Stock value (landed)', value: v('totalStockValue'), icon: 'fa-warehouse', tone: 'blue', format: 'money' },
        { label: 'Pieces in stock', value: v('piecesRemaining'), icon: 'fa-boxes-stacked', tone: 'amber' },
    ];

    return (
        <section className="overview">
            <div className="overview-head">
                <div>
                    <h2 className="overview-title">Imports &amp; real profit</h2>
                    <p className="muted" style={{ fontSize: 13 }}>Imports: buying price + shipping + tax + other = landed cost · Profit: selling price − product buying price</p>
                </div>
                <div className="pos-tabs" role="tablist" aria-label="Period" style={{ marginBottom: 0 }}>
                    {RANGES.map(r => (
                        <button key={r.id} type="button" role="tab" aria-selected={range === r.id}
                            className={`pos-tab${range === r.id ? ' active' : ''}`} onClick={() => setRange(r.id)}>{r.label}</button>
                    ))}
                </div>
            </div>

            {data === undefined && (
                <div className="alert tone-red" style={{ marginBottom: 16 }}>
                    <i className="fa-solid fa-circle-exclamation" style={{ marginTop: 2 }} /> Couldn&apos;t load the overview.
                </div>
            )}

            <div className="overview-label">Cost of goods received</div>
            <div className="stats-grid">{costs.map(s => <StatCard key={s.label} {...s} loading={s.value === null} />)}</div>
            <div className="overview-label">Sales &amp; stock</div>
            <div className="stats-grid">{results.map(s => <StatCard key={s.label} {...s} loading={s.value === null} />)}</div>

            <div className="dash-grid two">
                <div className="card">
                    <div className="panel-header"><span className="panel-title">Best-selling designs</span>
                        <Link href="/dashboard/profit-report" className="panel-link">Profit report <i className="fa-solid fa-arrow-right" style={{ fontSize: 11 }} /></Link></div>
                    <div className="panel-body">{loading ? <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>
                        : <Designs items={data?.bestSellingDesigns} metric="sales" empty="No sales in this period" />}</div>
                </div>
                <div className="card">
                    <div className="panel-header"><span className="panel-title">Slow-moving designs</span>
                        <Link href="/dashboard/stock" className="panel-link">Stock control <i className="fa-solid fa-arrow-right" style={{ fontSize: 11 }} /></Link></div>
                    <div className="panel-body">{loading ? <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>
                        : <Designs items={data?.slowMovingDesigns} metric="stock" empty="Nothing slow-moving in stock" />}</div>
                </div>
            </div>

            <div className="dash-grid">
                <div className="card">
                    <div className="panel-header"><span className="panel-title">Best-selling colours</span></div>
                    <div className="panel-body">{loading ? <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>
                        : <Ranked items={data?.bestSellingColors} empty="No sales in this period" />}</div>
                </div>
                <div className="card">
                    <div className="panel-header"><span className="panel-title">Best-selling sizes</span></div>
                    <div className="panel-body">{loading ? <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>
                        : <Ranked items={data?.bestSellingSizes} empty="No sales in this period" />}</div>
                </div>
            </div>
        </section>
    );
}
