"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function ExpensesPage() {
    return <ResourceListPage resource={RESOURCES['expenses']} />;
}
