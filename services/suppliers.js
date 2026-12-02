import api, { unwrap } from './interceptor';

const BASE = '/api/v1/suppliers';

export async function getSuppliers() {
    const res = await api.get(BASE, { params: { page: 0, size: 100 } });
    return unwrap(res)?.content ?? [];
}

export async function getSupplierById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createSupplier(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateSupplier(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteSupplier(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
