import api, { unwrap } from './interceptor';

const BASE = '/api/v1/shipments';

export async function getShipments(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}
export async function getShipmentById(id) { return unwrap(await api.get(`${BASE}/${id}`)); }
export async function createShipment(payload) { return unwrap(await api.post(BASE, payload)); }
export async function updateShipment(id, payload) { return unwrap(await api.put(`${BASE}/${id}`, payload)); }
export async function deleteShipment(id) { return (await api.delete(`${BASE}/${id}`)).data; }
