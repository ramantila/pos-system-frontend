"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { apiErrorMessage } from '@/services/interceptor';
import { setReorderLevel } from '@/services/stock';

export default function ReorderLevelModal({ row, onClose, onDone }) {
    const [value, setValue] = useState(row.reorderLevel ?? '');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [saving]);

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await setReorderLevel({ branchId: row.branchId, variantId: row.variantId, reorderLevel: value === '' ? null : Number(value) });
            toast.success('Reorder level saved');
            onDone?.();
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to save reorder level'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="ro-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-gauge" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="ro-title" className="fm-title">Reorder level</h3>
                        <p className="fm-subtitle">{row.productName} {[row.size, row.color].filter(Boolean).join(' / ')} · {row.branchName}</p>
                    </div>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={saving}><i className="fa-solid fa-xmark" /></button>
                </div>
                <form id="ro-form" className="fm-body" onSubmit={save}>
                    <div className="form-field">
                        <label className="form-label" htmlFor="ro-level">Low-stock threshold</label>
                        <input id="ro-level" type="number" min="0" step="0.001" className="form-input" value={value} autoFocus
                            onChange={e => setValue(e.target.value)} disabled={saving} placeholder="Leave blank to stop tracking" />
                        <span className="form-hint">At or below this quantity, this item shows as low stock.</span>
                    </div>
                </form>
                <div className="fm-footer">
                    <button type="button" className="btn-outline-primary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="submit" form="ro-form" className="btn-primary" disabled={saving}>
                        {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Saving…</> : 'Save'}
                    </button>
                </div>
            </div>
        </div>
    );
}
