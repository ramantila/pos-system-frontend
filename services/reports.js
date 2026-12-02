import api, { unwrap } from './interceptor';

// Sales, expenses, purchases and profit. params: branchId?, and either date or dateFrom + dateTo (≤ 366 days).
export async function getSummaryReport(params) {
    const res = await api.get('/api/v1/reports/summary', { params });
    return unwrap(res);
}
