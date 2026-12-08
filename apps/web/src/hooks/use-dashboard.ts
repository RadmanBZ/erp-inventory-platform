import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface DashboardData {
  kpis: {
    revenue30d: string;
    revenuePrev30d: string;
    grossProfit30d: string;
    openSalesOrders: number;
    openPurchaseOrders: number;
    inventoryValue: string;
    receivablesOpen: string;
    receivablesOverdue: string;
    lowStockCount: number;
  };
  revenueSeries: { date: string; revenue: number; cost: number }[];
  salesByCategory: { name: string; value: number }[];
  topProducts: { id: string; sku: string; name: string; revenue: number; quantity: number }[];
  lowStock: {
    productId: string;
    sku: string;
    name: string;
    warehouse: string;
    available: number;
    reorderPoint: number;
  }[];
  receivablesAging: { bucket: string; amount: number }[];
  warehouses: { id: string; code: string; name: string; value: number; skus: number }[];
  recentActivity: {
    id: string;
    action: string;
    entity: string;
    summary: string;
    actor: string | null;
    createdAt: string;
  }[];
}

export const useDashboard = () =>
  useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardData>('/dashboard') });
