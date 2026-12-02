import api, { unwrap } from './interceptor';

// Stores are warehouses (godowns): they hold stock and receive purchases, but can't sell.
const BASE = '/api/v1/stores';

export async function getStores() {
    const res = await api.get(BASE, { params: { page: 0, size: 100 } });
    return unwrap(res)?.content ?? [];
}

export async function getStoreById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createStore(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateStore(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteStore(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
