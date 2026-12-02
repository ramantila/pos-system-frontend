"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { formatMoney, formatNumber } from '@/lib/format';
import { apiErrorMessage } from '@/services/interceptor';
import { receivePurchase } from '@/services/purchases';
import { notifyStockChanged } from '@/lib/stockNav';

// Count what actually arrived. Each line defaults to the ordered quantity; anything less is
// recorded as short and the supplier's scorecard picks it up.
export default function ReceivePurchaseModal({ purchase, onClose, onDone }) {
    const items = purchase.items || [];
    const [counts, setCounts] = useState(() => Object.fromEntries(items.map(it => [it.variantId, String(Number(it.quantity))])));
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [saving]);

    const qty = (it) => Number(counts[it.variantId]);
    const bad = items.find(it => counts[it.variantId] === '' || Number.isNaN(qty(it)) || qty(it) < 0 || qty(it) > Number(it.quantity));
    const ordered = items.reduce((t, it) => t + Number(it.quantity), 0);
    const arrived = items.reduce((t, it) => t + (Number.isNaN(qty(it)) ? 0 : qty(it)), 0);
    const short = Math.max(0, ordered - arrived);

    const submit = async () => {
        if (bad) return;
        setSaving(true);
        try {
            const changed = items.filter(it => qty(it) !== Number(it.quantity));
            const updated = await receivePurchase(purchase.id, changed.length ? items.map(it => ({ variantId: it.variantId, receivedQuantity: qty(it) })) : undefined);
            notifyStockChanged();
            toast.success(short ? `${purchase.purchaseNumber} received — ${formatNumber(short)} piece(s) short` : `${purchase.purchaseNumber} received in full`);
            onDone?.(updated);
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to receive purchase'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="rcv-title" style={{ zIndex: 1100 }}>
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-box-open" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="rcv-title" className="fm-title">Receive {purchase.purchaseNumber}</h3>
                        <p className="fm-subtitle">Count what arrived at {purchase.branchName}. Goods go into stock at landed cost. This is final.</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={saving}><i className="fa-solid fa-xmark" /></button>
                </div>
                <div className="fm-body">
                    {!purchase.shipmentId && (
                        <div className="alert tone-amber" style={{ marginBottom: 14 }}>
                            <i className="fa-solid fa-ship" style={{ marginTop: 2 }} />
                            <div>This purchase isn&apos;t on a shipment, so no shipping or customs cost will be added — stock goes in at the buying cost only.</div>
                        </div>
                    )}
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead><tr><th>Item</th><th>Ordered</th><th>Received</th><th>Short</th><th>Landed / pc</th></tr></thead>
                            <tbody>
                                {items.map(it => {
                                    const q = qty(it);
                                    const invalid = counts[it.variantId] === '' || Number.isNaN(q) || q < 0 || q > Number(it.quantity);
                                    const s = invalid ? null : Number(it.quantity) - q;
                                    return (
                                        <tr key={it.id}>
                                            <td><div className="name-title">{it.productName}</div><div className="name-sub">{[it.size, it.color, it.sku].filter(Boolean).join(' · ')}</div></td>
                                            <td className="num">{formatNumber(it.quantity)}</td>
                                            <td>
                                                <input type="number" min="0" max={Number(it.quantity)} step="1" disabled={saving}
                                                    className={`form-input${invalid ? ' invalid' : ''}`} style={{ height: 38, width: 100 }}
                                                    value={counts[it.variantId]} onChange={e => setCounts(c => ({ ...c, [it.variantId]: e.target.value }))} />
                                            </td>
                                            <td className="num">{s ? <span className="text-danger">{formatNumber(s)}</span> : '—'}</td>
                                            <td className="num">{formatMoney(it.landedCostPerPiece ?? it.unitCost)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {bad && <div className="form-error" style={{ marginTop: 10 }}>Received must be between 0 and the ordered quantity.</div>}
                    <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>
                        {formatNumber(arrived)} of {formatNumber(ordered)} pieces{short ? <> · <strong className="text-danger">{formatNumber(short)} short</strong> (recorded against the supplier)</> : ' · complete'}
                    </p>
                </div>
                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={submit} disabled={saving || !!bad}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Receiving…</> : <><i className="fa-solid fa-check" /> Confirm received</>}
                    </button>
                </div>
            </div>
        </div>
    );
}
