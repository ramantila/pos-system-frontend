"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function UomPage() {
    return <ResourceListPage resource={RESOURCES['uom']} />;
}
