import api, { unwrap } from './interceptor';

const BASE = '/api/v1/supplier-issues';

export async function getSupplierIssues(params = {}) {
    const res = await api.get(BASE, { params: { page: 0, size: 100, ...params } });
    return unwrap(res)?.content ?? [];
}
export async function getSupplierIssueById(id) { return unwrap(await api.get(`${BASE}/${id}`)); }
export async function createSupplierIssue(payload) { return unwrap(await api.post(BASE, payload)); }
export async function updateSupplierIssue(id, payload) { return unwrap(await api.put(`${BASE}/${id}`, payload)); }
export async function deleteSupplierIssue(id) { return (await api.delete(`${BASE}/${id}`)).data; }
