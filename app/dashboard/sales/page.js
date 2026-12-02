"use client";
import React, { useState, useEffect } from 'react';
import PosTerminal from '@/components/PosTerminal';
import SalesHistory from '@/components/SalesHistory';
import SaleReturnsList from '@/components/SaleReturnsList';
import { hasPermission } from '@/lib/permissions';

export default function SalesPage() {
    // Permissions live in the browser session, so resolve them after mount to avoid a hydration mismatch.
    const [can, setCan] = useState(null);
    const [tab, setTab] = useState('pos');

    useEffect(() => {
        const next = { create: hasPermission('SALE_CREATE'), view: hasPermission('SALE_VIEW'), returns: hasPermission('SALE_RETURN_VIEW') };
        setCan(next);
        if (!next.create) setTab('history');
    }, []);

    if (!can) return null;

    return (
        <>
            <div className="pos-tabs" role="tablist" aria-label="Sales">
                {can.create && (
                    <button type="button" role="tab" aria-selected={tab === 'pos'} className={`pos-tab${tab === 'pos' ? ' active' : ''}`} onClick={() => setTab('pos')}>
                        <i className="fa-solid fa-cash-register" /> Point of Sale
                    </button>
                )}
                <button type="button" role="tab" aria-selected={tab === 'history'} className={`pos-tab${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>
                    <i className="fa-solid fa-clock-rotate-left" /> Sales history
                </button>
                {can.returns && (
                    <button type="button" role="tab" aria-selected={tab === 'returns'} className={`pos-tab${tab === 'returns' ? ' active' : ''}`} onClick={() => setTab('returns')}>
                        <i className="fa-solid fa-rotate-left" /> Returns
                    </button>
                )}
            </div>

            {tab === 'pos' && can.create ? <PosTerminal /> : tab === 'returns' && can.returns ? <SaleReturnsList /> : <SalesHistory />}
        </>
    );
}
