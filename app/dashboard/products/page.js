"use client";
import ProductThumb from '@/components/ProductThumb';
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import RowActions from '@/components/RowActions';
import ConfirmModal from '@/components/ConfirmModal';
import TablePagination from '@/components/TablePagination';
import ProductFormModal from '@/components/ProductFormModal';
import ProductDetailModal from '@/components/ProductDetailModal';
import useLookups from '@/lib/useLookups';
import { hasPermission } from '@/lib/permissions';
import { apiErrorMessage } from '@/services/interceptor';
import { formatMoney, newestFirst } from '@/lib/format';
import { getProducts, deleteProduct, updateProductStatus } from '@/services/products';

const STATUS_TONE = { ACTIVE: 'green', INACTIVE: 'amber', DISCONTINUED: 'red' };

export default function ProductsPage() {
    const [rows, setRows]       = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError]     = useState(null);
    const [search, setSearch]   = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [page, setPage]       = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [viewTarget, setViewTarget]   = useState(null);
    const [formTarget, setFormTarget]   = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const { lookups } = useLookups(['categories']);
    const can = {
        view: hasPermission('PRODUCT_VIEW'), add: hasPermission('PRODUCT_CREATE'),
        edit: hasPermission('PRODUCT_UPDATE'), delete: hasPermission('PRODUCT_DELETE'),
        status: hasPermission('PRODUCT_MANAGE_STATUS'),
    };

    const fetchRows = () => {
        setLoading(true); setError(null);
        getProducts()
            .then(r => setRows(newestFirst(r)))
            .catch(err => setError(apiErrorMessage(err, 'Failed to load products')))
            .finally(() => setLoading(false));
    };

    useEffect(fetchRows, []);
    useEffect(() => { setPage(1); }, [search, statusFilter, categoryFilter, pageSize]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(r =>
            (!statusFilter || r.status === statusFilter) &&
            (!categoryFilter || r.categoryId === categoryFilter) &&
            (!q || [r.productName, r.styleCode, r.brand].some(v => String(v || '').toLowerCase().includes(q))));
    }, [rows, search, statusFilter, categoryFilter]);

    const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

    const stats = [
        { label: 'Total products', value: rows.length, icon: 'fa-shirt', tone: 'teal' },
        { label: 'Active', value: rows.filter(r => r.status === 'ACTIVE').length, icon: 'fa-circle-check', tone: 'green' },
        { label: 'Variants', value: rows.reduce((t, r) => t + (r.variants?.length || 0), 0), icon: 'fa-layer-group', tone: 'blue' },
        { label: 'Discontinued', value: rows.filter(r => r.status === 'DISCONTINUED').length, icon: 'fa-ban', tone: 'red' },
    ];

    const handleStatus = async (row, status) => {
        try {
            await updateProductStatus(row.id, status);
            toast.success(`${row.productName} marked ${status.toLowerCase()}`);
            fetchRows();
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to update status'));
        }
    };

    const handleDeleteConfirm = async () => {
        setDeleting(true);
        try {
            await deleteProduct(deleteTarget.id);
            toast.success('Product deleted');
            setDeleteTarget(null);
            fetchRows();
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to delete product'));
        } finally {
            setDeleting(false);
        }
    };

    if (!can.view) return (
        <>
            <PageHeader title="Products" />
            <div className="card table-empty error"><i className="fa-solid fa-lock" />You don&apos;t have permission to view products.</div>
        </>
    );

    return (
        <>
            {deleteTarget && (
                <ConfirmModal title="Delete product"
                    message={<>Are you sure you want to delete <strong>{deleteTarget.productName}</strong>? This action cannot be undone.</>}
                    onConfirm={handleDeleteConfirm} onCancel={() => setDeleteTarget(null)} loading={deleting} />
            )}
            {viewTarget && (
                <ProductDetailModal product={viewTarget} onClose={() => setViewTarget(null)}
                    onEdit={can.edit ? () => { setFormTarget({ id: viewTarget.id }); setViewTarget(null); } : undefined} />
            )}
            {formTarget && (
                <ProductFormModal id={formTarget.id} onClose={() => setFormTarget(null)} onSaved={fetchRows} />
            )}

            <PageHeader title="Products" />

            <div className="stats-grid">
                {stats.map(s => <StatCard key={s.label} {...s} loading={loading && !rows.length} />)}
            </div>

            <div className="card table-card">
                {loading && rows.length > 0 && <div className="table-loading"><i className="fa-solid fa-spinner fa-spin spin-lg" /></div>}

                <div className="table-toolbar">
                    <div className="search-pill">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input type="text" placeholder="Search products…" value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <div className="select-outline">
                        <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
                            <option value="">All categories</option>
                            {(lookups.categories?.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                    </div>
                    <div className="select-outline">
                        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                            <option value="">All statuses</option>
                            <option value="ACTIVE">Active</option>
                            <option value="INACTIVE">Inactive</option>
                            <option value="DISCONTINUED">Discontinued</option>
                        </select>
                    </div>
                    <div className="spacer" />
                    {can.add && (
                        <button className="btn-primary" onClick={() => setFormTarget({})}>
                            <i className="fa-solid fa-plus" /> New Product
                        </button>
                    )}
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Product</th><th>Category</th><th>Price</th><th>Variants</th><th>Status</th>
                                <th style={{ textAlign: 'center', width: 90 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && !rows.length ? (
                                <tr><td colSpan={6}><div className="table-empty"><i className="fa-solid fa-spinner fa-spin" />Loading products…</div></td></tr>
                            ) : error ? (
                                <tr><td colSpan={6}><div className="table-empty error">
                                    <i className="fa-solid fa-circle-exclamation" />{error}
                                    <div><button className="btn-outline" onClick={fetchRows}><i className="fa-solid fa-rotate-right" /> Retry</button></div>
                                </div></td></tr>
                            ) : pageRows.length === 0 ? (
                                <tr><td colSpan={6}><div className="table-empty"><i className="fa-solid fa-inbox" />{rows.length ? 'No products match your search' : 'No products yet'}</div></td></tr>
                            ) : pageRows.map(row => (
                                <tr key={row.id}>
                                    <td>
                                        <div className="name-cell">
                                            <ProductThumb src={row.imageUrl} />
                                            <div>
                                                <div className="name-title">{row.productName}</div>
                                                <div className="name-sub">{row.styleCode || row.brand || '—'}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>{row.categoryName || '—'}</td>
                                    <td className="num">{formatMoney(row.price)}</td>
                                    <td className="num">{row.variants?.length || 0}</td>
                                    <td><span className={`status-chip tone-${STATUS_TONE[row.status] || 'teal'}`}>{row.status}</span></td>
                                    <td style={{ textAlign: 'center' }}>
                                        <RowActions actions={[
                                            { label: 'View details', icon: 'fa-eye', onClick: () => setViewTarget(row) },
                                            { label: 'Edit', icon: 'fa-pen', onClick: () => setFormTarget({ id: row.id }), hidden: !can.edit },
                                            { label: 'Mark active', icon: 'fa-circle-check', onClick: () => handleStatus(row, 'ACTIVE'), hidden: !can.status || row.status === 'ACTIVE' },
                                            { label: 'Mark inactive', icon: 'fa-circle-pause', onClick: () => handleStatus(row, 'INACTIVE'), hidden: !can.status || row.status === 'INACTIVE' },
                                            { label: 'Discontinue', icon: 'fa-ban', onClick: () => handleStatus(row, 'DISCONTINUED'), hidden: !can.status || row.status === 'DISCONTINUED' },
                                            { label: 'Delete', icon: 'fa-trash', danger: true, onClick: () => setDeleteTarget(row), hidden: !can.delete },
                                        ]} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <TablePagination page={page} pageSize={pageSize} total={visible.length} onPage={setPage} onPageSize={setPageSize} />
            </div>
        </>
    );
}
