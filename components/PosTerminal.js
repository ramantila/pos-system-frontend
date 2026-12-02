"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import SelectField from './SelectField';
import SaleDetailModal from './SaleDetailModal';
import ConfirmModal from './ConfirmModal';
import useLookups from '@/lib/useLookups';
import { getCurrentUser, getSession } from '@/lib/session';
import { loadMyLocation } from '@/lib/locations';
import { isBlank, formatMoney } from '@/lib/format';
import { apiErrorMessage } from '@/services/interceptor';
import { getProducts } from '@/services/products';
import { getBranchPrices } from '@/services/branchPrices';
import { getStockLevels } from '@/services/stock';
import { createSale, getSaleById } from '@/services/sales';
import { notifyStockChanged, STOCK_CHANGED } from '@/lib/stockNav';
import { TRANSFERS_CHANGED } from '@/services/transfers';

const METHODS = [
    { value: 'CASH',         label: 'Cash',   icon: 'fa-money-bill-wave' },
    { value: 'CARD',         label: 'Card',   icon: 'fa-credit-card' },
    { value: 'MOBILE_MONEY', label: 'Mobile', icon: 'fa-mobile-screen' },
];

const retailPrice = (p, v) => (!isBlank(v.effectivePrice) ? v.effectivePrice : !isBlank(v.price) ? v.price : p.price);
// A WHOLESALE branch charges the wholesale price, falling back to the retail price (as the backend does).
const priceAt = (wholesale) => (p, v) => (wholesale && !isBlank(v.effectiveWholesalePrice) ? v.effectiveWholesalePrice : retailPrice(p, v));
const variantLabel = (v) => [v.size, v.color].filter(Boolean).join(' / ');

// Till screen: product grid on the left, the order being rung up on the right.
export default function PosTerminal() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading]   = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [search, setSearch]     = useState('');
    const [category, setCategory] = useState('');

    const [branch, setBranch]         = useState(null);   // the logged-in user's branch
    // Administrators work across branches (no branch of their own) and pick one per sale.
    const isAdmin = (getSession()?.roles || []).some(r => String(r).toLowerCase() === 'administrator');
    const [customerId, setCustomerId] = useState('');
    const [method, setMethod]         = useState('CASH');
    const [received, setReceived]     = useState('');
    const [reference, setReference]   = useState('');
    const [notes, setNotes]           = useState('');
    const [discountOpen, setDiscountOpen] = useState(false);
    const [discount, setDiscount]     = useState('');
    const [cart, setCart]             = useState([]);

    const [picker, setPicker]   = useState(null);   // product whose variant is being chosen
    const [confirmCancel, setConfirmCancel] = useState(false);
    const [saving, setSaving]   = useState(false);
    const [receipt, setReceipt] = useState(null);
    const orderRef = useRef(null);

    const { lookups, loading: lookupsLoading } = useLookups(['customers', 'branches']);
    const customerOptions = lookups.customers?.options || [];

    const loadProducts = () => {
        setLoading(true); setLoadError(null);
        getProducts({ status: 'ACTIVE' })
            .then(rows => setProducts(rows
                .map(p => ({ ...p, variants: (p.variants || []).filter(v => v.active) }))
                .filter(p => p.variants.length)))
            .catch(err => setLoadError(apiErrorMessage(err, 'Failed to load products')))
            .finally(() => setLoading(false));
    };
    useEffect(loadProducts, []);

    // Sales are always rung up at the branch the user signed in to; its sale type sets the prices.
    useEffect(() => {
        const u = getCurrentUser();
        // Administrators have no branch: they choose the branch they are selling at (below).
        if (!u.branchId) { setBranch(isAdmin ? null : false); return; }
        setBranch({ id: u.branchId, name: u.branch, saleType: 'RETAIL', kind: 'BRANCH' });
        loadMyLocation(u.branchId).then(loc => {
            if (loc) setBranch({ id: u.branchId, name: loc.name || u.branch, saleType: loc.saleType || 'RETAIL', kind: loc.kind });
        });
    }, []);
    const chooseBranch = (id) => {
        setCart([]);
        if (!id) { setBranch(null); return; }
        const name = lookups.branches?.map.get(String(id));
        setBranch({ id, name, saleType: 'RETAIL', kind: 'BRANCH' });
        loadMyLocation(id).then(loc => {
            if (loc) setBranch({ id, name: loc.name || name, saleType: loc.saleType || 'RETAIL', kind: loc.kind });
        });
    };
    const wholesale = branch?.saleType === 'WHOLESALE';
    // The branch's own price per product (Branch Prices) wins over the retail/wholesale price,
    // matching what the backend charges.
    const [ownPrices, setOwnPrices] = useState({});
    useEffect(() => {
        if (!branch?.id || branch.kind === 'STORE') return;
        getBranchPrices({ branchId: branch.id })
            .then(rows => setOwnPrices(Object.fromEntries(rows.map(r => [r.productId, r.sellingPrice]))))
            .catch(() => setOwnPrices({}));
    }, [branch?.id, branch?.kind]);
    // Pieces on hand per variant at this branch, so an out-of-stock item is stopped at the till
    // (the backend checks again when the sale is saved). null until loaded.
    const [onHand, setOnHand] = useState(null);
    const loadOnHand = () => {
        if (!branch?.id || branch.kind === 'STORE') return;
        (async () => {
            const map = {};
            for (let page = 0; page < 50; page++) {
                const rows = await getStockLevels({ branchId: branch.id, page, size: 100 });
                rows.forEach(r => { map[r.variantId] = Number(r.quantity) || 0; });
                if (rows.length < 100) break;
            }
            return map;
        })().then(setOnHand).catch(() => setOnHand(null));
    };
    useEffect(loadOnHand, [branch?.id, branch?.kind]);
    // Stock moved elsewhere (a transfer accepted, an adjustment, another till) → reload the counts.
    useEffect(() => {
        const reload = () => loadOnHand();
        window.addEventListener(STOCK_CHANGED, reload);
        window.addEventListener(TRANSFERS_CHANGED, reload);
        return () => { window.removeEventListener(STOCK_CHANGED, reload); window.removeEventListener(TRANSFERS_CHANGED, reload); };
    }, [branch?.id, branch?.kind]);
    const itemName = (p, v) => [p.productName, variantLabel(v)].filter(Boolean).join(' ');
    // Returns an error message when qty pieces of v can't be sold here, otherwise null.
    const stockProblem = (p, v, qty) => {
        if (!onHand) return null;
        const have = onHand[v.id] ?? 0;
        if (have <= 0) return `${itemName(p, v)} is out of stock`;
        if (qty > have) return `Only ${have} of ${itemName(p, v)} left in stock`;
        return null;
    };
    const basePrice = priceAt(wholesale);
    const variantPrice = (p, v) => (!isBlank(ownPrices[p.id]) ? ownPrices[p.id] : basePrice(p, v));
    const isStore = branch?.kind === 'STORE';
    // Prices already in the cart follow a change of sale type (it is only known once the branch loads).
    useEffect(() => {
        setCart(prev => prev.map(it => {
            const p = products.find(x => x.variants.some(v => v.id === it.variantId));
            const v = p?.variants.find(x => x.id === it.variantId);
            return p && v ? { ...it, price: Number(variantPrice(p, v)) || 0 } : it;
        }));
    }, [wholesale, products, ownPrices]);

    const categories = useMemo(() =>
        [...new Set(products.map(p => p.categoryName).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return products.filter(p =>
            (!category || p.categoryName === category) &&
            (!q || [p.productName, p.categoryName, ...p.variants.flatMap(v => [v.sku, v.barcode])]
                .some(x => String(x || '').toLowerCase().includes(q))));
    }, [products, search, category]);

    // ── Cart ────────────────────────────────────────────────
    const addVariant = (p, v) => {
        const inCart = cart.find(it => it.variantId === v.id)?.quantity || 0;
        const problem = stockProblem(p, v, Number(inCart) + 1);
        if (problem) { toast.error(problem); return; }
        setCart(prev => {
            const hit = prev.find(it => it.variantId === v.id);
            if (hit) return prev.map(it => it.variantId === v.id ? { ...it, quantity: it.quantity + 1 } : it);
            return [...prev, { variantId: v.id, name: p.productName, attrs: variantLabel(v), price: Number(variantPrice(p, v)) || 0, quantity: 1 }];
        });
        setPicker(null);
    };
    const pickProduct = (p) => (p.variants.length === 1 ? addVariant(p, p.variants[0]) : setPicker(p));
    const setQty = (id, q) => setCart(prev => prev.map(it => it.variantId === id ? { ...it, quantity: q } : it));
    const bump = (id, d) => {
        const line = cart.find(it => it.variantId === id);
        const p = products.find(x => x.variants.some(v => v.id === id));
        const v = p?.variants.find(x => x.id === id);
        if (d > 0 && line && p && v) {
            const problem = stockProblem(p, v, (Number(line.quantity) || 0) + d);
            if (problem) { toast.error(problem); return; }
        }
        setCart(prev => prev
        .map(it => it.variantId === id ? { ...it, quantity: (Number(it.quantity) || 0) + d } : it)
        .filter(it => Number(it.quantity) > 0));
    };
    const removeLine = (id) => setCart(prev => prev.filter(it => it.variantId !== id));

    // Scanner / keyboard: Enter on an exact SKU or barcode adds it straight to the cart.
    const onSearchKey = (e) => {
        if (e.key !== 'Enter') return;
        const code = search.trim().toLowerCase();
        if (!code) return;
        for (const p of products) {
            const v = p.variants.find(x => [x.sku, x.barcode].some(c => String(c || '').toLowerCase() === code));
            if (v) { addVariant(p, v); setSearch(''); return; }
        }
        if (visible.length === 1) { pickProduct(visible[0]); setSearch(''); }
    };

    const subtotal = cart.reduce((t, it) => t + (Number(it.quantity) || 0) * it.price, 0);
    const saleDiscount = Math.min(subtotal, Number(discount) || 0);
    const total = Math.max(0, subtotal - saleDiscount);
    const receivedNum = Number(received) || 0;
    const change = method === 'CASH' ? Math.max(0, receivedNum - total) : 0;
    const itemCount = cart.reduce((t, it) => t + (Number(it.quantity) || 0), 0);

    const resetOrder = () => {
        setCart([]); setCustomerId(''); setNotes(''); setDiscount(''); setDiscountOpen(false);
        setReceived(''); setReference(''); setMethod('CASH');
    };

    // First cart line asking for more than is on hand (covers quantities typed into the box).
    const cartStockProblem = (() => {
        for (const it of cart) {
            const p = products.find(x => x.variants.some(v => v.id === it.variantId));
            const v = p?.variants.find(x => x.id === it.variantId);
            const problem = p && v && Number(it.quantity) > 0 ? stockProblem(p, v, Number(it.quantity)) : null;
            if (problem) return problem;
        }
        return null;
    })();

    const blocker = !branch ? (isAdmin ? 'Choose the branch this sale is made at' : 'Your account is not assigned to a branch. Ask an administrator to set one.')
        : isStore ? `${branch.name} is a store — stores can't sell. Transfer the goods to a branch to sell them.`
        : !cart.length ? 'Add at least one item'
        : cart.some(it => !(Number(it.quantity) > 0)) ? 'Every quantity must be greater than 0'
        : cartStockProblem ? cartStockProblem
        : method === 'CASH' && !isBlank(received) && receivedNum + 0.001 < total ? 'Cash received is less than the total'
        : null;

    const complete = async () => {
        if (blocker) { toast.error(blocker); return; }
        setSaving(true);
        try {
            const amount = method === 'CASH' && !isBlank(received) ? receivedNum : total;
            const sale = await createSale({
                branchId: branch.id,
                customerId: customerId || null,
                saleDiscount,
                notes: notes.trim() || null,
                items: cart.map(it => ({ variantId: it.variantId, quantity: Number(it.quantity), discount: 0 })),
                payments: [{ method, amount, reference: reference.trim() || null }],
            });
            notifyStockChanged();   // also reloads this till's own stock counts
            loadOnHand();
            toast.success(change > 0 ? `Sale recorded · change ${formatMoney(change)}` : 'Sale recorded');
            resetOrder();
            if (sale?.id) getSaleById(sale.id).then(setReceipt).catch(() => {});
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to record sale'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="pos">
            {receipt && <SaleDetailModal sale={receipt} onClose={() => setReceipt(null)} />}
            {confirmCancel && (
                <ConfirmModal title="Cancel order?" message="This clears every item in the current order."
                    confirmLabel="Cancel order" icon="fa-xmark"
                    onConfirm={() => { resetOrder(); setConfirmCancel(false); }} onCancel={() => setConfirmCancel(false)} />
            )}
            {picker && (
                <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="pos-picker-title">
                    <div className="modal-backdrop" onClick={() => setPicker(null)} />
                    <div className="modal-panel form-modal">
                        <div className="fm-header">
                            <span className="fm-tile"><i className="fa-solid fa-layer-group" /></span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <h3 id="pos-picker-title" className="fm-title">{picker.productName}</h3>
                                <p className="fm-subtitle">Choose a size / colour</p>
                            </div>
                            <button type="button" className="icon-btn" onClick={() => setPicker(null)} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                        </div>
                        <div className="fm-body">
                            <div className="pos-variants">
                                {picker.variants.map(v => (
                                    <button key={v.id} type="button" className="pos-variant" onClick={() => addVariant(picker, v)}>
                                        <span className="pos-variant-name">{variantLabel(v) || 'Standard'}</span>
                                        {(v.sku || v.barcode) && <span className="pos-variant-code">{v.sku || v.barcode}</span>}
                                        <span className="pos-price">{formatMoney(variantPrice(picker, v))}</span>
                                        {onHand && (onHand[v.id] ?? 0) <= 0 && <span className="text-danger" style={{ fontSize: 12 }}>Out of stock</span>}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Products ─────────────────────────────── */}
            <section className="pos-catalog">
                <div className="pos-head">
                    <h2><i className="fa-solid fa-cash-register" /> Point of Sale</h2>
                    <p>{loading ? 'Loading products…' : `${visible.length} product${visible.length === 1 ? '' : 's'} available`}</p>
                </div>

                <div className="pos-search">
                    <i className="fa-solid fa-magnifying-glass" />
                    <input type="text" placeholder="Search products, or scan a barcode…" value={search}
                        onChange={e => setSearch(e.target.value)} onKeyDown={onSearchKey} autoFocus />
                </div>

                {categories.length > 0 && (
                    <div className="pos-chips" role="tablist" aria-label="Categories">
                        <button type="button" className={`pos-chip${!category ? ' active' : ''}`} onClick={() => setCategory('')}>All</button>
                        {categories.map(c => (
                            <button key={c} type="button" className={`pos-chip${category === c ? ' active' : ''}`} onClick={() => setCategory(c)}>{c}</button>
                        ))}
                    </div>
                )}

                {loading ? (
                    <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading products…</div>
                ) : loadError ? (
                    <div className="table-empty error">
                        <i className="fa-solid fa-circle-exclamation" />{loadError}
                        <div><button className="btn-outline" onClick={loadProducts}><i className="fa-solid fa-rotate-right" /> Retry</button></div>
                    </div>
                ) : visible.length === 0 ? (
                    <div className="table-empty"><i className="fa-solid fa-box-open" />{products.length ? 'No products match your search' : 'No active products yet'}</div>
                ) : (
                    <div className="pos-grid">
                        {visible.map(p => {
                            const prices = p.variants.map(v => Number(variantPrice(p, v)) || 0);
                            const lo = Math.min(...prices), hi = Math.max(...prices);
                            return (
                                <button key={p.id} type="button" className="pos-card" onClick={() => pickProduct(p)}>
                                    <div className="pos-card-img">
                                        {p.imageUrl
                                            // eslint-disable-next-line @next/next/no-img-element
                                            ? <img src={p.imageUrl} alt="" loading="lazy" />
                                            : <span>{String(p.productName || '?').slice(0, 1).toUpperCase()}</span>}
                                    </div>
                                    <div className="pos-card-name" title={p.productName}>{p.productName}</div>
                                    <div className="pos-price">{lo === hi ? formatMoney(lo) : `${formatMoney(lo)} – ${formatMoney(hi)}`}</div>
                                    {p.variants.length > 1 && <div className="pos-card-meta">{p.variants.length} options</div>}
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* ── Order ────────────────────────────────── */}
            <aside className="pos-order" ref={orderRef} id="pos-order">
                <div className="pos-order-head">
                    <h3><i className="fa-solid fa-receipt" /> New Sale</h3>
                    {itemCount > 0 && <span className="pos-badge">{itemCount} item{itemCount === 1 ? '' : 's'}</span>}
                </div>
                {isAdmin && !getCurrentUser().branchId && (
                    <div style={{ padding: '0 16px 8px' }}>
                        <SelectField id="pos-branch" value={branch?.id ? String(branch.id) : ''} options={lookups.branches?.options || []}
                            loading={lookupsLoading} onChange={v => chooseBranch(v || '')} disabled={saving}
                            placeholder="Sell at branch…" />
                    </div>
                )}
                {branch && (
                    <div className="pos-branch">
                        <i className={`fa-solid ${isStore ? 'fa-warehouse' : 'fa-building'}`} /> {branch.name || 'Your branch'}
                        {!isStore && <span className={`status-chip tone-${wholesale ? 'blue' : 'green'}`} style={{ marginLeft: 8 }}>{wholesale ? 'Wholesale prices' : 'Retail prices'}</span>}
                    </div>
                )}
                {isStore && (
                    <div className="alert tone-amber pos-branch-alert">
                        <i className="fa-solid fa-warehouse" />
                        <div><strong>{branch.name}</strong> is a store (warehouse), and stores can&apos;t sell. Send the goods to a branch with a stock transfer, and sell from there.</div>
                    </div>
                )}
                {branch === false && (
                    <div className="alert tone-red pos-branch-alert">
                        <i className="fa-solid fa-triangle-exclamation" />
                        <div>Your account isn&apos;t assigned to a branch, so sales can&apos;t be recorded. Ask an administrator to set your branch.</div>
                    </div>
                )}

                <div className="pos-order-body">
                    <div className="pos-label"><i className="fa-solid fa-wallet" /> Payment method</div>
                    <div className="pos-methods">
                        {METHODS.map(m => (
                            <button key={m.value} type="button" className={`pos-method${method === m.value ? ' active' : ''}`}
                                onClick={() => setMethod(m.value)} disabled={saving} aria-pressed={method === m.value}>
                                <i className={`fa-solid ${m.icon}`} />{m.label}
                            </button>
                        ))}
                    </div>
                    {method === 'CASH' ? (
                        <input type="number" min="0" step="0.01" className="form-input" placeholder="Cash received (optional)"
                            value={received} onChange={e => setReceived(e.target.value)} disabled={saving} />
                    ) : (
                        <input type="text" className="form-input" placeholder="Transaction reference (optional)"
                            value={reference} onChange={e => setReference(e.target.value)} disabled={saving} />
                    )}

                    <div className="pos-label"><i className="fa-solid fa-user" /> Customer</div>
                    <div className="pos-customer">
                        <SelectField id="pos-customer" value={customerId} options={customerOptions} onChange={setCustomerId}
                            placeholder="Search customer…" loading={lookupsLoading} disabled={saving} />
                        <button type="button" className={`pos-walkin${!customerId ? ' active' : ''}`} onClick={() => setCustomerId('')} disabled={saving}>
                            <i className="fa-solid fa-person-walking" /> Walk-in
                        </button>
                    </div>
                    <textarea className="form-input pos-note" rows={2} placeholder="Add a note (optional)…"
                        value={notes} onChange={e => setNotes(e.target.value)} disabled={saving} />

                    <div className="pos-label"><i className="fa-solid fa-cart-shopping" /> Order items</div>
                    {cart.length === 0 ? (
                        <div className="pos-empty">
                            <i className="fa-solid fa-cart-shopping" />
                            <p>Cart is empty. Tap a product to add it.</p>
                        </div>
                    ) : (
                        <ul className="pos-lines">
                            {cart.map(it => (
                                <li key={it.variantId} className="pos-line">
                                    <div className="pos-line-info">
                                        <div className="pos-line-name">{it.name}</div>
                                        <div className="pos-line-sub">{it.attrs ? `${it.attrs} · ` : ''}{formatMoney(it.price)}</div>
                                        {onHand && Number(it.quantity) > (onHand[it.variantId] ?? 0) && (
                                            <div className="pos-line-warn"><i className="fa-solid fa-triangle-exclamation" /> Only {onHand[it.variantId] ?? 0} in stock</div>
                                        )}
                                    </div>
                                    <div className={`pos-qty${onHand && Number(it.quantity) > (onHand[it.variantId] ?? 0) ? ' invalid' : ''}`}>
                                        <button type="button" onClick={() => bump(it.variantId, -1)} aria-label="Decrease" disabled={saving}><i className="fa-solid fa-minus" /></button>
                                        <input type="number" min="0" step="1" value={it.quantity} disabled={saving}
                                            onChange={e => setQty(it.variantId, e.target.value)} aria-label={`Quantity of ${it.name}`} />
                                        <button type="button" onClick={() => bump(it.variantId, 1)} aria-label="Increase" disabled={saving}><i className="fa-solid fa-plus" /></button>
                                    </div>
                                    <div className="pos-line-total">{formatMoney((Number(it.quantity) || 0) * it.price)}</div>
                                    <button type="button" className="pos-line-remove" onClick={() => removeLine(it.variantId)} aria-label="Remove" disabled={saving}>
                                        <i className="fa-solid fa-xmark" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="pos-order-foot">
                    <button type="button" className="pos-discount-toggle" onClick={() => setDiscountOpen(o => !o)}>
                        <i className="fa-solid fa-tag" /> Discount
                        <i className={`fa-solid fa-chevron-${discountOpen ? 'up' : 'down'}`} style={{ marginLeft: 'auto' }} />
                    </button>
                    {discountOpen && (
                        <input type="number" min="0" step="0.01" className="form-input" placeholder="Discount amount"
                            value={discount} onChange={e => setDiscount(e.target.value)} disabled={saving} />
                    )}
                    <div className="pos-sum"><span>Subtotal</span><span>{formatMoney(subtotal)}</span></div>
                    {saleDiscount > 0 && <div className="pos-sum"><span>Discount</span><span>−{formatMoney(saleDiscount)}</span></div>}
                    {change > 0 && <div className="pos-sum"><span>Change</span><span>{formatMoney(change)}</span></div>}
                    <div className="pos-sum total"><span>Total</span><span>{formatMoney(total)}</span></div>

                    <div className="pos-actions">
                        <button type="button" className="btn-primary" onClick={complete} disabled={saving || !!blocker} title={blocker || ''}>
                            {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Processing…</> : <><i className="fa-solid fa-check" /> Complete Sale</>}
                        </button>
                        <button type="button" className="btn-outline-primary" onClick={() => setConfirmCancel(true)} disabled={saving || !cart.length}>
                            <i className="fa-solid fa-xmark" /> Cancel Order
                        </button>
                    </div>
                </div>
            </aside>

            {/* Phones / tablets: the order sits under the products, so keep the cart one tap away. */}
            {cart.length > 0 && (
                <button type="button" className="pos-cartbar" onClick={() => orderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                    <span className="pos-cartbar-count"><i className="fa-solid fa-cart-shopping" /> {itemCount}</span>
                    <span>View order</span>
                    <strong>{formatMoney(total)}</strong>
                </button>
            )}
        </div>
    );
}
