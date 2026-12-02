"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function BranchPricesPage() {
    return <ResourceListPage resource={RESOURCES['branch-prices']} />;
}
