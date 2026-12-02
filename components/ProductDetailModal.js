"use client";
import React, { useEffect } from 'react';
import { formatMoney, isBlank } from '@/lib/format';
import ProductThumb from './ProductThumb';

export default function ProductDetailModal({ product, onClose, onEdit }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const rows = [
        ['Style code', product.styleCode || '—'],
        ['Brand', product.brand || '—'],
        ['Gender', product.gender || '—'],
        ['Material', product.material || '—'],
        ['Category', product.categoryName || '—'],
        ['Retail price', formatMoney(product.price)],
        ['Wholesale price', isBlank(product.wholesalePrice) ? 'Same as retail' : formatMoney(product.wholesalePrice)],
        ['Buying price', [isBlank(product.buyingPrice) ? null : formatMoney(product.buyingPrice), isBlank(product.buyingPriceRmb) ? null : formatMoney(product.buyingPriceRmb, 'RMB')].filter(Boolean).join(' · ') || '—'],
        ['Unit', product.uomName ? `${product.uomName} (${product.uomCode})` : '—'],
        ['Status', product.status],
    ];

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="pd-title">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel wide">
                <div className="fm-header">
                    <ProductThumb src={product.imageUrl} size="lg" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="pd-title" className="fm-title">{product.productName}</h3>
                        <p className="fm-subtitle">Product details</p>
                    </div>
                    <button className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>
                <div className="detail-grid">
                    {rows.map(([label, value]) => (
                        <div key={label} className="detail-row">
                            <div className="detail-label">{label}</div>
                            <div className="detail-value">{value}</div>
                        </div>
                    ))}
                    {product.description && (
                        <div className="detail-row" style={{ gridColumn: '1 / -1' }}>
                            <div className="detail-label">Description</div>
                            <div className="detail-value">{product.description}</div>
                        </div>
                    )}
                </div>
                <div style={{ padding: '0 36px 20px' }}>
                    <div className="fm-section-title" style={{ marginBottom: 10 }}>
                        <i className="fa-solid fa-layer-group" /> Variants <span className="fm-section-meta">{product.variants?.length || 0}</span>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead><tr><th>Size</th><th>Colour</th><th>SKU</th><th>Barcode</th><th>Retail</th><th>Wholesale</th><th>Buying</th><th>Active</th></tr></thead>
                            <tbody>
                                {(product.variants || []).map(v => (
                                    <tr key={v.id}>
                                        <td>{v.size || '—'}</td>
                                        <td>{v.color || '—'}</td>
                                        <td>{v.sku || '—'}</td>
                                        <td>{v.barcode || '—'}</td>
                                        <td className="num">{formatMoney(v.effectivePrice)}</td>
                                        <td className="num">{formatMoney(v.effectiveWholesalePrice ?? v.effectivePrice)}</td>
                                        <td className="num">{isBlank(v.effectiveBuyingPrice) ? '—' : formatMoney(v.effectiveBuyingPrice)}</td>
                                        <td>{v.active ? 'Yes' : 'No'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                <div className="fm-footer">
                    <button className="btn-outline-primary" onClick={onClose}>Close</button>
                    {onEdit && <button className="btn-primary" onClick={onEdit}><i className="fa-solid fa-pen" /> Edit</button>}
                </div>
            </div>
        </div>
    );
}
