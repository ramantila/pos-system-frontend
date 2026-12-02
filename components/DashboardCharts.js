"use client";
import React, { useState, useRef, useEffect, useMemo } from 'react';
import dayjs from 'dayjs';
import { formatMoney, formatCompact, formatNumber, CURRENCY } from '@/lib/format';
import ProductThumb from './ProductThumb';

// Tracks an element's width so the SVG can draw at real pixels (crisp 2px gaps and 4px corners).
function useWidth() {
    const ref = useRef(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        if (!ref.current) return;
        const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
        ro.observe(ref.current);
        return () => ro.disconnect();
    }, []);
    return [ref, width];
}

// 0, 1, 2, 2.5, 5 × 10^n steps so the axis reads in round numbers.
function niceTicks(max, count = 4) {
    if (!(max > 0)) return [0, 1];
    const raw = max / count;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= raw);
    const ticks = [];
    for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v);
    if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
    return ticks;
}

// Bar with only the top corners rounded, anchored flat on the baseline.
function barPath(x, y, w, h, r = 4) {
    if (h <= 0) return '';
    const rr = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

// ── Revenue per day, last 30 days ─────────────────────────────
export function DailySalesChart({ days, periodLabel = '30 days' }) {
    const [wrapRef, width] = useWidth();
    const [hover, setHover] = useState(null);
    const height = 240;
    const pad = { top: 12, right: 8, bottom: 28, left: 64 };

    const ticks = useMemo(() => niceTicks(Math.max(0, ...days.map(d => Number(d.total) || 0))), [days]);
    const yMax = ticks[ticks.length - 1] || 1;
    const plotW = Math.max(0, width - pad.left - pad.right);
    const plotH = height - pad.top - pad.bottom;
    const slot = days.length ? plotW / days.length : 0;
    const barW = Math.max(2, slot - 2);          // 2px surface gap between bars
    const y = (v) => pad.top + plotH - (v / yMax) * plotH;
    const labelEvery = slot < 18 ? 7 : slot < 30 ? 3 : 1;

    const total = days.reduce((t, d) => t + (Number(d.total) || 0), 0);
    const count = days.reduce((t, d) => t + (Number(d.salesCount) || 0), 0);
    const h = hover != null ? days[hover] : null;

    return (
        <div className="chart">
            <div className="chart-kpis">
                <div><span className="chart-kpi-label">Revenue, {periodLabel}</span><span className="chart-kpi-value">{formatMoney(total)}</span></div>
                <div><span className="chart-kpi-label">Sales</span><span className="chart-kpi-value">{formatNumber(count)}</span></div>
                <div><span className="chart-kpi-label">Daily average</span><span className="chart-kpi-value">{formatMoney(days.length ? total / days.length : 0)}</span></div>
            </div>
            <div className="chart-plot" ref={wrapRef} onMouseLeave={() => setHover(null)}>
                {width > 0 && (
                    <svg width={width} height={height} role="img" aria-label={`Revenue per day, ${periodLabel}`}>
                        {ticks.map(t => (
                            <g key={t}>
                                <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'chart-baseline' : 'chart-grid'} />
                                <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="chart-axis">{formatCompact(t)}</text>
                            </g>
                        ))}
                        {days.map((d, i) => {
                            const v = Number(d.total) || 0;
                            const x = pad.left + i * slot + (slot - barW) / 2;
                            const top = y(v);
                            return (
                                <g key={d.date}>
                                    <path d={barPath(x, top, barW, pad.top + plotH - top)}
                                        className={`chart-bar${hover === i ? ' active' : ''}${hover != null && hover !== i ? ' dim' : ''}`} />
                                    {(i % labelEvery === (days.length - 1) % labelEvery) && (
                                        <text x={x + barW / 2} y={height - 8} textAnchor="middle" className="chart-axis">{dayjs(d.date).format('D MMM')}</text>
                                    )}
                                    {/* Full-height hit target, wider than the bar */}
                                    <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent"
                                        onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
                                </g>
                            );
                        })}
                    </svg>
                )}
                {h && (
                    <div className="chart-tip" style={{
                        left: Math.min(Math.max(pad.left + hover * slot + slot / 2, 90), width - 90),
                        top: Math.max(0, y(Number(h.total) || 0) - 8),
                    }}>
                        <div className="chart-tip-title">{dayjs(h.date).format('ddd, D MMM YYYY')}</div>
                        <div className="chart-tip-row"><span>Revenue</span><strong>{formatMoney(h.total)}</strong></div>
                        <div className="chart-tip-row"><span>Sales</span><strong>{formatNumber(h.salesCount)}</strong></div>
                    </div>
                )}
            </div>
            <table className="sr-only">
                <caption>Revenue per day ({CURRENCY})</caption>
                <thead><tr><th>Date</th><th>Sales</th><th>Revenue</th></tr></thead>
                <tbody>{days.map(d => <tr key={d.date}><td>{d.date}</td><td>{d.salesCount}</td><td>{d.total}</td></tr>)}</tbody>
            </table>
        </div>
    );
}

// ── Best sellers: horizontal bars, labelled ────────────────────
export function TopProductsChart({ products }) {
    const max = Math.max(1, ...products.map(p => Number(p.revenue) || 0));
    return (
        <ul className="hbar-list">
            {products.map((p, i) => (
                <li key={p.productId} className="hbar-row top-product">
                    <div className="top-product-pic">
                        <ProductThumb src={p.imageUrl} />
                        <span className="top-product-rank">{i + 1}</span>
                    </div>
                    <div className="top-product-body">
                        <div className="hbar-head">
                            <span className="hbar-name" title={p.productName}>{p.productName}</span>
                            <span className="hbar-value">{formatMoney(p.revenue)}</span>
                        </div>
                        <div className="hbar-track" title={`${formatNumber(p.quantity)} sold · ${formatMoney(p.revenue)}`}>
                            <div className="hbar-fill" style={{ width: `${Math.max(1, (Number(p.revenue) / max) * 100)}%` }} />
                        </div>
                        <div className="hbar-sub" style={{ paddingLeft: 0 }}>{formatNumber(p.quantity)} sold</div>
                    </div>
                </li>
            ))}
        </ul>
    );
}

// ── How customers paid: one segmented bar + legend with values ─
const METHOD_META = [
    { key: 'CASH',          label: 'Cash',          icon: 'fa-money-bill-wave' },
    { key: 'MOBILE_MONEY',  label: 'Mobile money',  icon: 'fa-mobile-screen' },
    { key: 'CARD',          label: 'Card',          icon: 'fa-credit-card' },
    { key: 'BANK_TRANSFER', label: 'Bank transfer', icon: 'fa-building-columns' },
];

export function PaymentSplit({ byMethod }) {
    const [hover, setHover] = useState(null);
    // Colour follows the method (fixed slot), never its rank, so filters don't repaint.
    const parts = METHOD_META.map((m, slot) => ({ ...m, slot: slot + 1, value: Number(byMethod?.[m.key]) || 0 }));
    const total = parts.reduce((t, p) => t + p.value, 0);
    if (!total) return <div className="table-empty"><i className="fa-solid fa-inbox" />No payments this month</div>;
    const shown = parts.filter(p => p.value > 0);
    const pct = (v) => (v / total) * 100;

    return (
        <div className="split">
            <div className="split-bar" role="img" aria-label={shown.map(p => `${p.label} ${pct(p.value).toFixed(0)}%`).join(', ')}>
                {shown.map(p => (
                    <div key={p.key} className={`split-seg series-${p.slot}${hover && hover !== p.key ? ' dim' : ''}`}
                        style={{ flexGrow: p.value }} onMouseEnter={() => setHover(p.key)} onMouseLeave={() => setHover(null)}
                        title={`${p.label}: ${formatMoney(p.value)} (${pct(p.value).toFixed(1)}%)`} />
                ))}
            </div>
            <ul className="split-legend">
                {parts.map(p => (
                    <li key={p.key} className={hover && hover !== p.key ? 'dim' : ''}
                        onMouseEnter={() => p.value && setHover(p.key)} onMouseLeave={() => setHover(null)}>
                        <span className={`split-swatch series-${p.slot}`} />
                        <i className={`fa-solid ${p.icon}`} />
                        <span className="split-label">{p.label}</span>
                        <span className="split-pct">{pct(p.value).toFixed(0)}%</span>
                        <span className="split-value">{formatMoney(p.value)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

// ── Where the month's revenue went ─────────────────────────────
export function ProfitBreakdown({ revenue, cost, expenses, net }) {
    const rows = [
        { label: 'Revenue', value: revenue, tone: 'rev' },
        { label: 'Cost of goods sold', value: cost, tone: 'cost' },
        { label: 'Expenses', value: expenses, tone: 'cost' },
        { label: 'Net profit', value: net, tone: Number(net) < 0 ? 'loss' : 'profit' },
    ];
    const max = Math.max(1, ...rows.map(r => Math.abs(Number(r.value) || 0)));
    return (
        <ul className="hbar-list">
            {rows.map(r => (
                <li key={r.label} className="hbar-row">
                    <div className="hbar-head">
                        <span className="hbar-name">
                            {r.tone === 'loss' && <i className="fa-solid fa-arrow-trend-down" style={{ color: 'var(--danger)', marginRight: 6 }} />}
                            {r.label}
                        </span>
                        <span className="hbar-value">{formatMoney(r.value)}</span>
                    </div>
                    <div className="hbar-track">
                        <div className={`hbar-fill ${r.tone}`} style={{ width: `${Math.max(1, (Math.abs(Number(r.value) || 0) / max) * 100)}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}
