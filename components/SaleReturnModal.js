"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { formatMoney, formatNumber } from '@/lib/format';
import { PAYMENT_METHODS } from '@/lib/resources';
import { apiErrorMessage } from '@/services/interceptor';
import { createSaleReturn } from '@/services/saleReturns';
import { notifyStockChanged } from '@/lib/stockNav';

// Customer brings items back: pick how many of each line, the reason and how the refund is paid.
// The pieces go back into stock and the refund is worked out by the backend from what was paid.
export default function SaleReturnModal({ sale, onClose, onDone }) {
    const lines = (sale.items || []).map(it => ({ ...it, left: Number(it.quantity) - Number(it.returnedQuantity || 0) })).filter(it => it.left > 0);
    const [qty, setQty] = useState(() => Object.fromEntries(lines.map(l => [l.id, ''])));
    const [reason, setReason] = useState('');
    const [method, setMethod] = useState('CASH');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [saving]);

    // Price actually paid per piece, after all discounts (falls back to the line's average).
    const paidPerPiece = (l) => Number(l.actualSellingPrice ?? (Number(l.lineTotal) / Number(l.quantity))) || 0;
    const chosen = lines.filter(l => Number(qty[l.id]) > 0);
    const invalid = lines.find(l => qty[l.id] !== '' && (Number(qty[l.id]) < 0 || Number(qty[l.id]) > l.left));
    const estimate = chosen.reduce((t, l) => t + paidPerPiece(l) * Number(qty[l.id]), 0);

    const submit = async (e) => {
        e.preventDefault();
        if (!chosen.length || invalid || !reason.trim()) return;
        setSaving(true);
        try {
            const r = await createSaleReturn({
                saleId: sale.id, reason: reason.trim(), refundMethod: method,
                items: chosen.map(l => ({ saleItemId: l.id, quantity: Number(qty[l.id]) })),
            });
            notifyStockChanged();
            toast.success(`${r?.returnNumber || 'Return'} recorded — refund ${formatMoney(r?.refundTotal ?? estimate)}`);
            onDone?.(r);
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to record the return'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="ret-title" style={{ zIndex: 1100 }}>
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <form className="modal-panel form-modal lg" onSubmit={submit}>
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-rotate-left" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="ret-title" className="fm-title">Return items · {sale.saleNumber}</h3>
                        <p className="fm-subtitle">Returned pieces go back into {sale.branchName}&apos;s stock and the customer is refunded.</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={saving}><i className="fa-solid fa-xmark" /></button>
                </div>
                <div className="fm-body">
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead><tr><th>Item</th><th>Sold</th><th>Can return</th><th>Paid / pc</th><th>Return qty</th></tr></thead>
                            <tbody>
                                {lines.map(l => {
                                    const bad = qty[l.id] !== '' && (Number(qty[l.id]) < 0 || Number(qty[l.id]) > l.left);
                                    return (
                                        <tr key={l.id}>
                                            <td><div className="name-title">{l.productName}</div><div className="name-sub">{[l.size, l.color, l.sku].filter(Boolean).join(' · ')}</div></td>
                                            <td className="num">{formatNumber(l.quantity)}</td>
                                            <td className="num">{formatNumber(l.left)}</td>
                                            <td className="num">{formatMoney(paidPerPiece(l))}</td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                                    <input type="number" min="0" max={l.left} step="1" className={`form-input${bad ? ' invalid' : ''}`} style={{ height: 38, width: 90 }}
                                                        value={qty[l.id]} disabled={saving} placeholder="0" onChange={e => setQty(q => ({ ...q, [l.id]: e.target.value }))} />
                                                    <button type="button" className="btn-outline btn-sm" disabled={saving} onClick={() => setQty(q => ({ ...q, [l.id]: String(l.left) }))}>All</button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {invalid && <div className="form-error" style={{ marginTop: 8 }}>You can&apos;t return more than was sold (less earlier returns).</div>}

                    <div className="fm-grid lg" style={{ marginTop: 18 }}>
                        <div className="form-field">
                            <label className="form-label" htmlFor="ret-method">Refund by</label>
                            <div className="select-outline" style={{ width: '100%' }}>
                                <select id="ret-method" value={method} onChange={e => setMethod(e.target.value)} disabled={saving} style={{ width: '100%' }}>
                                    {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                                </select>
                            </div>
                        </div>
                        <div className="form-field">
                            <span className="form-label">Estimated refund</span>
                            <div className="transfer-fixed"><i className="fa-solid fa-coins" /> {formatMoney(estimate)}</div>
                        </div>
                        <div className="form-field" style={{ gridColumn: '1 / -1' }}>
                            <label className="form-label" htmlFor="ret-reason">Reason<span className="req">*</span></label>
                            <textarea id="ret-reason" className="form-input" rows={2} value={reason} disabled={saving}
                                onChange={e => setReason(e.target.value)} placeholder="e.g. wrong size, faulty stitching" />
                        </div>
                    </div>
                </div>
                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="submit" className="btn-primary" disabled={saving || !chosen.length || !!invalid || !reason.trim()}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Saving…</> : <><i className="fa-solid fa-rotate-left" /> Record return</>}
                    </button>
                </div>
            </form>
        </div>
    );
}
