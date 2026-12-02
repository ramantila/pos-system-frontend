"use client";
import React, { useEffect, useState } from 'react';
import { formatMoney, formatDate, formatNumber, isBlank } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';

export default function SaleDetailModal({ sale, onClose, onReturn }) {
    const [showProfit, setShowProfit] = useState(false);
    useEffect(() => {
        setShowProfit(hasPermission('SALE_REPORT'));
        const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('[aria-labelledby="ret-title"]')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const items = sale.items || [];
    const returned = items.some(it => Number(it.returnedQuantity) > 0);
    const canReturnMore = sale.status === 'COMPLETED' && items.some(it => Number(it.quantity) > Number(it.returnedQuantity || 0));

    const rows = [
        ['Branch', sale.branchName],
        ['Prices', sale.saleType === 'WHOLESALE' ? 'Wholesale' : 'Retail'],
        ['Customer', sale.customerName || 'Walk-in'],
        ['Sold at', formatDate(sale.soldAt)],
        ['Sold by', sale.soldByName || sale.createdByName || '—'],
        ['Subtotal', formatMoney(sale.subtotal)],
        ['Discount', formatMoney(sale.discountTotal)],
        ['Total', formatMoney(sale.total)],
        ['Paid', formatMoney(sale.amountPaid)],
        ['Change given', formatMoney(sale.changeGiven)],
        Number(sale.refundedTotal) > 0 && ['Refunded (returns)', <span key="r" className="text-danger">{formatMoney(sale.refundedTotal)}</span>],
        showProfit && ['Cost (buying price)', isBlank(sale.totalCost) ? '—' : formatMoney(sale.totalCost)],
        showProfit && ['Profit', isBlank(sale.totalProfit) ? '—' : `${formatMoney(sale.totalProfit)}${isBlank(sale.profitMargin) ? '' : ` (${Number(sale.profitMargin).toFixed(1)}%)`}`],
    ].filter(Boolean);

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="sale-d-title">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel wide">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-receipt" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="sale-d-title" className="fm-title">{sale.saleNumber}</h3>
                        <p className="fm-subtitle">
                            <span className={`status-chip tone-${sale.status === 'VOIDED' ? 'red' : 'green'}`}>{sale.status === 'VOIDED' ? 'Cancelled' : 'Completed'}</span>
                            {returned && <span className="status-chip tone-amber" style={{ marginLeft: 6 }}><i className="fa-solid fa-rotate-left" /> Items returned</span>}
                        </p>
                    </div>
                    <button className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>
                <div className="detail-grid">
                    {rows.map(([label, value]) => (
                        <div key={label} className="detail-row"><div className="detail-label">{label}</div><div className="detail-value">{value}</div></div>
                    ))}
                    {sale.voidReason && <div className="detail-row" style={{ gridColumn: '1 / -1' }}><div className="detail-label">Reason for cancelling</div><div className="detail-value">{sale.voidReason}</div></div>}
                </div>
                <div style={{ padding: '0 36px 16px' }}>
                    <div className="fm-section-title" style={{ marginBottom: 10 }}><i className="fa-solid fa-basket-shopping" /> Items</div>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead><tr>
                                <th>Item</th><th>Qty</th>{returned && <th>Returned</th>}<th>Price</th><th>Discount</th><th>Line total</th>
                                {showProfit && <><th>Buying / pc</th><th>Profit</th></>}
                            </tr></thead>
                            <tbody>
                                {items.map(it => (
                                    <tr key={it.id}>
                                        <td>{it.productName} {[it.size, it.color].filter(Boolean).join(' / ')}</td>
                                        <td className="num">{formatNumber(it.quantity)}</td>
                                        {returned && <td className="num">{Number(it.returnedQuantity) > 0 ? <span className="text-danger">{formatNumber(it.returnedQuantity)}</span> : '—'}</td>}
                                        <td className="num">{formatMoney(it.unitPrice)}</td>
                                        <td className="num">{formatMoney(it.discount)}</td>
                                        <td className="num">{formatMoney(it.lineTotal)}</td>
                                        {showProfit && <>
                                            <td className="num">{formatMoney(it.landedCostPerPiece)}</td>
                                            <td className="num">{formatMoney(it.totalProfit)}</td>
                                        </>}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                <div style={{ padding: '0 36px 20px' }}>
                    <div className="fm-section-title" style={{ marginBottom: 10 }}><i className="fa-solid fa-credit-card" /> Payments</div>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead><tr><th>Method</th><th>Amount</th><th>Reference</th></tr></thead>
                            <tbody>
                                {(sale.payments || []).map(p => (
                                    <tr key={p.id}><td>{p.method}</td><td className="num">{formatMoney(p.amount)}</td><td>{p.reference || '—'}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                <div className="fm-footer">
                    <button className="btn-outline-primary" onClick={onClose}>Close</button>
                    {onReturn && canReturnMore && <button className="btn-outline" onClick={onReturn}><i className="fa-solid fa-rotate-left" /> Return items</button>}
                </div>
            </div>
        </div>
    );
}
