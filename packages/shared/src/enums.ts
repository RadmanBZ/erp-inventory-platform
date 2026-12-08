export const PURCHASE_ORDER_STATUS = [
  'DRAFT',
  'APPROVED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
] as const;
export const SALES_ORDER_STATUS = [
  'DRAFT',
  'CONFIRMED',
  'PARTIALLY_DELIVERED',
  'DELIVERED',
  'INVOICED',
  'CANCELLED',
] as const;
export const QUOTATION_STATUS = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as const;
export const INVOICE_STATUS = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID'] as const;
export const BILL_STATUS = ['OPEN', 'PARTIALLY_PAID', 'PAID', 'VOID'] as const;
export const TRANSFER_STATUS = ['DRAFT', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'] as const;
export const COUNT_STATUS = ['OPEN', 'POSTED', 'CANCELLED'] as const;
export const MOVEMENT_TYPE = [
  'RECEIPT',
  'SHIPMENT',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'ADJUSTMENT',
  'COUNT',
  'RETURN_IN',
  'OPENING',
] as const;
export const PAYMENT_METHOD = ['CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE'] as const;
export const PAYMENT_DIRECTION = ['IN', 'OUT'] as const;
export const VAT_CATEGORY = ['standard', 'zero', 'exempt'] as const;

export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUS)[number];
export type SalesOrderStatus = (typeof SALES_ORDER_STATUS)[number];
export type QuotationStatus = (typeof QUOTATION_STATUS)[number];
export type InvoiceStatus = (typeof INVOICE_STATUS)[number];
export type BillStatus = (typeof BILL_STATUS)[number];
export type TransferStatus = (typeof TRANSFER_STATUS)[number];
export type CountStatus = (typeof COUNT_STATUS)[number];
export type MovementType = (typeof MOVEMENT_TYPE)[number];
export type PaymentMethod = (typeof PAYMENT_METHOD)[number];
export type PaymentDirection = (typeof PAYMENT_DIRECTION)[number];

/** Allowed status transitions. The API rejects anything not listed here. */
export const SALES_ORDER_TRANSITIONS: Record<SalesOrderStatus, SalesOrderStatus[]> = {
  DRAFT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED'],
  PARTIALLY_DELIVERED: ['DELIVERED'],
  DELIVERED: ['INVOICED'],
  INVOICED: [],
  CANCELLED: [],
};

export const PURCHASE_ORDER_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  DRAFT: ['APPROVED', 'CANCELLED'],
  APPROVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  PARTIALLY_RECEIVED: ['RECEIVED'],
  RECEIVED: [],
  CANCELLED: [],
};

export function canTransition<S extends string>(
  table: Record<S, S[]>,
  from: S,
  to: S,
): boolean {
  return table[from]?.includes(to) ?? false;
}
