"use client";
import ResourceListPage from '@/components/ResourceListPage';
import { RESOURCES } from '@/lib/resources';

export default function CategoriesPage() {
    return <ResourceListPage resource={RESOURCES['categories']} />;
}
