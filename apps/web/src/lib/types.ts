/** Wire types for API responses. Decimals arrive as strings to keep baisa precision. */
export type Money = string;
export interface Ref { id: string; name: string }
export interface WarehouseRef { id: string; code: string; name: string }

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  barcode: string | null;
  categoryId: string | null;
  unitId: string;
  costPrice: Money;
  salePrice: Money;
  vatCategory: 'standard' | 'zero' | 'exempt';
  reorderPoint: string;
  reorderQty: string;
  trackBatches: boolean;
  isActive: boolean;
  category?: Ref | null;
  unit?: { code: string };
  onHand?: string;
  available?: string;
  low?: boolean;
}

export interface Party {
  id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  vatNumber: string | null;
  address: string | null;
  paymentTermsDays: number;
  isActive: boolean;
  creditLimit?: Money;
  priceListId?: string | null;
  priceList?: Ref | null;
  balance?: Money;
  overdue?: Money;
}

export interface DocLine {
  id: string;
  productId: string;
  quantity: string;
  unitPrice: Money;
  discountPct?: string;
  vatRate: string;
  lineNet: Money;
  lineVat: Money;
  product: { sku: string; name: string; trackBatches?: boolean };
}

export interface SalesOrder {
  id: string;
  number: string;
  status: string;
  orderDate: string;
  requestedDate: string | null;
  notes: string | null;
  subtotal: Money;
  vatTotal: Money;
  total: Money;
  customerId: string;
  warehouseId: string;
  customer: Party;
  warehouse?: WarehouseRef | null;
  createdAt: string;
  confirmedAt: string | null;
  lines: (DocLine & { deliveredQty: string; invoicedQty: string; available?: string })[];
  deliveries: { id: string; number: string; createdAt: string; lines: { quantity: string }[] }[];
  invoices: { id: string; number: string; status: string; total: Money; issueDate: string }[];
  _count?: { lines: number };
}

export interface PurchaseOrder {
  id: string;
  number: string;
  status: string;
  orderDate: string;
  expectedDate: string | null;
  notes: string | null;
  subtotal: Money;
  vatTotal: Money;
  total: Money;
  supplierId: string;
  warehouseId: string;
  supplier: Party;
  warehouse?: WarehouseRef | null;
  approvedAt: string | null;
  lines: (DocLine & { receivedQty: string })[];
  receipts: { id: string; number: string; createdAt: string; lines: { quantity: string }[] }[];
  bills: { id: string; number: string; status: string; total: Money; supplierReference: string }[];
  _count?: { lines: number };
}

export interface Invoice {
  id: string;
  number: string;
  status: string;
  issueDate: string;
  dueDate: string;
  subtotal: Money;
  vatTotal: Money;
  total: Money;
  amountPaid: Money;
  amountCredited: Money;
  balance: Money;
  overdue?: boolean;
  costTotal: Money;
  customer: Party;
  salesOrder: { id: string; number: string } | null;
  snapshot?: { seller: Record<string, string | null>; buyer: Record<string, string | null> };
  vatBreakdown?: { rate: string; taxable: Money; vat: Money }[];
  lines: (DocLine & { description: string; creditedQty: string })[];
  payments: { id: string; number: string; amount: Money; method: string; paidAt: string; reference: string | null }[];
  creditNotes: { id: string; number: string; total: Money; reason: string; issueDate: string }[];
}
export interface DocRef { id: string; number: string }
