/**
 * Permission catalogue. Every API route declares the permission it needs and the web app
 * hides navigation the user cannot use, so both sides read from this single list.
 */
export const PERMISSIONS = {
  'dashboard.read': 'View dashboard and KPIs',
  'assistant.use': 'Ask the ERP assistant',
  'catalog.read': 'View products, categories and price lists',
  'catalog.write': 'Create and edit products, categories and price lists',
  'inventory.read': 'View stock levels, movements and batches',
  'inventory.write': 'Transfer, adjust and count stock',
  'warehouses.write': 'Manage warehouses and locations',
  'purchasing.read': 'View suppliers, purchase orders, receipts and bills',
  'purchasing.write': 'Create purchase orders, receive goods, record bills',
  'purchasing.approve': 'Approve purchase orders',
  'sales.read': 'View customers, quotations, orders, deliveries and invoices',
  'sales.write': 'Create quotations, orders and deliveries',
  'invoices.issue': 'Issue and void tax invoices and credit notes',
  'finance.read': 'View payments, receivables, payables and VAT',
  'finance.write': 'Record payments',
  'reports.read': 'View reports',
  'admin.users': 'Manage users and roles',
  'admin.audit': 'View the audit log',
  'admin.settings': 'Edit company settings and integrations',
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export const PERMISSION_GROUPS: { label: string; permissions: Permission[] }[] = [
  { label: 'General', permissions: ['dashboard.read', 'assistant.use', 'reports.read'] },
  { label: 'Catalog', permissions: ['catalog.read', 'catalog.write'] },
  {
    label: 'Inventory',
    permissions: ['inventory.read', 'inventory.write', 'warehouses.write'],
  },
  {
    label: 'Purchasing',
    permissions: ['purchasing.read', 'purchasing.write', 'purchasing.approve'],
  },
  { label: 'Sales', permissions: ['sales.read', 'sales.write', 'invoices.issue'] },
  { label: 'Finance', permissions: ['finance.read', 'finance.write'] },
  { label: 'Administration', permissions: ['admin.users', 'admin.audit', 'admin.settings'] },
];

/** Roles created on first boot. They are editable, except that Administrator keeps everything. */
export const SYSTEM_ROLES: { name: string; description: string; permissions: Permission[] }[] = [
  { name: 'Administrator', description: 'Full access', permissions: ALL_PERMISSIONS },
  {
    name: 'Operations Manager',
    description: 'Runs purchasing, sales and stock; no user administration',
    permissions: ALL_PERMISSIONS.filter((p) => !p.startsWith('admin.')),
  },
  {
    name: 'Warehouse',
    description: 'Receives, moves and counts stock',
    permissions: [
      'dashboard.read',
      'catalog.read',
      'inventory.read',
      'inventory.write',
      'purchasing.read',
      'sales.read',
    ],
  },
  {
    name: 'Sales',
    description: 'Quotes, sells and invoices customers',
    permissions: [
      'dashboard.read',
      'assistant.use',
      'catalog.read',
      'inventory.read',
      'sales.read',
      'sales.write',
      'invoices.issue',
      'reports.read',
    ],
  },
  {
    name: 'Accountant',
    description: 'Payments, receivables, payables and VAT',
    permissions: [
      'dashboard.read',
      'assistant.use',
      'purchasing.read',
      'sales.read',
      'invoices.issue',
      'finance.read',
      'finance.write',
      'reports.read',
    ],
  },
  {
    name: 'Viewer',
    description: 'Read-only access',
    permissions: ALL_PERMISSIONS.filter((p) => p.endsWith('.read')),
  },
];
