import dayjs from 'dayjs';

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const plain   = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

export function isBlank(v) {
    return v === null || v === undefined || v === '';
}

// Stat-tile values: 1,284 / 12.9K / 4.2M
export function formatCompact(v) {
    if (isBlank(v) || Number.isNaN(Number(v))) return '—';
    const n = Number(v);
    return Math.abs(n) < 10000 ? plain.format(Number(n.toFixed(2))) : compact.format(n);
}

export function formatNumber(v, maxFraction = 6) {
    if (isBlank(v)) return '—';
    const n = Number(v);
    if (Number.isNaN(n)) return String(v);
    return n.toLocaleString('en-US', { maximumFractionDigits: maxFraction });
}

export function formatDate(v) {
    if (isBlank(v)) return '—';
    const d = dayjs(v);
    return d.isValid() ? d.format('DD MMM YYYY') : String(v);
}

// Every amount in the system is in Tanzanian shillings.
export const CURRENCY = 'TZS';

// TZS 1,250,000 / TZS 1,250.50
export function formatMoney(v, currency = CURRENCY) {
    if (isBlank(v)) return '—';
    const n = Number(v);
    if (Number.isNaN(n)) return String(v);
    const amount = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return `${n < 0 ? '-' : ''}${currency} ${amount}`;
}

export const sum   = (rows, key) => rows.reduce((t, r) => t + (Number(r[key]) || 0), 0);
export const avg   = (rows, key) => {
    const vals = rows.map(r => r[key]).filter(v => !isBlank(v)).map(Number);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
};
export const max   = (rows, key) => {
    const vals = rows.map(r => r[key]).filter(v => !isBlank(v)).map(Number);
    return vals.length ? Math.max(...vals) : null;
};
export const countDistinct = (rows, key) => new Set(rows.map(r => r[key]).filter(v => !isBlank(v))).size;
export const countWhere    = (rows, fn) => rows.filter(fn).length;

// Newest record first: by createdAt (falls back to the given date fields, e.g. soldAt).
// Rows with no date keep their order at the end.
export function newestFirst(rows, ...fallbackKeys) {
    const keys = ['createdAt', ...fallbackKeys];
    const time = (r) => {
        for (const k of keys) { const t = r?.[k] ? Date.parse(r[k]) : NaN; if (!Number.isNaN(t)) return t; }
        return -Infinity;
    };
    return [...(rows || [])].map((r, i) => [r, i]).sort((a, b) => (time(b[0]) - time(a[0])) || (a[1] - b[1])).map(([r]) => r);
}
