import dayjs from 'dayjs';

export const DATE_FORMAT = 'YYYY-MM-DD';

// Quick date ranges shared by reports and lists. `range()` returns [from, to] as dayjs; custom has none.
export const PERIODS = [
    { id: 'today',      label: 'Today',      range: () => [dayjs(), dayjs()] },
    { id: 'yesterday',  label: 'Yesterday',  range: () => [dayjs().subtract(1, 'day'), dayjs().subtract(1, 'day')] },
    { id: 'week',       label: 'This week',  range: () => [dayjs().subtract((dayjs().day() + 6) % 7, 'day'), dayjs()] },
    { id: 'month',      label: 'This month', range: () => [dayjs().startOf('month'), dayjs()] },
    { id: 'last-month', label: 'Last month', range: () => [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
    { id: 'year',       label: 'This year',  range: () => [dayjs().startOf('year'), dayjs()] },
    { id: 'custom',     label: 'Custom' },
];

export function periodRange(id) {
    const p = PERIODS.find(x => x.id === id);
    if (!p?.range) return null;
    const [a, b] = p.range();
    return { dateFrom: a.format(DATE_FORMAT), dateTo: b.format(DATE_FORMAT) };
}

export function periodText(dateFrom, dateTo) {
    if (!dateFrom || !dateTo) return '';
    return dateFrom === dateTo ? dayjs(dateFrom).format('ddd, D MMM YYYY')
        : `${dayjs(dateFrom).format('D MMM YYYY')} – ${dayjs(dateTo).format('D MMM YYYY')}`;
}
