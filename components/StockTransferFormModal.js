"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import SelectField from './SelectField';
import ProductThumb from './ProductThumb';
import VariantPickerModal from './VariantPickerModal';
import useLookups from '@/lib/useLookups';
import { loadVariantOptions } from '@/lib/variants';
import { getCurrentUser, getSession } from '@/lib/session';
import { formatNumber, isBlank } from '@/lib/format';
import { apiErrorMessage } from '@/services/interceptor';
import { getStockLevels } from '@/services/stock';
import { sendTransfer, notifyTransfersChanged } from '@/services/transfers';

const blankLine = (variantId = '') => ({ _key: Math.random().toString(36).slice(2), variantId, quantity: '1' });

// Stock on hand per variant at one branch (all pages).
async function loadOnHand(branchId) {
    const map = new Map();
    for (let page = 0; page < 20; page++) {
        const rows = await getStockLevels({ branchId, page, size: 100 });
        rows.forEach(r => map.set(String(r.variantId), Number(r.quantity) || 0));
        if (rows.length < 100) break;
    }
    return map;
}

export default function StockTransferFormModal({ onClose, onSaved }) {
    const me = getCurrentUser();
    const [fromBranchId, setFromBranchId] = useState(me.branchId ? String(me.branchId) : '');
    const [toBranchId, setToBranchId] = useState('');
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState([]);
    const [linesError, setLinesError] = useState('');
    const [variantOptions, setVariantOptions] = useState([]);
    const [onHand, setOnHand] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [picker, setPicker] = useState(null);   // null | { key } (change one line) | { key: null } (add lines)

    const { lookups, loading: branchesLoading } = useLookups(['locations']);
    // Administrators move stock out of (and into) stores and may send from anywhere; everyone
    // else sends from their own branch to another branch (the backend enforces the same rule).
    const isAdmin = (getSession()?.roles || [me.role]).some(r => String(r).toLowerCase() === 'administrator');
    const storeIds = new Set((lookups.locations?.rows || []).filter(r => r.kind === 'STORE').map(r => String(r.id)));
    const branchOptions = (lookups.locations?.options || []).filter(o => isAdmin || !storeIds.has(o.value));
    const fromLocked = !!me.branchId && !isAdmin;

    useEffect(() => { loadVariantOptions().then(setVariantOptions).finally(() => setLoading(false)); }, []);

    useEffect(() => {
        setOnHand(null);
        setLines([]);
        if (!fromBranchId) return;
        let cancelled = false;
        loadOnHand(fromBranchId).then(m => { if (!cancelled) setOnHand(m); }).catch(() => {});
        return () => { cancelled = true; };
    }, [fromBranchId]);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape' && !saving && !picker && !document.querySelector('.select-box.open')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    });

    // Only items the sending branch actually holds.
    const pickable = useMemo(() => {
        if (!onHand) return variantOptions;
        return variantOptions
            .filter(o => (onHand.get(String(o.value)) || 0) > 0)
            .map(o => ({ ...o, label: `${o.label} — ${formatNumber(onHand.get(String(o.value)))} in stock` }));
    }, [variantOptions, onHand]);

    const setLine = (key, patch) => setLines(prev => prev.map(l => l._key === key ? { ...l, ...patch } : l));
    const available = (variantId) => onHand?.get(String(variantId)) ?? null;
    const variantOf = (vid) => variantOptions.find(o => o.value === vid);

    // Like the POS cart: picking an item already on the transfer adds one more (up to what is in stock).
    const addVariants = (ids) => setLines(prev => {
        let next = [...prev];
        for (const vid of ids) {
            const hit = next.find(l => l.variantId === vid);
            if (!hit) { next = [...next, blankLine(vid)]; continue; }
            const have = available(vid);
            const q = (Number(hit.quantity) || 0) + 1;
            next = next.map(l => l === hit ? { ...l, quantity: String(have != null ? Math.min(q, have) : q) } : l);
        }
        return next;
    });
    const bump = (key, d) => setLines(prev => prev.map(l => {
        if (l._key !== key) return l;
        const have = available(l.variantId);
        let q = Math.max(1, (Number(l.quantity) || 0) + d);
        if (have != null) q = Math.min(q, have);
        return { ...l, quantity: String(q) };
    }));
    const onPickPictures = (ids) => {
        if (picker?.key) setLine(picker.key, { variantId: ids[0], quantity: '1' });
        else addVariants(ids);
        setPicker(null);
    };
    const totalQty = lines.reduce((t, l) => t + (Number(l.quantity) || 0), 0);
    const toOptions = branchOptions.filter(o => o.value !== fromBranchId);
    const fromName = lookups.locations?.map.get(fromBranchId) || me.branch;

    const save = async () => {
        let err = '';
        const seen = new Set();
        for (const l of lines) {
            if (!l.variantId || isBlank(l.quantity) || Number(l.quantity) <= 0) { err = 'Every line needs an item and a quantity above 0'; break; }
            if (seen.has(l.variantId)) { err = 'Each item can only appear once per transfer'; break; }
            const have = available(l.variantId);
            if (have != null && Number(l.quantity) > have) { err = `Only ${formatNumber(have)} in stock for one of the items`; break; }
            seen.add(l.variantId);
        }
        if (!lines.length) err = 'Add at least one item';
        setLinesError(err);
        if (err || !fromBranchId || !toBranchId) return;

        setSaving(true);
        try {
            const t = await sendTransfer({
                fromBranchId, toBranchId, notes: notes.trim() || null,
                items: lines.map(l => ({ variantId: l.variantId, quantity: Number(l.quantity) })),
            });
            toast.success(`${t?.transferNumber || 'Transfer'} sent — waiting for ${t?.toBranchName || 'the branch'} to accept`);
            notifyTransfersChanged();
            onSaved?.(t);
            onClose();
        } catch (e) {
            toast.error(apiErrorMessage(e, 'Failed to send stock'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="trf-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-truck-arrow-right" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="trf-title" className="fm-title">Send Stock</h3>
                        <p className="fm-subtitle">Stock leaves your branch now and joins the other branch once they accept it.</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={saving}><i className="fa-solid fa-xmark" /></button>
                </div>

                <div className="fm-body">
                    {loading ? (
                        <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>
                    ) : (
                        <>
                            <section className="fm-section">
                                <div className="fm-grid lg">
                                    <div className="form-field">
                                        <label className="form-label" htmlFor="trf-from">From (branch or store)<span className="req">*</span></label>
                                        {fromLocked ? (
                                            <div className="transfer-fixed"><i className="fa-solid fa-store" /> {fromName || 'Your branch'}</div>
                                        ) : (
                                            <SelectField id="trf-from" value={fromBranchId} options={branchOptions} loading={branchesLoading}
                                                onChange={v => { setFromBranchId(v || ''); if (v === toBranchId) setToBranchId(''); }} disabled={saving} placeholder="Sending branch or store…" />
                                        )}
                                    </div>
                                    <div className="form-field">
                                        <label className="form-label" htmlFor="trf-to">To (branch or store)<span className="req">*</span></label>
                                        <SelectField id="trf-to" value={toBranchId} options={toOptions} loading={branchesLoading}
                                            onChange={v => setToBranchId(v || '')} disabled={saving} placeholder="Receiving branch or store…" />
                                    </div>
                                    <div className="form-field" style={{ gridColumn: '1 / -1' }}>
                                        <label className="form-label" htmlFor="trf-notes">Notes</label>
                                        <textarea id="trf-notes" className="form-input" rows={2} value={notes} disabled={saving}
                                            onChange={e => setNotes(e.target.value)} placeholder="e.g. driver, delivery note number" />
                                    </div>
                                </div>
                            </section>

                            <section className="fm-section">
                                <div className="fm-section-title">
                                    <i className="fa-solid fa-boxes-stacked" /> Items
                                    <span className="fm-section-meta">{lines.length} line{lines.length === 1 ? '' : 's'} · {formatNumber(totalQty)} pcs</span>
                                </div>
                                {linesError && <div className="form-error" style={{ marginBottom: 10 }}>{linesError}</div>}
                                {!fromBranchId && <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Choose the sending branch to see what it has in stock.</p>}
                                <div className="pur-add">
                                    <div className="pur-add-search">
                                        <SelectField id="trf-add" value="" options={pickable} showImages disabled={saving || !fromBranchId || !onHand}
                                            onChange={v => v && addVariants([v])} placeholder={onHand ? 'Search item by name, size or SKU to send…' : 'Loading stock…'} clearable={false} />
                                    </div>
                                    <button type="button" className="btn-primary" disabled={saving || !fromBranchId || !onHand || !pickable.length} onClick={() => setPicker({ key: null })}>
                                        <i className="fa-solid fa-images" /> Choose by picture
                                    </button>
                                </div>

                                {lines.length === 0 ? (
                                    <div className="pos-empty">
                                        <i className="fa-solid fa-boxes-stacked" />
                                        <p>{onHand && !pickable.length ? 'This branch has no stock to send.' : 'No items yet. Choose by picture or search above to add them.'}</p>
                                    </div>
                                ) : (
                                    <ul className="pos-lines pur-lines">
                                        {lines.map(l => {
                                            const v = variantOf(l.variantId);
                                            const attrs = v ? [v.size, v.color].filter(Boolean).join(' / ') : '';
                                            const have = available(l.variantId);
                                            const over = have != null && Number(l.quantity) > have;
                                            return (
                                                <li key={l._key} className="pur-line trf-line">
                                                    <button type="button" className="thumb-pick" disabled={saving} title="Change item"
                                                        onClick={() => setPicker({ key: l._key })} aria-label="Change this item by picture">
                                                        <ProductThumb src={v?.imageUrl} size="md" />
                                                        <i className="fa-solid fa-arrows-rotate thumb-pick-badge" />
                                                    </button>
                                                    <div className="pos-line-info">
                                                        <div className="pos-line-name">{v?.productName || 'Item not found'}</div>
                                                        <div className="pos-line-sub">{[attrs, v?.sku].filter(Boolean).join(' · ') || '—'}</div>
                                                    </div>
                                                    <div className="pur-cell">
                                                        <span>In stock</span>
                                                        <strong className="trf-have">{have == null ? '—' : formatNumber(have)}</strong>
                                                    </div>
                                                    <label className="pur-cell">
                                                        <span>Qty to send</span>
                                                        <span className={`pos-qty${over ? ' invalid' : ''}`}>
                                                            <button type="button" onClick={() => bump(l._key, -1)} aria-label="Decrease" disabled={saving || Number(l.quantity) <= 1}><i className="fa-solid fa-minus" /></button>
                                                            <input type="number" min="0" step="1" value={l.quantity} disabled={saving}
                                                                onChange={e => setLine(l._key, { quantity: e.target.value })} aria-label={`Quantity of ${v?.productName || 'item'} to send`} />
                                                            <button type="button" onClick={() => bump(l._key, 1)} aria-label="Increase" disabled={saving || (have != null && Number(l.quantity) >= have)}><i className="fa-solid fa-plus" /></button>
                                                        </span>
                                                    </label>
                                                    <button type="button" className="pos-line-remove" onClick={() => setLines(prev => prev.filter(x => x._key !== l._key))} aria-label="Remove line" disabled={saving}>
                                                        <i className="fa-solid fa-xmark" />
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </section>
                        </>
                    )}
                </div>

                {picker && (
                    <VariantPickerModal options={pickable} multiple={!picker.key} onPick={onPickPictures} onClose={() => setPicker(null)}
                        stockOf={available} taken={lines.filter(l => l._key !== picker.key).map(l => l.variantId)} />
                )}

                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={save} disabled={saving || loading || !fromBranchId || !toBranchId}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Sending…</> : <><i className="fa-solid fa-truck-arrow-right" /> Send Stock</>}
                    </button>
                </div>
            </div>
        </div>
    );
}
