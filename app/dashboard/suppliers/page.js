"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function SuppliersPage() {
    return <ResourceListPage resource={RESOURCES['suppliers']} />;
}
