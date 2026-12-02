import api, { unwrap } from './interceptor';

const BASE = '/api/v1/supplier-payments';

export async function getSupplierPayments(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getSupplierPaymentById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createSupplierPayment(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

// Supplier payments are financial records: they are voided, never edited or deleted in place.
export async function updateSupplierPayment() {
    throw new Error('Supplier payments cannot be edited — void it and record a new one instead.');
}

export async function deleteSupplierPayment() {
    throw new Error('Supplier payments cannot be deleted — void it instead.');
}

export async function voidSupplierPayment(id, reason) {
    const res = await api.post(`${BASE}/${id}/void`, { reason });
    return unwrap(res);
}

export async function getSupplierBalances() {
    const res = await api.get(`${BASE}/balances`);
    return unwrap(res) ?? [];
}
