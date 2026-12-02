import api, { unwrap } from './interceptor';

const BASE = '/api/v1/customers';

export async function getCustomers() {
    const res = await api.get(BASE, { params: { page: 0, size: 100 } });
    return unwrap(res)?.content ?? [];
}

export async function getCustomerById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createCustomer(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateCustomer(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteCustomer(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
