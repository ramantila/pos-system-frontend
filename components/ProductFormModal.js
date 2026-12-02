"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import FormField from './FormField';
import ImagePicker from './ImagePicker';
import useLookups, { lookupRefs } from '@/lib/useLookups';
import { emptyValues, toFormValues, toPayload, validate } from '@/lib/formValues';
import { text, dec, area, choice, rel, toOptions } from '@/lib/resources';
import { isBlank } from '@/lib/format';
import { apiErrorMessage, apiFieldErrors } from '@/services/interceptor';
import { getProductById, createProduct, updateProduct } from '@/services/products';

const GENDER_OPTIONS = toOptions(['MEN', 'WOMEN', 'UNISEX', 'BOYS', 'GIRLS', 'BABY']);

const FIELDS = [
    text('productName', 'Product name', { required: true, span: 2, placeholder: 'e.g. Classic Tee' }),
    text('styleCode', 'Style code'),
    text('brand', 'Brand'),
    choice('gender', 'Gender', GENDER_OPTIONS, { default: 'UNISEX' }),
    text('material', 'Material'),
    rel('categoryId', 'Category', 'categories', { required: true }),
    dec('price', 'Retail price', { required: true, min: 0.01, prefix: 'TZS', hint: 'Charged at retail branches' }),
    dec('wholesalePrice', 'Wholesale price', { min: 0.01, prefix: 'TZS', hint: 'Charged at wholesale branches; empty = retail price' }),
    dec('buyingPrice', 'Buying price (TZS)', { min: 0, prefix: 'TZS', hint: 'Usual cost per piece; fills in purchases' }),
    dec('buyingPriceRmb', 'Buying price (RMB)', { min: 0, hint: 'Usual cost per piece in RMB; fills in purchases' }),
    rel('uomId', 'Unit', 'uom', { required: true }),
    text('imageUrl', 'Image', { hidden: true }),   // set by the ImagePicker below
    area('description', 'Description'),
];

const blankVariant = () => ({ _key: Math.random().toString(36).slice(2), id: null, size: '', color: '', sku: '', barcode: '', price: '', wholesalePrice: '', buyingPrice: '', active: true });

export default function ProductFormModal({ id, onClose, onSaved }) {
    const isEdit = !!id;
    const [values, setValues]   = useState(() => emptyValues(FIELDS));
    const [initial, setInitial] = useState(values);
    const [variants, setVariants] = useState([blankVariant()]);
    const [errors, setErrors]   = useState({});
    const [variantsError, setVariantsError] = useState('');
    const [loadingRecord, setLoadingRecord] = useState(isEdit);
    const [loadError, setLoadError] = useState(null);
    const [saving, setSaving]   = useState(false);
    const [uploading, setUploading] = useState(false);
    const bodyRef = useRef(null);

    const { lookups, loading: lookupsLoading } = useLookups(lookupRefs(FIELDS));

    useEffect(() => {
        if (!isEdit) return;
        getProductById(id)
            .then(rec => {
                const v = toFormValues(FIELDS, rec);
                setValues(v); setInitial(v);
                setVariants((rec.variants || []).map(variant => ({
                    _key: variant.id, id: variant.id, size: variant.size || '', color: variant.color || '',
                    sku: variant.sku || '', barcode: variant.barcode || '',
                    price: isBlank(variant.price) ? '' : String(variant.price),
                    wholesalePrice: isBlank(variant.wholesalePrice) ? '' : String(variant.wholesalePrice),
                    buyingPrice: isBlank(variant.buyingPrice) ? '' : String(variant.buyingPrice),
                    active: variant.active,
                })));
            })
            .catch(err => setLoadError(err?.response?.status === 404 ? 'This product no longer exists.' : apiErrorMessage(err, 'Failed to load product')))
            .finally(() => setLoadingRecord(false));
    }, [id]);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape' && !saving && !document.querySelector('.select-box.open')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    });

    const setField = (name) => (v) => {
        setValues(prev => ({ ...prev, [name]: v }));
        if (errors[name]) setErrors(prev => { const next = { ...prev }; delete next[name]; return next; });
    };

    const setVariant = (key, patch) => setVariants(prev => prev.map(v => v._key === key ? { ...v, ...patch } : v));
    const addVariant = () => setVariants(prev => [...prev, blankVariant()]);
    const removeVariant = (key) => setVariants(prev => prev.filter(v => v._key !== key));

    const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(initial), [values, initial]);
    const missingRequired = FIELDS.some(f => f.required && isBlank(typeof values[f.name] === 'string' ? values[f.name].trim() : values[f.name]));

    const save = async () => {
        const errs = validate({ fields: FIELDS }, values);
        setErrors(errs);
        const vErr = variants.length === 0 ? 'Add at least one size/colour' : '';
        setVariantsError(vErr);
        if (Object.keys(errs).length || vErr) return;

        setSaving(true);
        try {
            const payload = {
                ...toPayload(FIELDS, values),
                variants: variants.map(v => ({
                    id: v.id || undefined,
                    size: v.size.trim() || null,
                    color: v.color.trim() || null,
                    sku: v.sku.trim() || null,
                    barcode: v.barcode.trim() || null,
                    price: isBlank(v.price) ? null : Number(v.price),
                    wholesalePrice: isBlank(v.wholesalePrice) ? null : Number(v.wholesalePrice),
                    buyingPrice: isBlank(v.buyingPrice) ? null : Number(v.buyingPrice),
                    active: v.active,
                })),
            };
            if (isEdit) await updateProduct(id, payload);
            else await createProduct(payload);
            toast.success(`Product ${isEdit ? 'updated' : 'created'} successfully`);
            onSaved?.();
            onClose();
        } catch (err) {
            const fieldErrs = apiFieldErrors(err);
            if (Object.keys(fieldErrs).length) setErrors(fieldErrs);
            toast.error(apiErrorMessage(err, `Failed to ${isEdit ? 'update' : 'create'} product`));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="pf-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-shirt" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="pf-title" className="fm-title">{isEdit ? 'Edit Product' : 'New Product'}</h3>
                        <p className="fm-subtitle">{isEdit ? 'Update the style and its size/colour variants.' : 'Add a clothing style with at least one size/colour variant.'}</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={saving}>
                        <i className="fa-solid fa-xmark" />
                    </button>
                </div>

                <div className="fm-body" ref={bodyRef}>
                    {loadingRecord ? (
                        <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading product…</div>
                    ) : loadError ? (
                        <div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />{loadError}</div>
                    ) : (
                        <>
                            <section className="fm-section">
                                <div className="fm-section-title"><i className="fa-solid fa-shirt" /> Product details</div>
                                <div className="fm-grid lg">
                                    {FIELDS.filter(f => !f.hidden).map(f => (
                                        <FormField key={f.name} field={f} value={values[f.name]} onChange={setField(f.name)}
                                            error={errors[f.name]} disabled={saving} lookups={lookups} lookupsLoading={lookupsLoading} />
                                    ))}
                                    <ImagePicker label="Product image" value={values.imageUrl} onChange={setField('imageUrl')}
                                        disabled={saving} onUploadingChange={setUploading} />
                                </div>
                            </section>

                            <section className="fm-section">
                                <div className="fm-section-title">
                                    <i className="fa-solid fa-layer-group" /> Sizes / colours
                                    <span className="fm-section-meta">{variants.length} variant{variants.length === 1 ? '' : 's'}</span>
                                </div>
                                {variantsError && <div className="form-error" style={{ marginBottom: 10 }}>{variantsError}</div>}
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Size</th><th>Colour</th><th>SKU</th><th>Barcode</th><th>Retail price</th><th>Wholesale price</th><th>Buying price</th><th>Active</th><th></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {variants.map(v => (
                                                <tr key={v._key}>
                                                    <td><input className="form-input" style={{ height: 38, width: 90 }} value={v.size} disabled={saving}
                                                        onChange={e => setVariant(v._key, { size: e.target.value })} placeholder="e.g. M" /></td>
                                                    <td><input className="form-input" style={{ height: 38, width: 110 }} value={v.color} disabled={saving}
                                                        onChange={e => setVariant(v._key, { color: e.target.value })} placeholder="e.g. Blue" /></td>
                                                    <td><input className="form-input" style={{ height: 38, width: 130 }} value={v.sku} disabled={saving}
                                                        onChange={e => setVariant(v._key, { sku: e.target.value })} /></td>
                                                    <td><input className="form-input" style={{ height: 38, width: 130 }} value={v.barcode} disabled={saving}
                                                        onChange={e => setVariant(v._key, { barcode: e.target.value })} /></td>
                                                    <td><input type="number" min="0" step="0.01" className="form-input" style={{ height: 38, width: 110 }} value={v.price} disabled={saving}
                                                        onChange={e => setVariant(v._key, { price: e.target.value })} placeholder="product's" /></td>
                                                    <td><input type="number" min="0" step="0.01" className="form-input" style={{ height: 38, width: 110 }} value={v.wholesalePrice} disabled={saving}
                                                        onChange={e => setVariant(v._key, { wholesalePrice: e.target.value })} placeholder="product's" /></td>
                                                    <td><input type="number" min="0" step="0.01" className="form-input" style={{ height: 38, width: 110 }} value={v.buyingPrice} disabled={saving}
                                                        onChange={e => setVariant(v._key, { buyingPrice: e.target.value })} placeholder="product's" /></td>
                                                    <td style={{ textAlign: 'center' }}>
                                                        <label className="switch" style={{ height: 'auto' }}>
                                                            <input type="checkbox" checked={v.active} disabled={saving} onChange={e => setVariant(v._key, { active: e.target.checked })} />
                                                            <span className="track" />
                                                        </label>
                                                    </td>
                                                    <td>
                                                        <button type="button" className="row-menu-btn" disabled={saving || variants.length === 1}
                                                            onClick={() => removeVariant(v._key)} aria-label="Remove variant">
                                                            <i className="fa-solid fa-trash" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <button type="button" className="btn-outline" style={{ marginTop: 14 }} disabled={saving} onClick={addVariant}>
                                    <i className="fa-solid fa-plus" /> Add variant
                                </button>
                            </section>
                        </>
                    )}
                </div>

                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={save}
                        disabled={saving || uploading || missingRequired || loadingRecord || !!loadError || (isEdit && !dirty)}>
                        {saving
                            ? <><i className="fa-solid fa-spinner fa-spin" /> Saving…</>
                            : isEdit
                                ? <><i className="fa-solid fa-floppy-disk" /> Save Changes</>
                                : <><i className="fa-solid fa-plus" /> Create Product</>}
                    </button>
                </div>
            </div>
        </div>
    );
}
