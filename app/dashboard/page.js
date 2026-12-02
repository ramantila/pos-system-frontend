"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import { getCurrentUser } from '@/lib/session';
import { getDashboard } from '@/services/dashboard';
import { formatNumber } from '@/lib/format';
import { getSalesReport } from '@/services/sales';
import DashboardOverview from '@/components/DashboardOverview';
import { DailySalesChart, TopProductsChart, PaymentSplit, ProfitBreakdown } from '@/components/DashboardCharts';

export default function DashboardPage() {
    // null = loading, undefined = failed, object = loaded
    const [data, setData] = useState(null);
    const [branchName, setBranchName] = useState('');
    const [branchId, setBranchId] = useState(undefined);
    const [payments, setPayments] = useState(null);   // month's sales report (payment split)

    useEffect(() => {
        const user = getCurrentUser();
        setBranchName(user.branch || '');
        setBranchId(user.branchId || null);
        const branch = user.branchId ? { branchId: user.branchId } : {};
        getDashboard(branch)
            .then(d => {
                setData(d);
                const day = dayjs(d.date);
                return getSalesReport({ ...branch, dateFrom: day.startOf('month').format('YYYY-MM-DD'), dateTo: day.format('YYYY-MM-DD') })
                    .then(setPayments, () => setPayments(undefined));
            })
            .catch(() => { setData(undefined); setPayments(undefined); });
    }, []);

    const loading = data === null;
    const failed = data === undefined;
    const v = (key) => (loading ? null : failed ? '—' : data[key]);

    const stats = [
        { label: "Today's sales", value: v('todaySalesCount'), icon: 'fa-cash-register', tone: 'teal' },
        { label: "Today's revenue", value: v('todaySalesTotal'), icon: 'fa-coins', tone: 'blue', format: 'money' },
        { label: 'Month revenue', value: v('monthSalesTotal'), icon: 'fa-chart-line', tone: 'green', format: 'money' },
        { label: 'Month gross profit', value: v('monthGrossProfit'), icon: 'fa-coins', tone: 'amber', format: 'money' },
        { label: 'Month expenses', value: v('monthExpenses'), icon: 'fa-money-bill-wave', tone: 'red', format: 'money' },
        { label: 'Month net profit', value: v('monthNetProfit'), icon: 'fa-scale-balanced', tone: 'purple', format: 'money' },
        { label: 'Stock value', value: v('stockValue'), icon: 'fa-warehouse', tone: 'blue', format: 'money' },
        { label: 'Low stock items', value: v('lowStockCount'), icon: 'fa-triangle-exclamation', tone: 'amber' },
        { label: 'Owed to suppliers', value: v('supplierPayables'), icon: 'fa-money-bill-transfer', tone: 'red', format: 'money' },
    ];

    return (
        <>
            <PageHeader title="Dashboard" />

            {failed && (
                <div className="alert tone-red" style={{ marginBottom: 22 }}>
                    <i className="fa-solid fa-plug-circle-xmark" style={{ marginTop: 2 }} />
                    <div>Can&apos;t reach the backend. Check that pos-system is running and that <code>BACKEND_URL</code> in <code>.env.local</code> points to it.</div>
                </div>
            )}

            {branchName && <p className="muted" style={{ marginBottom: 16, marginTop: -8 }}>Showing figures for <strong>{branchName}</strong>.</p>}

            <div className="stats-grid">
                {stats.map(s => <StatCard key={s.label} {...s} loading={s.value === null} />)}
            </div>

            <div className="card chart-card">
                <div className="panel-header">
                    <span className="panel-title">Daily revenue · last 30 days</span>
                    <Link href="/dashboard/sales" className="panel-link">Open sales <i className="fa-solid fa-arrow-right" style={{ fontSize: 11 }} /></Link>
                </div>
                <Panel loading={loading} failed={failed}>
                    {!failed && !loading && (data.dailySales?.length
                        ? <DailySalesChart days={data.dailySales} />
                        : <div className="table-empty"><i className="fa-solid fa-plug-circle-exclamation" />Restart the backend to load the daily trend</div>)}
                </Panel>
            </div>

            <div className="dash-grid three">
                <div className="card">
                    <div className="panel-header">
                        <span className="panel-title">Top products this month</span>
                        <Link href="/dashboard/products" className="panel-link">Catalog <i className="fa-solid fa-arrow-right" style={{ fontSize: 11 }} /></Link>
                    </div>
                    <Panel loading={loading} failed={failed}>
                        {!loading && !failed && (data.topProducts?.length
                            ? <TopProductsChart products={data.topProducts} />
                            : <div className="table-empty"><i className="fa-solid fa-inbox" />No sales yet this month</div>)}
                    </Panel>
                </div>

                <div className="card">
                    <div className="panel-header">
                        <span className="panel-title">How customers paid · this month</span>
                    </div>
                    <Panel loading={payments === null} failed={payments === undefined}>
                        {payments && <PaymentSplit byMethod={payments.byPaymentMethod} />}
                    </Panel>
                </div>

                <div className="card">
                    <div className="panel-header">
                        <span className="panel-title">Profit this month</span>
                        {!loading && !failed && <span className="muted" style={{ fontSize: 13 }}>{formatNumber(data.monthSalesCount)} sales</span>}
                    </div>
                    <Panel loading={loading} failed={failed}>
                        {!loading && !failed && (
                            <ProfitBreakdown revenue={data.monthSalesTotal} cost={data.monthCostOfSales}
                                expenses={data.monthExpenses} net={data.monthNetProfit} />
                        )}
                    </Panel>
                </div>
            </div>

            {branchId !== undefined && <DashboardOverview branchId={branchId} />}
        </>
    );
}

function Panel({ loading, failed, children }) {
    if (loading) return <div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading…</div>;
    if (failed) return <div className="table-empty error"><i className="fa-solid fa-circle-exclamation" />Couldn&apos;t load data</div>;
    return <div className="panel-body">{children}</div>;
}
