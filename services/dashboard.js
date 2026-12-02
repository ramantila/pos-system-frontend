import api, { unwrap } from './interceptor';

export async function getDashboard(params = {}) {
    const res = await api.get('/api/v1/dashboard', { params });
    return unwrap(res);
}

// Landed-cost overview: purchases, shipping, stock, sales, profit, best/slow designs, colours, sizes, supplier.
export async function getDashboardOverview(params = {}) {
    const res = await api.get('/api/v1/dashboard/overview', { params });
    return unwrap(res);
}
