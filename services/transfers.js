import api, { unwrap } from './interceptor';

const BASE = '/api/v1/stock-transfers';

// params: search, branchId, direction ('incoming' | 'outgoing'), status
export async function getTransfers(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}

export async function getTransferById(id) {
    return unwrap(await api.get(`${BASE}/${id}`));
}

// Transfers waiting for the logged-in user's branch to accept.
export async function getIncomingTransferCount() {
    return Number(unwrap(await api.get(`${BASE}/incoming/count`))) || 0;
}

export async function sendTransfer(payload) {
    return unwrap(await api.post(BASE, payload));
}

export async function receiveTransfer(id, note) {
    return unwrap(await api.post(`${BASE}/${id}/receive`, { note: note || null }));
}

export async function rejectTransfer(id, note) {
    return unwrap(await api.post(`${BASE}/${id}/reject`, { note }));
}

export async function cancelTransfer(id, note) {
    return unwrap(await api.post(`${BASE}/${id}/cancel`, { note: note || null }));
}

// Lets the sidebar badge refresh straight after a transfer is accepted or rejected.
export const TRANSFERS_CHANGED = 'pos:transfers-changed';
export const notifyTransfersChanged = () => window.dispatchEvent(new Event(TRANSFERS_CHANGED));
