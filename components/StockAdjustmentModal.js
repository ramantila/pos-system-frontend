"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import FormField from './FormField';
import SelectField from './SelectField';
import useLookups, { lookupRefs } from '@/lib/useLookups';
import { emptyValues, toPayload, validate } from '@/lib/formValues';
import { rel, area, choice, toOptions } from '@/lib/resources';
import { loadVariantOptions } from '@/lib/variants';
import { isBlank } from '@/lib/format';
import { apiErrorMessage, apiFieldErrors } from '@/services/interceptor';
import { createStockAdjustment } from '@/services/stock';
import { getCurrentUser } from '@/lib/session';
import { hasPermission } from '@/lib/permissions';

const REASON_OPTIONS = toOptions(['OPENING_STOCK', 'COUNT_CORRECTION', 'DAMAGED', 'LOST_OR_STOLEN', 'OTHER']);

const FIELDS = [
    rel('branchId', 'Branch / store', 'locations', { required: true }),
    choice('reason', 'Reason', REASON_OPTIONS, { required: true }),
    area('notes', 'Notes'),
];

const blankLine = () => ({ _key: Math.random().toString(36).slice(2), variantId: '', quantityChange: '', unitCost: '' });

export default function StockAdjustmentModal({ onClose, onSaved }) {
    // Starts on the user's own branch; users who can only see their own branch's stock can't change it.
    const [values, setValues] = useState(() => ({ ...emptyValues(FIELDS), branchId: String(getCurrentUser().branchId || '') }));
    const [ownBranchOnly] = useState(() => !hasPermission('STOCK_VIEW_ALL_BRANCHES') && !!getCurrentUser().branchId);
    const [lines, setLines]   = useState([blankLine()]);
    const [errors, setErrors] = useState({});
    const [linesError, setLinesError] = useState('');
    const [variantOptions, setVariantOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const { lookups, loading: lookupsLoading } = useLookups(lookupRefs(FIELDS));

    useEffect(() => { loadVariantOptions().then(setVariantOptions).finally(() => setLoading(false)); }, []);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape' && !saving && !document.querySelector('.select-box.open')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    });

    const setField = (name) => (v) => setValues(prev => ({ ...prev, [name]: v }));
    const setLine = (key, patch) => setLines(prev => prev.map(l => l._key === key ? { ...l, ...patch } : l));
    const addLine = () => setLines(prev => [...prev, blankLine()]);
    const removeLine = (key) => setLines(prev => prev.filter(l => l._key !== key));

    const needsCost = values.reason === 'OPENING_STOCK';
    const missingRequired = FIELDS.filter(f => f.required).some(f => isBlank(values[f.name]));

    const save = async () => {
        const errs = validate({ fields: FIELDS }, values);
        setErrors(errs);

        let lErr = '';
        const seen = new Set();
        for (const l of lines) {
            if (!l.variantId || isBlank(l.quantityChange) || Number(l.quantityChange) === 0) { lErr = 'Every line needs an item and a non-zero quantity change'; break; }
            if (needsCost && isBlank(l.unitCost)) { lErr = 'Opening stock needs a unit cost on every line'; break; }
            if (needsCost && Number(l.quantityChange) < 0) { lErr = 'Opening stock can only add quantity'; break; }
            if (seen.has(l.variantId)) { lErr = 'Each item can only appear once per adjustment'; break; }
            seen.add(l.variantId);
        }
        if (!lines.length) lErr = 'Add at least one line';
        setLinesError(lErr);
        if (Object.keys(errs).length || lErr) return;

        setSaving(true);
        try {
            const payload = {
                ...toPayload(FIELDS, values),
                lines: lines.map(l => ({ variantId: l.variantId, quantityChange: Number(l.quantityChange), unitCost: isBlank(l.unitCost) ? null : Number(l.unitCost) })),
            };
            await createStockAdjustment(payload);
            toast.success('Stock adjusted');
            onSaved?.();
            onClose();
        } catch (err) {
            const fieldErrs = apiFieldErrors(err);
            if (Object.keys(fieldErrs).length) setErrors(fieldErrs);
            toast.error(apiErrorMessage(err, 'Failed to adjust stock'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="adj-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel form-modal lg">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-dolly" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="adj-title" className="fm-title">New Stock Adjustment</h3>
                        <p className="fm-subtitle">Add opening stock, record a count, write off damaged or lost items.</p>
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
                                            error={errors[f.name]} disabled={saving || (f.name === 'branchId' && ownBranchOnly)} lookups={lookups} lookupsLoading={lookupsLoading} />
                                    ))}
                                </div>
                            </section>

                            <section className="fm-section">
                                <div className="fm-section-title">
                                    <i className="fa-solid fa-boxes-stacked" /> Lines
                                    <span className="fm-section-meta">{lines.length} line{lines.length === 1 ? '' : 's'}</span>
                                </div>
                                {linesError && <div className="form-error" style={{ marginBottom: 10 }}>{linesError}</div>}
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <thead><tr><th style={{ minWidth: 260 }}>Item</th><th>Quantity change</th><th>Unit cost{needsCost && <span className="req">*</span>}</th><th></th></tr></thead>
                                        <tbody>
                                            {lines.map(l => (
                                                <tr key={l._key}>
                                                    <td>
                                                        <SelectField id={`adj-${l._key}`} value={l.variantId} options={variantOptions}
                                                            onChange={v => setLine(l._key, { variantId: v })} disabled={saving} placeholder="Choose an item…" />
                                                    </td>
                                                    <td><input type="number" step="0.001" className="form-input" style={{ height: 38, width: 110 }}
                                                        value={l.quantityChange} disabled={saving} onChange={e => setLine(l._key, { quantityChange: e.target.value })}
                                                        placeholder="+add / -remove" /></td>
                                                    <td><input type="number" min="0" step="0.0001" className="form-input" style={{ height: 38, width: 110 }}
                                                        value={l.unitCost} disabled={saving} onChange={e => setLine(l._key, { unitCost: e.target.value })}
                                                        placeholder={needsCost ? 'required' : 'avg. cost'} /></td>
                                                    <td>
                                                        <button type="button" className="row-menu-btn" disabled={saving || lines.length === 1}
                                                            onClick={() => removeLine(l._key)} aria-label="Remove line"><i className="fa-solid fa-trash" /></button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <button type="button" className="btn-outline" style={{ marginTop: 14 }} disabled={saving} onClick={addLine}>
                                    <i className="fa-solid fa-plus" /> Add line
                                </button>
                            </section>
                        </>
                    )}
                </div>

                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={save} disabled={saving || missingRequired || loading}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Saving…</> : <><i className="fa-solid fa-plus" /> Record Adjustment</>}
                    </button>
                </div>
            </div>
        </div>
    );
}
