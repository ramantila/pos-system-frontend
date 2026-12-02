"use client";
import React, { useEffect } from 'react';
import { formatMoney, formatDate, formatNumber, isBlank } from '@/lib/format';
import { PRODUCTION_STATUS, SHIPPING_STATUS } from '@/lib/resources';

export const PURCHASE_STATUS_TONE = { DRAFT: 'amber', RECEIVED: 'green', CANCELLED: 'red' };
const rmb = (v) => (isBlank(v) || Number(v) === 0 ? '—' : formatMoney(v, 'RMB'));
const chip = (map, key) => key ? <span className={`status-chip tone-${map[key]?.tone || 'teal'}`}>{map[key]?.label || key}</span> : '—';

export default function PurchaseDetailModal({ purchase: p, onClose, onEdit, onReceive }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const items = p.items || [];
    const received = p.status === 'RECEIVED';
    const shortPieces = items.reduce((t, it) => t + (Number(it.shortQuantity) || 0), 0);
    const extras = Number(p.landedTotal || 0) - Number(p.totalAmount || 0);

    const groups = [
        { title: 'Order', icon: 'fa-file-invoice', rows: [
            ['Store', p.branchName], ['Supplier', p.supplierName], ['Supplier order / invoice', p.supplierInvoiceNo || '—'],
            ['Purchase date', formatDate(p.purchaseDate)], ['Created by', p.createdByName || '—'],
            ['Received', p.receivedAt ? formatDate(p.receivedAt) : '—'],
        ] },
        { title: 'Production & shipping', icon: 'fa-industry', rows: [
            ['Production', chip(PRODUCTION_STATUS, p.productionStatus)],
            ['Expected completion', formatDate(p.expectedCompletionDate)], ['Actual completion', formatDate(p.actualCompletionDate)],
            ['Shipping', p.shipmentId ? chip(SHIPPING_STATUS, p.shippingStatus) : <span className="muted">Not on a shipment</span>],
        ] },
        { title: 'Cost', icon: 'fa-coins', rows: [
            ['Buying cost', formatMoney(p.totalAmount)],
            ['Shipping, tax & other', p.shipmentId ? formatMoney(extras) : '—'],
            ['Landed cost', <strong key="l">{formatMoney(p.landedTotal ?? p.totalAmount)}</strong>],
            ['Buying cost (RMB)', rmb(p.totalBuyingCostRmb)], ['Deposit paid (RMB)', rmb(p.depositPaid)],
            ['Balance (RMB)', rmb(p.balance)],
            ['Paid on', p.paymentDate ? `${formatDate(p.paymentDate)}${p.paymentMethod ? ` · ${p.paymentMethod.replace(/_/g, ' ').toLowerCase()}` : ''}` : '—'],
        ] },
    ];

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="pur-d-title">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel wide xl">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-truck-ramp-box" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="pur-d-title" className="fm-title">{p.purchaseNumber}</h3>
                        <p className="fm-subtitle"><span className={`status-chip tone-${PURCHASE_STATUS_TONE[p.status] || 'teal'}`}>{p.status}</span></p>
                    </div>
                    <button className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>

                {received && shortPieces > 0 && (
                    <div className="alert tone-amber" style={{ margin: '0 36px 14px' }}>
                        <i className="fa-solid fa-triangle-exclamation" style={{ marginTop: 2 }} />
                        <div><strong>{formatNumber(shortPieces)} piece{shortPieces === 1 ? '' : 's'} short</strong> on delivery. The cost of the missing pieces is spread over the pieces that arrived.</div>
                    </div>
                )}

                <div className="purchase-detail-groups">
                    {groups.map(g => (
                        <div key={g.title} className="purchase-detail-group">
                            <div className="fm-section-title" style={{ marginBottom: 8 }}><i className={`fa-solid ${g.icon}`} /> {g.title}</div>
                            {g.rows.map(([label, value]) => (
                                <div key={label} className="kv-row"><span className="kv-label">{label}</span><span className="kv-value">{value}</span></div>
                            ))}
                        </div>
                    ))}
                </div>
                {p.notes && <div style={{ padding: '0 36px 14px' }}><div className="detail-label">Notes</div><div className="detail-value">{p.notes}</div></div>}

                <div style={{ padding: '0 36px 20px' }}>
                    <div className="fm-section-title" style={{ marginBottom: 10 }}><i className="fa-solid fa-boxes-packing" /> Items</div>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Item</th><th>Ordered</th>{received && <><th>Received</th><th>Short</th></>}
                                    <th>RMB / pc</th><th>Buying / pc</th><th>Shipping / pc</th><th>Tax / pc</th><th>Other / pc</th>
                                    <th>Landed / pc</th>{received && <th>Stock cost / pc</th>}<th>Landed total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map(it => (
                                    <tr key={it.id}>
                                        <td><div className="name-title">{it.productName}</div><div className="name-sub">{[it.size, it.color, it.sku].filter(Boolean).join(' · ')}</div></td>
                                        <td className="num">{formatNumber(it.quantity)}</td>
                                        {received && <>
                                            <td className="num">{formatNumber(it.receivedQuantity)}</td>
                                            <td className="num">{Number(it.shortQuantity) > 0 ? <span className="text-danger">{formatNumber(it.shortQuantity)}</span> : '—'}</td>
                                        </>}
                                        <td className="num">{rmb(it.buyingPriceRmb)}</td>
                                        <td className="num">{formatMoney(it.unitCost)}</td>
                                        <td className="num">{formatMoney(it.shippingCostPerPiece)}</td>
                                        <td className="num">{formatMoney(it.customsPerPiece)}</td>
                                        <td className="num">{formatMoney(it.otherCostPerPiece)}</td>
                                        <td className="num"><strong>{formatMoney(it.landedCostPerPiece ?? it.unitCost)}</strong></td>
                                        {received && <td className="num">{formatMoney(it.receivedCostPerPiece)}</td>}
                                        <td className="num">{formatMoney(it.landedLineTotal ?? it.lineTotal)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                <div className="fm-footer">
                    <button className="btn-outline-primary" onClick={onClose}>Close</button>
                    {onEdit && <button className="btn-outline" onClick={onEdit}><i className="fa-solid fa-pen" /> Edit</button>}
                    {onReceive && <button className="btn-primary" onClick={onReceive}><i className="fa-solid fa-box-open" /> Receive goods</button>}
                </div>
            </div>
        </div>
    );
}
