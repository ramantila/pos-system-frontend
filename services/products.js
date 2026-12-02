import api, { unwrap } from './interceptor';

const BASE = '/api/v1/products';

export async function getProducts(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getProductById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createProduct(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateProduct(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function updateProductStatus(id, status) {
    const res = await api.patch(`${BASE}/${id}/status`, null, { params: { status } });
    return unwrap(res);
}

export async function deleteProduct(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}

// For the till: matches a barcode first, then a SKU.
export async function lookupVariant(code) {
    const res = await api.get(`${BASE}/lookup`, { params: { code } });
    return unwrap(res);
}
