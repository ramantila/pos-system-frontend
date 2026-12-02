import api, { unwrap } from './interceptor';

const BASE = '/api/v1/purchases';

export async function getPurchases(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getPurchaseById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createPurchase(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updatePurchase(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

// items: [{ variantId, receivedQuantity }] — lines left out are received in full.
export async function receivePurchase(id, items) {
    const res = await api.post(`${BASE}/${id}/receive`, items ? { items } : undefined);
    return unwrap(res);
}

export async function cancelPurchase(id) {
    const res = await api.post(`${BASE}/${id}/cancel`);
    return unwrap(res);
}

export async function deletePurchase(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
