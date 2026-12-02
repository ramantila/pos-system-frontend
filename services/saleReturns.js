import api, { unwrap } from './interceptor';

const BASE = '/api/v1/sale-returns';

// params: search, branchId, saleId, dateFrom, dateTo
export async function getSaleReturns(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}
export async function getSaleReturnById(id) { return unwrap(await api.get(`${BASE}/${id}`)); }
// { saleId, reason, refundMethod, items: [{ saleItemId, quantity }] }
export async function createSaleReturn(payload) { return unwrap(await api.post(BASE, payload)); }
