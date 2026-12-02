"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function ShipmentsPage() {
    return <ResourceListPage resource={RESOURCES['shipments']} />;
}
