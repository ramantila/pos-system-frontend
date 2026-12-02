import api, { unwrap } from './interceptor';

const BASE = '/api/v1/categories';

export async function getCategories() {
    const res = await api.get(BASE, { params: { page: 0, size: 100 } });
    return unwrap(res)?.content ?? [];
}

export async function getCategoryById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createCategory(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateCategory(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteCategory(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
