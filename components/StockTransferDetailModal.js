"use client";
import React, { useEffect } from 'react';
import { formatMoney, formatNumber } from '@/lib/format';
import ProductThumb from './ProductThumb';

export const TRANSFER_STATUS = {
    IN_TRANSIT: { label: 'Awaiting acceptance', tone: 'amber', icon: 'fa-truck-fast' },
    RECEIVED:   { label: 'Received', tone: 'green', icon: 'fa-circle-check' },
    REJECTED:   { label: 'Rejected', tone: 'red', icon: 'fa-circle-xmark' },
    CANCELLED:  { label: 'Cancelled', tone: 'red', icon: 'fa-ban' },
};

const when = (v) => (v ? new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

// Name, user id and time of one person on the transfer.
function UserCell({ name, id, at, branch }) {
    return (
        <div className="transfer-user">
            <span className="transfer-user-name"><i className="fa-solid fa-user" /> {name || 'Unknown user'}{branch ? <span className="muted"> · {branch}</span> : null}</span>
            {id && <span className="transfer-user-id" title="User ID">ID: <code>{id}</code></span>}
            <span className="transfer-user-at">{when(at)}</span>
        </div>
    );
}

export default function StockTransferDetailModal({ transfer: t, onClose, onAccept, onReject, onCancel }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('[aria-labelledby="trf-act-title"]')) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const st = TRANSFER_STATUS[t.status] || { label: t.status, tone: 'teal' };
    const closedLabel = { REJECTED: 'Rejected', CANCELLED: 'Cancelled' }[t.status];
    const rows = [
        ['Sent by', <UserCell key="s" name={t.sentByName} id={t.sentBy} at={t.sentAt} branch={t.fromBranchName} />],
        ['Received by', t.status === 'RECEIVED'
            ? <UserCell key="r" name={t.receivedByName} id={t.receivedBy} at={t.receivedAt} branch={t.toBranchName} />
            : <span className="muted">{t.status === 'IN_TRANSIT' ? `Not yet received by ${t.toBranchName}` : 'Not received'}</span>],
        ['Value (at cost)', formatMoney(t.totalValue)],
        closedLabel && [`${closedLabel} by`, <UserCell key="c" name={t.closedByName} id={t.closedBy} at={t.closedAt} />],
        t.closeNote && [t.status === 'RECEIVED' ? 'Receiving note' : 'Reason', t.closeNote],
    ].filter(Boolean);

    return (
        <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="trf-d-title">
            <div className="modal-backdrop" onClick={onClose} />
            <div className="modal-panel wide">
                <div className="fm-header">
                    <span className="fm-tile"><i className="fa-solid fa-truck-arrow-right" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 id="trf-d-title" className="fm-title">{t.transferNumber}</h3>
                        <p className="fm-subtitle"><span className={`status-chip tone-${st.tone}`}>{st.label}</span></p>
                    </div>
                    <button className="icon-btn" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
                </div>

                <div className="transfer-route">
                    <div className="transfer-route-end">
                        <span className="transfer-route-label">From</span>
                        <strong>{t.fromBranchName}</strong>
                    </div>
                    <i className="fa-solid fa-arrow-right-long transfer-route-arrow" aria-hidden="true" />
                    <div className="transfer-route-end">
                        <span className="transfer-route-label">To</span>
                        <strong>{t.toBranchName}</strong>
                    </div>
                </div>

                {onAccept && (
                    <div className="alert tone-amber" style={{ margin: '0 36px 16px' }}>
                        <i className="fa-solid fa-box-open" style={{ marginTop: 2 }} />
                        <div>Check the goods against the list below, then accept them to add them to your branch&apos;s stock.</div>
                    </div>
                )}

                <div className="detail-grid">
                    {rows.map(([label, value]) => (
                        <div key={label} className="detail-row"><div className="detail-label">{label}</div><div className="detail-value">{value}</div></div>
                    ))}
                    {t.notes && <div className="detail-row" style={{ gridColumn: '1 / -1' }}><div className="detail-label">Notes</div><div className="detail-value">{t.notes}</div></div>}
                </div>

                <div style={{ padding: '0 36px 20px' }}>
                    <div className="fm-section-title" style={{ marginBottom: 10 }}>
                        <i className="fa-solid fa-boxes-packing" /> Items
                        <span className="fm-section-meta">{formatNumber(t.totalQuantity)} pcs</span>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead><tr><th style={{ width: 64 }}>Picture</th><th>Item</th><th>SKU</th><th>Qty</th><th>Unit cost</th><th>Value</th></tr></thead>
                            <tbody>
                                {(t.items || []).map(it => (
                                    <tr key={it.id}>
                                        <td><ProductThumb src={it.imageUrl} size="md" /></td>
                                        <td>
                                            <strong>{it.productName}</strong>
                                            {(it.size || it.color) && <div className="muted" style={{ fontSize: 12.5 }}>{[it.size, it.color].filter(Boolean).join(' / ')}</div>}
                                        </td>
                                        <td>{it.sku || '—'}</td>
                                        <td className="num">{formatNumber(it.quantity)} {it.uomCode}</td>
                                        <td className="num">{formatMoney(it.unitCost)}</td>
                                        <td className="num">{formatMoney(it.lineValue)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="fm-footer">
                    <button className="btn-outline-primary" onClick={onClose}>Close</button>
                    {onCancel && <button className="btn-outline" onClick={onCancel}><i className="fa-solid fa-ban" /> Cancel transfer</button>}
                    {onReject && <button className="btn-danger" onClick={onReject}><i className="fa-solid fa-xmark" /> Reject</button>}
                    {onAccept && <button className="btn-primary" onClick={onAccept}><i className="fa-solid fa-check" /> Accept received</button>}
                </div>
            </div>
        </div>
    );
}
