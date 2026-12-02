import api, { unwrap } from './interceptor';

const BASE = '/api/v1/expense-categories';

export async function getExpenseCategories(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getExpenseCategoryById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createExpenseCategory(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateExpenseCategory(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteExpenseCategory(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
