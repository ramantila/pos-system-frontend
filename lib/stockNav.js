// Sidebar ↔ Stock page: the sidebar lists stock per branch/store; picking one filters the Stock page.
export const STOCK_BRANCH_SELECT = 'stock:branch-select';    // sidebar → page: { detail: branchId }
export const STOCK_BRANCH_CHANGED = 'stock:branch-changed';  // page → sidebar: { detail: branchId }
export const STOCK_CHANGED = 'stock:changed';                // anything that moves stock → sidebar refresh

export const stockBranchFromUrl = () => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('branch') || '';
};
export const notifyStockChanged = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(STOCK_CHANGED)); };
