"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import FormField from './FormField';
import SelectField from './SelectField';
import ProductThumb from './ProductThumb';
import VariantPickerModal from './VariantPickerModal';
import useLookups, { lookupRefs } from '@/lib/useLookups';
import { emptyValues, toFormValues, toPayload, validate } from '@/lib/formValues';
import { text, date, area, rel, dec, choice, PAST, today, PAYMENT_METHODS, PRODUCTION_STATUS_OPTIONS } from '@/lib/resources';
import { loadVariantOptions } from '@/lib/variants';
import { getCurrentUser } from '@/lib/session';
import { isBlank, formatMoney } from '@/lib/format';
import { apiErrorMessage, apiFieldErrors } from '@/services/interceptor';
import { getPurchaseById, createPurchase, updatePurchase } from '@/services/purchases';

const ORDER_FIELDS = [
    rel('branchId', 'Store', 'stores', { required: true, hint: 'Goods from suppliers are received into a store, then transferred to branches' }),
    rel('supplierId', 'Supplier', 'suppliers', { required: true }),
    text('supplierInvoiceNo', 'Supplier order / invoice no.', { maxLength: 50 }),
    date('purchaseDate', 'Purchase date', { ...PAST, default: today }),
];
const PRODUCTION_FIELDS = [
    choice('productionStatus', 'Production status', PRODUCTION_STATUS_OPTIONS, { default: 'PENDING' }),
    date('expectedCompletionDate', 'Expected completion'),
    date('actualCompletionDate', 'Actual completion', PAST),
];
const PAYMENT_FIELDS = [
    dec('depositPaid', 'Deposit paid (RMB)', { min: 0 }),
    date('paymentDate', 'Payment date', PAST),
    choice('paymentMethod', 'Payment method', PAYMENT_METHODS),
];
const NOTES = [area('notes', 'Notes')];
const FIELDS = [...ORDER_FIELDS, ...PRODUCTION_FIELDS, ...PAYMENT_FIELDS, ...NOTES];
const SECTIONS = [
    { title: 'Order', icon: 'fa-file-invoice', fields: ORDER_FIELDS },
    { title: 'Production', icon: 'fa-industry', fields: PRODUCTION_FIELDS },
    { title: 'Deposit to supplier', icon: 'fa-yen-sign', fields: PAYMENT_FIELDS },
    { title: 'Notes', icon: 'fa-note-sticky', fields: NOTES },
];

const blankItem = (variantId = '') => ({ _key: Math.random().toString(36).slice(2), variantId, quantity: '1', unitCost: '', buyingPriceRmb: '' });

export default function PurchaseFormModal({ id, onClose, onSaved }) {
    const isEdit = !!id;
    const [values, setValues] = useState(() => emptyValues(FIELDS));
    const [items, setItems]   = useState([]);
    const [errors, setErrors] = useState({});
    const [itemsError, setItemsError] = useState('');
    const [variantOptions, setVariantOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [picker, setPicker] = useState(null);   // null | { key } (replace one line) | { key: null } (add lines)

    const { lookups, loading: lookupsLoading } = useLookups(lookupRefs(FIELDS));

    // New purchases default to the user's own store, or to the only store there is.
    useEffect(() => {
        if (isEdit || values.branchId) return;
        const opts = lookups.stores?.options || [];
        if (!opts.length) return;
        const mine = String(getCurrentUser().branchId || '');
        const pick = opts.find(o => o.value === mine) || (opts.length === 1 ? opts[0] : null);
        if (pick) setValues(prev => ({ ...prev, branchId: pick.value }));
    }, [lookups.stores]);

    useEffect(() => {
        setLoading(true);
        Promise.all([loadVariantOptions(), isEdit ? getPurchaseById(id) : Promise.resolve(null)])
            .then(([options, rec]) => {
                setVariantOptions(options);
                if (rec) {
                    setValues(toFormValues(FIELDS, rec));
                    setItems((rec.items || []).map(it => ({ _key: it.id, variantId: it.variantId, quantity: String(it.quantity), unitCost: String(it.unitCost), buyingPriceRmb: isBlank(it.buyingPriceRmb) ? '' : String(it.buyingPriceRmb) })));
                }
            })
            .catch(err => setLoadError(apiErrorMessage(err, 'Failed to load purchase')))
            .finally(() => setLoading(false));
    }, [id]);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape' && !saving && !picker && !document.querySelector('.select-box.open')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    });

    const setField = (name) => (v) => setValues(prev => ({ ...prev, [name]: v }));
    const setItem = (key, patch) => setItems(prev => prev.map(it => it._key === key ? { ...it, ...patch } : it));
    // Like the POS cart: adding an item that is already on the order adds one more instead of a second line.
    // A new line starts with the product's usual buying prices (TZS and RMB), which can be changed.
    const prefill = (vid) => {
        const o = variantOptions.find(x => x.value === vid);
        return {
            unitCost: o && !isBlank(o.buyingPrice) ? String(o.buyingPrice) : '',
            buyingPriceRmb: o && !isBlank(o.buyingPriceRmb) ? String(o.buyingPriceRmb) : '',
        };
    };
    const addVariants = (ids) => setItems(prev => {
        let next = [...prev];
        for (const vid of ids) {
            const hit = next.find(it => it.variantId === vid);
            next = hit ? next.map(it => it === hit ? { ...it, quantity: String((Number(it.quantity) || 0) + 1) } : it) : [...next, { ...blankItem(vid), ...prefill(vid) }];
        }
        return next;
    });
    const bump = (key, d) => setItems(prev => prev.map(it => it._key === key ? { ...it, quantity: String(Math.max(1, (Number(it.quantity) || 0) + d)) } : it));
    const removeItem = (key) => setItems(prev => prev.filter(it => it._key !== key));

    const variantOf = (vid) => variantOptions.find(o => o.value === vid);

    const onPickVariant = (key, variantId) => {
        setItem(key, { variantId, ...prefill(variantId) });
    };

    // Picture picker: fills the chosen line, or fills empty lines then appends new ones.
    const onPickPictures = (ids) => {
        if (picker?.key) {
            onPickVariant(picker.key, ids[0]);
        } else {
            addVariants(ids);
        }
        setPicker(null);
    };

    const lineTotal = (it) => (Number(it.quantity) || 0) * (Number(it.unitCost) || 0);
    const grandTotal = items.reduce((t, it) => t + lineTotal(it), 0);
    const lineRmb = (it) => (Number(it.quantity) || 0) * (Number(it.buyingPriceRmb) || 0);
    const totalRmb = items.reduce((t, it) => t + lineRmb(it), 0);
    const deposit = Number(values.depositPaid) || 0;

    const missingRequired = FIELDS.some(f => f.required && isBlank(typeof values[f.name] === 'string' ? values[f.name].trim() : values[f.name]));

    const save = async () => {
        const errs = validate({ fields: FIELDS }, values);
        setErrors(errs);

        let iErr = '';
        const seen = new Set();
        for (const it of items) {
            if (!it.variantId || isBlank(it.quantity) || Number(it.quantity) <= 0) { iErr = 'Every line needs an item and a quantity greater than 0'; break; }
            if (isBlank(it.unitCost) || Number(it.unitCost) < 0) { iErr = 'Every line needs a unit cost'; break; }
            if (!isBlank(it.buyingPriceRmb) && Number(it.buyingPriceRmb) < 0) { iErr = 'RMB buying price cannot be negative'; break; }
            if (seen.has(it.variantId)) { iErr = 'Each item can only appear once — combine the quantities instead'; break; }
            seen.add(it.variantId);
        }
        if (!items.length) iErr = 'Add at least one item';
        if (!iErr && deposit > totalRmb + 0.0001) iErr = `Deposit (${formatMoney(deposit, 'RMB')}) is more than the total buying cost of ${formatMoney(totalRmb, 'RMB')} — add RMB prices to the items`;
        if (values.expectedCompletionDate && values.purchaseDate && values.expectedCompletionDate < values.purchaseDate) errs.expectedCompletionDate = 'Cannot be before the purchase date';
        setErrors({ ...errs });
        setItemsError(iErr);
        if (Object.keys(errs).length || iErr) return;

        setSaving(true);
        try {
            const payload = {
                ...toPayload(FIELDS, values),
                items: items.map(it => ({ variantId: it.variantId, quantity: Number(it.quantity), unitCost: Number(it.unitCost), buyingPriceRmb: isBlank(it.buyingPriceRmb) ? null : Number(it.buyingPriceRmb) })),
            };
            if (isEdit) await updatePurchase(id, payload);
            else await createPurchase(payload);
            toast.success(`Purchase ${isEdit ? 'updated' : 'created'} successfully`);
            onSaved?.();
            onClose();
        } catch (err) {
            const fieldErrs = apiFieldErrors(err);
            if (Object.keys(fieldErrs).length) setErrors(fieldErrs);
            toast.error(apiErrorMessage(err, `Failed to ${isEdit ? 'update' : 'create'} purchase`));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="pur-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-truck-ramp-box" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="pur-title" className="fm-title">{isEdit ? 'Edit Purchase' : 'New Purchase'}</h3>
                        <p className="fm-subtitle">{isEdit ? 'Draft purchases can be edited until received.' : 'Goods bought from a supplier into a store.'}</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={saving}><i className="fa-solid fa-xmark" /></button>
                </div>

                <div className="fm-body">
                    {loading ? (
                        <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>
                    ) : loadError ? (
                        <div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{loadError}</div>
                    ) : (
                        <>
                            {SECTIONS.map(s => (
                                <section key={s.title} className="fm-section">
                                    <div className="fm-section-title"><i className={`fa-solid ${s.icon}`} /> {s.title}
                                        {s.fields === PAYMENT_FIELDS && <span className="fm-section-meta">Balance {formatMoney(totalRmb - deposit, 'RMB')}</span>}
                                    </div>
                                    <div className="fm-grid lg">
                                        {s.fields.map(f => (
                                            <FormField key={f.name} field={f} value={values[f.name]} onChange={setField(f.name)}
                                                error={errors[f.name]} disabled={saving || (isEdit && f.name === 'branchId')}
                                                lookups={lookups} lookupsLoading={lookupsLoading} />
                                        ))}
                                    </div>
                                </section>
                            ))}

                            <section className="fm-section">
                                <div className="fm-section-title">
                                    <i className="fa-solid fa-boxes-packing" /> Items
                                    <span className="fm-section-meta">{items.length} line{items.length === 1 ? '' : 's'} · {formatMoney(grandTotal)}{totalRmb > 0 ? ` · ${formatMoney(totalRmb, 'RMB')}` : ''}</span>
                                </div>
                                {itemsError && <div className="form-error" style={{ marginBottom: 10 }}>{itemsError}</div>}
                                <div className="pur-add">
                                    <div className="pur-add-search">
                                        <SelectField id="pur-add" value="" options={variantOptions} showImages disabled={saving}
                                            onChange={v => v && addVariants([v])} placeholder="Search item by name, size or SKU to add…" clearable={false} />
                                    </div>
                                    <button type="button" className="btn-primary" disabled={saving || !variantOptions.length} onClick={() => setPicker({ key: null })}>
                                        <i className="fa-solid fa-images" /> Choose by picture
                                    </button>
                                </div>

                                {items.length === 0 ? (
                                    <div className="pos-empty">
                                        <i className="fa-solid fa-boxes-packing" />
                                        <p>No items yet. Choose by picture or search above to add them.</p>
                                    </div>
                                ) : (
                                    <ul className="pos-lines pur-lines">
                                        {items.map(it => {
                                            const v = variantOf(it.variantId);
                                            const attrs = v ? [v.size, v.color].filter(Boolean).join(' / ') : '';
                                            return (
                                                <li key={it._key} className="pur-line">
                                                    <button type="button" className="thumb-pick" disabled={saving} title="Change item"
                                                        onClick={() => setPicker({ key: it._key })} aria-label="Change this item by picture">
                                                        <ProductThumb src={v?.imageUrl} size="md" />
                                                        <i className="fa-solid fa-arrows-rotate thumb-pick-badge" />
                                                    </button>
                                                    <div className="pos-line-info">
                                                        <div className="pos-line-name">{v?.productName || 'Item not found'}</div>
                                                        <div className="pos-line-sub">{[attrs, v?.sku].filter(Boolean).join(' · ') || '—'}</div>
                                                    </div>
                                                    <label className="pur-cell">
                                                        <span>Qty</span>
                                                        <span className="pos-qty">
                                                            <button type="button" onClick={() => bump(it._key, -1)} aria-label="Decrease" disabled={saving || Number(it.quantity) <= 1}><i className="fa-solid fa-minus" /></button>
                                                            <input type="number" min="0" step="1" value={it.quantity} disabled={saving}
                                                                onChange={e => setItem(it._key, { quantity: e.target.value })} aria-label={`Quantity of ${v?.productName || 'item'}`} />
                                                            <button type="button" onClick={() => bump(it._key, 1)} aria-label="Increase" disabled={saving}><i className="fa-solid fa-plus" /></button>
                                                        </span>
                                                    </label>
                                                    <label className="pur-cell">
                                                        <span>Price (RMB)</span>
                                                        <input type="number" min="0" step="0.01" className="form-input" value={it.buyingPriceRmb} disabled={saving}
                                                            placeholder="optional" onChange={e => setItem(it._key, { buyingPriceRmb: e.target.value })} />
                                                    </label>
                                                    <label className="pur-cell">
                                                        <span>Unit cost (TZS)</span>
                                                        <input type="number" min="0" step="0.01" className="form-input" value={it.unitCost} disabled={saving}
                                                            onChange={e => setItem(it._key, { unitCost: e.target.value })} />
                                                    </label>
                                                    <div className="pos-line-total">{formatMoney(lineTotal(it))}</div>
                                                    <button type="button" className="pos-line-remove" onClick={() => removeItem(it._key)} aria-label="Remove line" disabled={saving}>
                                                        <i className="fa-solid fa-xmark" />
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                                <p className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>
                                    Prices start from each product&apos;s usual buying price and can be changed. Unit cost is the buying price in TZS. Shipping, customs and other charges are added on from the shipment to give the landed cost stock is received at.
                                </p>
                            </section>
                        </>
                    )}
                </div>

                {picker && (
                    <VariantPickerModal options={variantOptions} multiple={!picker.key} onPick={onPickPictures} onClose={() => setPicker(null)}
                        taken={items.filter(it => it.variantId && it._key !== picker.key).map(it => it.variantId)} />
                )}

                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={save} disabled={saving || missingRequired || loading || !!loadError}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Saving…</> : isEdit ? <><i className="fa-solid fa-floppy-disk" /> Save Changes</> : <><i className="fa-solid fa-plus" /> Create Purchase</>}
                    </button>
                </div>
            </div>
        </div>
    );
}
