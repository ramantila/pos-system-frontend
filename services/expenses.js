import api, { unwrap } from './interceptor';

const BASE = '/api/v1/expenses';

export async function getExpenses(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

// Every expense matching the filters (the API pages at 100). params: dateFrom, dateTo, branchId, categoryId…
export async function getAllExpenses(params = {}) {
    const all = [];
    for (let page = 0; page < 100; page++) {
        const rows = await getExpenses({ ...params, page, size: 100 });
        all.push(...rows);
        if (rows.length < 100) break;
    }
    return all;
}

export async function getExpenseById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createExpense(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

// Only a RECORDED expense can be changed; the branch and number stay the same.
export async function updateExpense(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

// Expenses are never deleted — void them instead.
export async function deleteExpense() {
    throw new Error('Expenses cannot be deleted — void it instead.');
}

export async function voidExpense(id, reason) {
    const res = await api.post(`${BASE}/${id}/void`, { reason });
    return unwrap(res);
}

export async function getExpenseSummary(params) {
    const res = await api.get(`${BASE}/summary`, { params });
    return unwrap(res);
}
