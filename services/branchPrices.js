import api, { unwrap } from './interceptor';

// Each branch's own selling (and planning buying) price per product. The till charges the
// branch's selling price; without one it charges the product's retail or wholesale price.
const BASE = '/api/v1/branch-prices';

export async function getBranchPrices(params = {}) {
    const all = [];
    for (let page = 0; page < 100; page++) {
        const res = await api.get(BASE, { params: { ...params, page, size: 100 } });
        const rows = unwrap(res)?.content ?? [];
        all.push(...rows);
        if (rows.length < 100) break;
    }
    return all;
}

export async function getBranchPriceById(id) {
    const res = await api.get(`${BASE}/${id}`);
    return unwrap(res);
}

export async function createBranchPrice(payload) {
    const res = await api.post(BASE, payload);
    return unwrap(res);
}

export async function updateBranchPrice(id, payload) {
    const res = await api.put(`${BASE}/${id}`, payload);
    return unwrap(res);
}

export async function deleteBranchPrice(id) {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
}
