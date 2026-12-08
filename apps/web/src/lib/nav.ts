import type { Permission } from '@rayza/shared';
import {
  ArrowLeftRight,
  BadgeDollarSign,
  BarChart3,
  Boxes,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileClock,
  FileMinus2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Gauge,
  HandCoins,
  History,
  KeyRound,
  Layers,
  type LucideIcon,
  Package,
  PackageCheck,
  Plug,
  Receipt,
  ReceiptText,
  Scale,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  SlidersHorizontal,
  Tags,
  Truck,
  Users,
  UsersRound,
  Wallet,
  Warehouse,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: Permission;
  keywords?: string;
}
export interface NavSection {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: Gauge,
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: Gauge, permission: 'dashboard.read' },
      {
        href: '/assistant',
        label: 'Ask your ERP',
        icon: Sparkles,
        permission: 'assistant.use',
        keywords: 'ai gemini chat question',
      },
      { href: '/reports', label: 'Reports', icon: BarChart3, permission: 'reports.read' },
    ],
  },
  {
    id: 'catalog',
    label: 'Catalog',
    icon: Package,
    items: [
      { href: '/products', label: 'Products', icon: Package, permission: 'catalog.read' },
      { href: '/categories', label: 'Categories', icon: FolderTree, permission: 'catalog.read' },
      { href: '/units', label: 'Units', icon: Scale, permission: 'catalog.read' },
      { href: '/price-lists', label: 'Price lists', icon: Tags, permission: 'catalog.read' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Boxes,
    items: [
      { href: '/inventory', label: 'Stock levels', icon: Boxes, permission: 'inventory.read' },
      {
        href: '/inventory/movements',
        label: 'Stock ledger',
        icon: History,
        permission: 'inventory.read',
        keywords: 'movements history',
      },
      {
        href: '/inventory/transfers',
        label: 'Transfers',
        icon: ArrowLeftRight,
        permission: 'inventory.read',
      },
      {
        href: '/inventory/adjustments',
        label: 'Adjustments',
        icon: SlidersHorizontal,
        permission: 'inventory.read',
      },
      {
        href: '/inventory/counts',
        label: 'Stock counts',
        icon: ClipboardCheck,
        permission: 'inventory.read',
        keywords: 'stocktake cycle count',
      },
      {
        href: '/inventory/batches',
        label: 'Batches & expiry',
        icon: Layers,
        permission: 'inventory.read',
        keywords: 'lots expiry',
      },
      { href: '/warehouses', label: 'Warehouses', icon: Warehouse, permission: 'inventory.read' },
    ],
  },
  {
    id: 'purchasing',
    label: 'Purchasing',
    icon: ShoppingCart,
    items: [
      { href: '/suppliers', label: 'Suppliers', icon: Building2, permission: 'purchasing.read' },
      {
        href: '/purchase-orders',
        label: 'Purchase orders',
        icon: ShoppingCart,
        permission: 'purchasing.read',
      },
      {
        href: '/goods-receipts',
        label: 'Goods receipts',
        icon: PackageCheck,
        permission: 'purchasing.read',
      },
      {
        href: '/supplier-bills',
        label: 'Supplier bills',
        icon: FileSpreadsheet,
        permission: 'purchasing.read',
      },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    icon: Receipt,
    items: [
      { href: '/customers', label: 'Customers', icon: UsersRound, permission: 'sales.read' },
      { href: '/quotations', label: 'Quotations', icon: FileText, permission: 'sales.read' },
      {
        href: '/sales-orders',
        label: 'Sales orders',
        icon: ClipboardList,
        permission: 'sales.read',
      },
      { href: '/deliveries', label: 'Deliveries', icon: Truck, permission: 'sales.read' },
      {
        href: '/invoices',
        label: 'Tax invoices',
        icon: ReceiptText,
        permission: 'sales.read',
        keywords: 'vat billing',
      },
      {
        href: '/credit-notes',
        label: 'Returns & credit notes',
        icon: FileMinus2,
        permission: 'sales.read',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    icon: Wallet,
    items: [
      { href: '/payments', label: 'Payments', icon: HandCoins, permission: 'finance.read' },
      {
        href: '/receivables',
        label: 'Receivables',
        icon: BadgeDollarSign,
        permission: 'finance.read',
        keywords: 'ar aging',
      },
      {
        href: '/payables',
        label: 'Payables',
        icon: Wallet,
        permission: 'finance.read',
        keywords: 'ap aging',
      },
      {
        href: '/vat',
        label: 'VAT return',
        icon: FileClock,
        permission: 'finance.read',
        keywords: 'tax oman',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    icon: Settings,
    items: [
      { href: '/admin/users', label: 'Users', icon: Users, permission: 'admin.users' },
      { href: '/admin/roles', label: 'Roles & access', icon: KeyRound, permission: 'admin.users' },
      { href: '/admin/audit', label: 'Audit log', icon: ShieldCheck, permission: 'admin.audit' },
      {
        href: '/admin/integrations',
        label: 'Integrations',
        icon: Plug,
        permission: 'admin.settings',
        keywords: 'crm sync outbox',
      },
      { href: '/admin/settings', label: 'Company', icon: Settings, permission: 'admin.settings' },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV.flatMap((s) => s.items.map((i) => ({ ...i, section: s.label })));

export function findNav(pathname: string) {
  return [...ALL_NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
}
