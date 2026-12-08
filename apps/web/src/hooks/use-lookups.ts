'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Page } from './use-list';
import type { Party, Product, WarehouseRef } from '@/lib/types';

const opts = { staleTime: 5 * 60_000 };

export const useWarehouses = () =>
  useQuery({ queryKey: ['/warehouses'], queryFn: () => api<(WarehouseRef & { isActive: boolean; skus: number; value: string; units: string; address: string | null; locations: { id: string; code: string; name: string | null }[] })[]>('/warehouses'), ...opts });

export const useCategories = () =>
  useQuery({ queryKey: ['/categories'], queryFn: () => api<{ id: string; name: string; parentId: string | null; parent: { name: string } | null; _count: { products: number } }[]>('/categories'), ...opts });

export const useUnits = () =>
  useQuery({ queryKey: ['/units'], queryFn: () => api<{ id: string; code: string; name: string; _count: { products: number } }[]>('/units'), ...opts });

export const usePriceLists = () =>
  useQuery({ queryKey: ['/price-lists'], queryFn: () => api<{ id: string; name: string; isDefault: boolean; _count: { items: number; customers: number } }[]>('/price-lists'), ...opts });

/** First 100 active records for pickers; pickers also search server-side as you type. */
export const useProductOptions = (q = '') =>
  useQuery({
    queryKey: ['/products', 'options', q],
    queryFn: () => api<Page<Product>>('/products', { query: { q, limit: 100, active: 'true' } }),
    ...opts,
    placeholderData: (p) => p,
  });

export const useCustomerOptions = () =>
  useQuery({ queryKey: ['/customers', 'options'], queryFn: () => api<Page<Party>>('/customers', { query: { limit: 100 } }), ...opts });

export const useSupplierOptions = () =>
  useQuery({ queryKey: ['/suppliers', 'options'], queryFn: () => api<Page<Party>>('/suppliers', { query: { limit: 100 } }), ...opts });
