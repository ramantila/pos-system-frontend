import api, { unwrap } from './interceptor';

const BASE = '/api/v1/stock';

export async function getStockLevels(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getVariantStockLevels(variantId) {
    const res = await api.get(`${BASE}/variants/${variantId}`);
    return unwrap(res) ?? [];
}

export async function getStockValuation(branchId) {
    const res = await api.get(`${BASE}/valuation`, { params: { branchId } });
    return unwrap(res);
}

export async function setReorderLevel(payload) {
    const res = await api.put(`${BASE}/reorder-level`, payload);
    return unwrap(res);
}

export async function getStockMovements(params = {}) {
    const res = await api.get(`${BASE}/movements`, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function createStockAdjustment(payload) {
    const res = await api.post(`${BASE}/adjustments`, payload);
    return unwrap(res);
}

export async function getStockAdjustments(params = {}) {
    const res = await api.get(`${BASE}/adjustments`, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getStockAdjustmentById(id) {
    const res = await api.get(`${BASE}/adjustments/${id}`);
    return unwrap(res);
}

// Per product (style): ordered, received, sold, returned, damaged, remaining… with a row per size/colour.
// params: search, branchId, productId, categoryId, lowStockOnly
export async function getStockControl(params = {}) {
    const res = await api.get(`${BASE}/control`, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}
