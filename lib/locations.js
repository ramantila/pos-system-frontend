import { getBranches, getBranchById } from '@/services/branches';
import { getStores, getStoreById } from '@/services/stores';

// Branches (shops) and stores (warehouses) together: anywhere stock can be — transfers, stock,
// adjustments, expenses, users. Stores are listed only when the user may view them.
export async function loadLocations() {
    const [branches, stores] = await Promise.all([getBranches(), getStores().catch(() => [])]);
    return [
        ...branches.map(b => ({ ...b, kind: 'BRANCH' })),
        ...stores.map(s => ({ ...s, kind: 'STORE' })),
    ];
}

export const locationLabel = (r) => (r.kind === 'STORE' ? `${r.name} (Store)` : r.name);

// The signed-in user's branch or store, with its kind and sale type. Null when it can't be found.
export async function loadMyLocation(id) {
    if (!id) return null;
    try { return { ...(await getBranchById(id)), kind: 'BRANCH' }; } catch { /* not a branch */ }
    try { return { ...(await getStoreById(id)), kind: 'STORE' }; } catch { /* not visible */ }
    return null;
}
