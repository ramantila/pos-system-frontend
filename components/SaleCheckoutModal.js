"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import FormField from './FormField';
import SelectField from './SelectField';
import useLookups, { lookupRefs } from '@/lib/useLookups';
import { emptyValues, toPayload, validate } from '@/lib/formValues';
import { rel, area, dec, choice, PAYMENT_METHODS } from '@/lib/resources';
import { loadVariantOptions } from '@/lib/variants';
import { isBlank, formatMoney } from '@/lib/format';
import { apiErrorMessage, apiFieldErrors } from '@/services/interceptor';
import { createSale } from '@/services/sales';

const FIELDS = [
    rel('branchId', 'Branch', 'branches', { required: true }),
    rel('customerId', 'Customer', 'customers', { placeholder: 'Walk-in customer' }),
    dec('saleDiscount', 'Sale discount', { min: 0, default: '0' }),
    area('notes', 'Notes'),
];

const blankItem = () => ({ _key: Math.random().toString(36).slice(2), variantId: '', quantity: '1', discount: '0' });
const blankPayment = () => ({ _key: Math.random().toString(36).slice(2), method: 'CASH', amount: '', reference: '' });

export default function SaleCheckoutModal({ onClose, onSaved }) {
    const [values, setValues]     = useState(() => emptyValues(FIELDS));
    const [items, setItems]       = useState([blankItem()]);
    const [payments, setPayments] = useState([blankPayment()]);
    const [errors, setErrors]     = useState({});
    const [itemsError, setItemsError] = useState('');
    const [paymentsError, setPaymentsError] = useState('');
    const [variantOptions, setVariantOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving]   = useState(false);

    const { lookups, loading: lookupsLoading } = useLookups(lookupRefs(FIELDS));

    useEffect(() => {
        loadVariantOptions().then(setVariantOptions).finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape' && !saving && !document.querySelector('.select-box.open')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    });

    const setField = (name) => (v) => setValues(prev => ({ ...prev, [name]: v }));
    const setItem = (key, patch) => setItems(prev => prev.map(it => it._key === key ? { ...it, ...patch } : it));
    const addItem = () => setItems(prev => [...prev, blankItem()]);
    const removeItem = (key) => setItems(prev => prev.filter(it => it._key !== key));
    const setPayment = (key, patch) => setPayments(prev => prev.map(p => p._key === key ? { ...p, ...patch } : p));
    const addPayment = () => setPayments(prev => [...prev, blankPayment()]);
    const removePayment = (key) => setPayments(prev => prev.filter(p => p._key !== key));

    const priceOf = (variantId) => variantOptions.find(o => o.value === variantId)?.price ?? 0;
    const lineGross = (it) => (Number(it.quantity) || 0) * priceOf(it.variantId);
    const lineTotal = (it) => Math.max(0, lineGross(it) - (Number(it.discount) || 0));

    const subtotal = items.reduce((t, it) => t + lineGross(it), 0);
    const itemDiscounts = items.reduce((t, it) => t + (Number(it.discount) || 0), 0);
    const saleDiscount = Number(values.saleDiscount) || 0;
    const total = Math.max(0, subtotal - itemDiscounts - saleDiscount);
    const totalPaid = payments.reduce((t, p) => t + (Number(p.amount) || 0), 0);
    const nonCashPaid = payments.filter(p => p.method !== 'CASH').reduce((t, p) => t + (Number(p.amount) || 0), 0);
    const change = Math.max(0, totalPaid - total);

    const missingRequired = FIELDS.filter(f => f.required).some(f => isBlank(values[f.name]));

    const save = async () => {
        const errs = validate({ fields: FIELDS }, values);
        setErrors(errs);

        let iErr = '';
        const seen = new Set();
        for (const it of items) {
            if (!it.variantId || isBlank(it.quantity) || Number(it.quantity) <= 0) { iErr = 'Every line needs an item and a quantity greater than 0'; break; }
            if (seen.has(it.variantId)) { iErr = 'Each item can only appear once — combine the quantities instead'; break; }
            seen.add(it.variantId);
        }
        if (!items.length) iErr = 'Add at least one item';
        setItemsError(iErr);

        let pErr = '';
        if (!payments.length || payments.some(p => isBlank(p.amount) || Number(p.amount) <= 0)) pErr = 'Add at least one payment with an amount greater than 0';
        else if (totalPaid + 0.01 < total) pErr = 'Payments must cover the total';
        else if (nonCashPaid > total + 0.01) pErr = 'Only cash may exceed the total (the rest is given as change)';
        setPaymentsError(pErr);

        if (Object.keys(errs).length || iErr || pErr) return;

        setSaving(true);
        try {
            const payload = {
                ...toPayload(FIELDS, values),
                customerId: values.customerId || null,
                items: items.map(it => ({ variantId: it.variantId, quantity: Number(it.quantity), discount: Number(it.discount) || 0 })),
                payments: payments.map(p => ({ method: p.method, amount: Number(p.amount), reference: p.reference || null })),
            };
            await createSale(payload);
            toast.success('Sale recorded');
            onSaved?.();
            onClose();
        } catch (err) {
            const fieldErrs = apiFieldErrors(err);
            if (Object.keys(fieldErrs).length) setErrors(fieldErrs);
            toast.error(apiErrorMessage(err, 'Failed to record sale'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="sale-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-cash-register" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="sale-title" className="fm-title">New Sale</h3>
                        <p className="fm-subtitle">Scan or pick items, take payment, checkout.</p>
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
                                    {FIELDS.map(f => (
                                        <FormField key={f.name} field={f} value={values[f.name]} onChange={setField(f.name)}
                                            error={errors[f.name]} disabled={saving} lookups={lookups} lookupsLoading={lookupsLoading} />
                                    ))}
                                </div>
                            </section>

                            <section className="fm-section">
                                <div className="fm-section-title">
                                    <i className="fa-solid fa-basket-shopping" /> Items
                                    <span className="fm-section-meta">{items.length} line{items.length === 1 ? '' : 's'}</span>
                                </div>
                                {itemsError && <div className="form-error" style={{ marginBottom: 10 }}>{itemsError}</div>}
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <thead><tr><th style={{ minWidth: 260 }}>Item</th><th>Price</th><th>Qty</th><th>Discount</th><th>Line total</th><th></th></tr></thead>
                                        <tbody>
                                            {items.map(it => (
                                                <tr key={it._key}>
                                                    <td>
                                                        <SelectField id={`si-${it._key}`} value={it.variantId} options={variantOptions}
                                                            onChange={v => setItem(it._key, { variantId: v })} disabled={saving} placeholder="Scan or choose an item…" />
                                                    </td>
                                                    <td className="num">{formatMoney(priceOf(it.variantId))}</td>
                                                    <td><input type="number" min="0" step="0.001" className="form-input" style={{ height: 38, width: 80 }}
                                                        value={it.quantity} disabled={saving} onChange={e => setItem(it._key, { quantity: e.target.value })} /></td>
                                                    <td><input type="number" min="0" step="0.01" className="form-input" style={{ height: 38, width: 100 }}
                                                        value={it.discount} disabled={saving} onChange={e => setItem(it._key, { discount: e.target.value })} /></td>
                                                    <td className="num">{formatMoney(lineTotal(it))}</td>
                                                    <td>
                                                        <button type="button" className="row-menu-btn" disabled={saving || items.length === 1}
                                                            onClick={() => removeItem(it._key)} aria-label="Remove line"><i className="fa-solid fa-trash" /></button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <button type="button" className="btn-outline" style={{ marginTop: 14 }} disabled={saving} onClick={addItem}>
                                    <i className="fa-solid fa-plus" /> Add item
                                </button>
                            </section>

                            <section className="fm-section">
                                <div className="fm-section-title"><i className="fa-solid fa-calculator" /> Totals</div>
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <tbody>
                                            <tr><td>Subtotal</td><td className="num">{formatMoney(subtotal)}</td></tr>
                                            <tr><td>Item discounts</td><td className="num">{formatMoney(itemDiscounts)}</td></tr>
                                            <tr><td>Sale discount</td><td className="num">{formatMoney(saleDiscount)}</td></tr>
                                            <tr><td><strong>Total due</strong></td><td className="num"><strong>{formatMoney(total)}</strong></td></tr>
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <section className="fm-section">
                                <div className="fm-section-title">
                                    <i className="fa-solid fa-credit-card" /> Payments
                                    <span className="fm-section-meta">Paid {formatMoney(totalPaid)} · Change {formatMoney(change)}</span>
                                </div>
                                {paymentsError && <div className="form-error" style={{ marginBottom: 10 }}>{paymentsError}</div>}
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <thead><tr><th>Method</th><th>Amount</th><th>Reference</th><th></th></tr></thead>
                                        <tbody>
                                            {payments.map(p => (
                                                <tr key={p._key}>
                                                    <td>
                                                        <div className="select-outline"><select value={p.method} disabled={saving}
                                                            onChange={e => setPayment(p._key, { method: e.target.value })}>
                                                            {PAYMENT_METHODS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                                                        </select></div>
                                                    </td>
                                                    <td><input type="number" min="0" step="0.01" className="form-input" style={{ height: 38, width: 120 }}
                                                        value={p.amount} disabled={saving} onChange={e => setPayment(p._key, { amount: e.target.value })} /></td>
                                                    <td><input type="text" className="form-input" style={{ height: 38, width: 160 }}
                                                        value={p.reference} disabled={saving} onChange={e => setPayment(p._key, { reference: e.target.value })} /></td>
                                                    <td>
                                                        <button type="button" className="row-menu-btn" disabled={saving || payments.length === 1}
                                                            onClick={() => removePayment(p._key)} aria-label="Remove payment"><i className="fa-solid fa-trash" /></button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <button type="button" className="btn-outline" style={{ marginTop: 14 }} disabled={saving} onClick={addPayment}>
                                    <i className="fa-solid fa-plus" /> Add payment
                                </button>
                            </section>
                        </>
                    )}
                </div>

                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={save} disabled={saving || missingRequired || loading}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Processing…</> : <><i className="fa-solid fa-cash-register" /> Complete Sale</>}
                    </button>
                </div>
            </div>
        </div>
    );
}
