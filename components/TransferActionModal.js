"use client";
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { apiErrorMessage } from '@/services/interceptor';
import { formatNumber } from '@/lib/format';
import { receiveTransfer, rejectTransfer, cancelTransfer, notifyTransfersChanged } from '@/services/transfers';

const KINDS = {
    accept: {
        title: 'Accept transfer', icon: 'fa-circle-check', tone: 'green', button: 'Accept & add to stock', busy: 'Accepting…',
        fn: receiveTransfer, done: 'received — stock added to your branch', label: 'Receiving note', required: false,
        placeholder: 'Optional, e.g. all items checked and in good condition',
        text: (t) => <>Confirm that <strong>{t.toBranchName}</strong> received <strong>{formatNumber(t.totalQuantity)}</strong> item(s) from <strong>{t.fromBranchName}</strong>. They will be added to your stock.</>,
    },
    reject: {
        title: 'Reject transfer', icon: 'fa-circle-xmark', tone: 'red', button: 'Reject', busy: 'Rejecting…',
        fn: rejectTransfer, done: 'rejected — stock returned to the sender', label: 'Reason', required: true,
        placeholder: 'Why are you refusing these goods?',
        text: (t) => <>The goods will go back to <strong>{t.fromBranchName}</strong>&apos;s stock. This cannot be undone.</>,
    },
    cancel: {
        title: 'Cancel transfer', icon: 'fa-ban', tone: 'red', button: 'Cancel transfer', busy: 'Cancelling…',
        fn: cancelTransfer, done: 'cancelled — stock returned to your branch', label: 'Reason', required: false,
        placeholder: 'Optional',
        text: (t) => <>The goods will go back into <strong>{t.fromBranchName}</strong>&apos;s stock and <strong>{t.toBranchName}</strong> can no longer accept them.</>,
    },
};

export default function TransferActionModal({ kind, transfer, onClose, onDone }) {
    const k = KINDS[kind];
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [saving]);

    const submit = async (e) => {
        e.preventDefault();
        if (k.required && !note.trim()) return;
        setSaving(true);
        try {
            const updated = await k.fn(transfer.id, note.trim());
            toast.success(`${transfer.transferNumber} ${k.done}`);
            notifyTransfersChanged();
            onDone?.(updated);
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, `Failed to ${kind} transfer`));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="trf-act-title" style={{ zIndex: 1100 }}>
            <div className="modal-backdrop" onClick={() => !saving && onClose()} />
            <div className="modal-panel">
                <div className="modal-body modal-center">
                    <span className={`modal-icon tone-${k.tone}`}><i className={`fa-solid ${k.icon}`} /></span>
                    <h3 id="trf-act-title" className="modal-title">{k.title} {transfer.transferNumber}</h3>
                    <p className="modal-text">{k.text(transfer)}</p>
                    <form onSubmit={submit}>
                        <div className="form-field" style={{ margin: '18px 0 4px', textAlign: 'left' }}>
                            <label className="form-label" htmlFor="trf-note">{k.label}{k.required && <span className="req">*</span>}</label>
                            <textarea id="trf-note" className="form-input" rows={2} value={note} autoFocus maxLength={500}
                                onChange={e => setNote(e.target.value)} disabled={saving} placeholder={k.placeholder} />
                        </div>
                        <div className="modal-actions">
                            <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>Back</button>
                            <button type="submit" className={kind === 'accept' ? 'btn-primary' : 'btn-danger'} disabled={saving || (k.required && !note.trim())}>
                                {saving ? <><i className="fa-solid fa-spinner fa-spin" /> {k.busy}</> : k.button}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
