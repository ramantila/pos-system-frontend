"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function SupplierIssuesPage() {
    return <ResourceListPage resource={RESOURCES['supplier-issues']} />;
}
