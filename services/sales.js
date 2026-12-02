import api, { unwrap } from './interceptor';

const BASE = '/api/v1/sales';

export async function getSales(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getSaleById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function getSaleByNumber(saleNumber) {
    const res = await api.get(`${BASE}/number`, { params: { saleNumber } });
    return unwrap(res);
}

export async function createSale(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function voidSale(id, reason) {
    const res = await api.post(`${BASE}/${id}/void`, { reason });
    return unwrap(res);
}

export async function getSalesReport(params) {
    const res = await api.get(`${BASE}/report`, { params });
    return unwrap(res);
}

// Profit per size/colour at landed cost. params: branchId, dateFrom, dateTo (required)
export async function getProfitReport(params) {
    const res = await api.get(`${BASE}/profit-report`, { params });
    return unwrap(res);
}
