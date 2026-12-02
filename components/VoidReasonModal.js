"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { apiErrorMessage } from '@/services/interceptor';

// "Cancel this record, with a reason" confirmation, shared by sales, expenses and supplier payments.
// The record is kept (marked Cancelled) but stops counting. The row action supplies the wording:
// { verb, onConfirm(id, reason), title?, actionLabel?, keepLabel?, pastTense?, when?, effects?, instead? }
export default function VoidReasonModal({ resource, row, action, onClose, onDone }) {
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const verb = action?.verb || 'record';
    const name = resource.label(row);
    const title = action?.title || `Cancel this ${verb}?`;
    const actionLabel = action?.actionLabel || `Yes, cancel ${verb}`;
    const keepLabel = action?.keepLabel || `No, keep ${verb}`;
    const pastTense = action?.pastTense || 'cancelled';

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [saving]);

    const confirm = async (e) => {
        e.preventDefault();
        if (!reason.trim()) return;
        setSaving(true);
        try {
            await action.onConfirm(row.id, reason.trim());
            toast.success(`${resource.singular} ${name} ${pastTense}`);
            onDone?.();
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, `Could not cancel this ${verb}`));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="void-title">
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel">
                <div className="modal-body modal-center">
                    <span className="modal-icon tone-red"><i className={`fa-solid ${action?.icon || 'fa-ban'}`} /></span>
                    <h3 id="void-title" className="modal-title">{title}</h3>
                    <p className="modal-text"><strong>{name}</strong>{action?.when ? ` — ${action.when}` : ''}</p>

                    {(action?.effects?.length || action?.instead) && (
                        <div className="cancel-explain">
                            {action?.effects?.length > 0 && (
                                <>
                                    <div className="cancel-explain-title">What will happen</div>
                                    <ul>
                                        {action.effects.map(t => <li key={t}><i className="fa-solid fa-check" /> {t}</li>)}
                                        <li><i className="fa-solid fa-lock" /> This cannot be undone.</li>
                                    </ul>
                                </>
                            )}
                            {action?.instead && <div className="cancel-explain-instead"><i className="fa-solid fa-lightbulb" /> {action.instead}</div>}
                        </div>
                    )}

                    <form onSubmit={confirm}>
                        <div className="form-field" style={{ margin: '18px 0 4px', textAlign: 'left' }}>
                            <label className="form-label" htmlFor="void-reason">Why are you cancelling it?<span className="req">*</span></label>
                            <textarea id="void-reason" className="form-input" rows={2} value={reason} autoFocus
                                onChange={e => setReason(e.target.value)} disabled={saving} placeholder={action?.placeholder || 'e.g. entered by mistake'} />
                        </div>
                        <div className="modal-actions">
                            <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>{keepLabel}</button>
                            <button type="submit" className="btn-danger" disabled={saving || !reason.trim()}>
                                {saving ? <><i className="fa-solid fa-spinner fa-spin" /> Cancelling…</> : actionLabel}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
