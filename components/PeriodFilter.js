"use client";
import React, { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import { PERIODS, DATE_FORMAT, periodRange } from '@/lib/periods';

// Today / Yesterday / This week / This month / Last month / This year / Custom.
// Calls onChange({ period, dateFrom, dateTo }) when a preset is picked or custom dates are applied.
export default function PeriodFilter({ value, onChange, disabled }) {
    const [from, setFrom] = useState(value.dateFrom);
    const [to, setTo] = useState(value.dateTo);
    useEffect(() => { setFrom(value.dateFrom); setTo(value.dateTo); }, [value.dateFrom, value.dateTo]);

    const pick = (id) => {
        const r = periodRange(id);
        onChange(r ? { period: id, ...r } : { ...value, period: 'custom' });
    };
    const error = !from || !to ? 'Choose both dates' : from > to ? '"From" is after "to"' : null;

    return (
        <div className="period-filter">
            <div className="pos-tabs report-periods" role="tablist" aria-label="Period">
                {PERIODS.map(p => (
                    <button key={p.id} type="button" role="tab" aria-selected={value.period === p.id} disabled={disabled}
                        className={`pos-tab${value.period === p.id ? ' active' : ''}`} onClick={() => pick(p.id)}>{p.label}</button>
                ))}
            </div>
            {value.period === 'custom' && (
                <div className="period-custom">
                    <input type="date" className="form-input" value={from || ''} max={to || undefined} onChange={e => setFrom(e.target.value)} aria-label="From" />
                    <span className="muted">to</span>
                    <input type="date" className="form-input" value={to || ''} min={from || undefined} max={dayjs().format(DATE_FORMAT)}
                        onChange={e => setTo(e.target.value)} aria-label="To" />
                    <button type="button" className="btn-primary" disabled={disabled || !!error}
                        onClick={() => onChange({ period: 'custom', dateFrom: from, dateTo: to })}>
                        <i className="fa-solid fa-check" /> Apply
                    </button>
                    {error && <span className="form-error">{error}</span>}
                </div>
            )}
        </div>
    );
}
