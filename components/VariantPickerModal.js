"use client";
import React, { useState, useMemo, useEffect, useRef } from 'react';
import ProductThumb from './ProductThumb';
import { formatNumber } from '@/lib/format';

// Pick items by their picture: a grid of product photos, then the product's sizes/colours.
// `multiple` lets the user tick several variants and add them in one go; otherwise one click picks.
// `stockOf(variantId)` (optional) shows how many of each item are on hand.
export default function VariantPickerModal({ options, taken = [], multiple = true, onPick, onClose, stockOf }) {
    const [query, setQuery] = useState('');
    const [productId, setProductId] = useState(null);
    const [selected, setSelected] = useState([]);
    const searchRef = useRef(null);

    const products = useMemo(() => {
        const map = new Map();
        for (const o of options) {
            if (!map.has(o.productId)) map.set(o.productId, { id: o.productId, name: o.productName, imageUrl: o.imageUrl, variants: [] });
            map.get(o.productId).variants.push(o);
        }
        return [...map.values()];
    }, [options]);

    const q = query.trim().toLowerCase();
    const shown = q ? products.filter(p => p.name.toLowerCase().includes(q) || p.variants.some(v => v.label.toLowerCase().includes(q))) : products;
    const product = products.find(p => p.id === productId);

    useEffect(() => { searchRef.current?.focus(); }, [productId]);
    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            if (productId) setProductId(null); else onClose();
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [productId, onClose]);

    const openProduct = (p) => {
        const free = p.variants.filter(v => !taken.includes(v.value));
        if (!multiple && p.variants.length === 1 && free.length === 1) { onPick([free[0].value]); return; }
        setProductId(p.id);
    };
    const toggle = (vid) => {
        if (!multiple) { onPick([vid]); return; }
        setSelected(prev => prev.includes(vid) ? prev.filter(x => x !== vid) : [...prev, vid]);
    };
    const variantName = (v) => [v.size, v.color].filter(Boolean).join(' / ') || 'Standard';
    const countIn = (p) => selected.filter(id => p.variants.some(v => v.value === id)).length;

    return (
        <div className="modal-root picker-root" role="dialog" aria-modal="true" aria-labelledby="vp-title">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    {product
                        ? <button type="button" className="icon-btn" onClick={() => setProductId(null)} aria-label="Back to all pictures"><i className="fa-solid fa-arrow-left" /></button>
                        : <span className="fm-tile"><i className="fa-solid fa-images" /></span>}
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="vp-title" className="fm-title">{product ? product.name : 'Choose items by picture'}</h3>
                        <p className="fm-subtitle">{product ? 'Pick the size / colour' + (multiple ? 's to add' : '') : `${products.length} products · tap a picture`}</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>

                <div className="fm-body">
                    {!product ? (
                        <>
                            <div className="picker-search">
                                <i className="fa-solid fa-magnifying-glass" />
                                <input ref={searchRef} className="form-input" placeholder="Search by name, size, colour or SKU…"
                                    value={query} onChange={e => setQuery(e.target.value)} />
                            </div>
                            {shown.length === 0
                                ? <div className="table-empty"><i className="fa-solid fa-inbox" />No products match &ldquo;{query}&rdquo;</div>
                                : (
                                    <div className="picker-grid">
                                        {shown.map(p => {
                                            const n = countIn(p);
                                            const allTaken = p.variants.every(v => taken.includes(v.value));
                                            return (
                                                <button type="button" key={p.id} className={`picker-card${n ? ' selected' : ''}${allTaken ? ' taken' : ''}`} onClick={() => openProduct(p)}>
                                                    <span className="picker-pic"><ProductThumb src={p.imageUrl} size="fill" /></span>
                                                    {n > 0 && <span className="picker-count">{n}</span>}
                                                    <span className="picker-name">{p.name}</span>
                                                    <span className="picker-meta">{allTaken ? 'Already on the order' : `${p.variants.length} option${p.variants.length === 1 ? '' : 's'}`}
                                                        {stockOf && !allTaken && ` · ${formatNumber(p.variants.reduce((t, v) => t + (stockOf(v.value) || 0), 0))} in stock`}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                        </>
                    ) : (
                        <div className="picker-detail">
                            <span className="picker-detail-pic"><ProductThumb src={product.imageUrl} size="fill" /></span>
                            <div className="picker-variants">
                                {product.variants.map(v => {
                                    const isTaken = taken.includes(v.value);
                                    const on = selected.includes(v.value);
                                    return (
                                        <button type="button" key={v.value} disabled={isTaken}
                                            className={`picker-variant${on ? ' on' : ''}`} onClick={() => toggle(v.value)}>
                                            <i className={`fa-${on ? 'solid fa-square-check' : isTaken ? 'solid fa-check' : 'regular fa-square'}`} />
                                            <span>
                                                <strong>{variantName(v)}</strong>
                                                <small>{isTaken ? 'Already on the order' : [v.sku, stockOf && `${formatNumber(stockOf(v.value) || 0)} in stock`].filter(Boolean).join(' · ') || '—'}</small>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {multiple && (
                    <div className="fm-footer">
                        <span className="muted" style={{ marginRight: 'auto' }}>{selected.length} selected</span>
                        {product && <button type="button" className="btn-outline-primary" onClick={() => setProductId(null)}>More pictures</button>}
                        <button type="button" className="btn-primary" disabled={!selected.length} onClick={() => onPick(selected)}>
                            <i className="fa-solid fa-plus" /> Add {selected.length || ''} item{selected.length === 1 ? '' : 's'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
