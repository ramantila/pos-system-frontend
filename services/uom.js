import api, { unwrap } from './interceptor';

const BASE = '/api/v1/uom';

export async function getUoms() {
    const res = await api.get(BASE, { params: { page: 0, size: 100 } });
    return unwrap(res)?.content ?? [];
}

export async function getUomById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createUom(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateUom(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteUom(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
