import { z } from 'zod';
import { PAYMENT_METHOD, VAT_CATEGORY } from './enums';
import { ALL_PERMISSIONS } from './permissions';

/* ---------- primitives ---------- */
const decimalString = (dp: number) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => new RegExp(`^-?\\d{1,12}(\\.\\d{1,${dp}})?$`).test(v), {
      message: `Must be a number with at most ${dp} decimals`,
    });

export const zMoney = decimalString(4).refine((v) => Number(v) >= 0, 'Must be zero or more');
export const zQty = decimalString(3).refine((v) => Number(v) > 0, 'Must be more than zero');
export const zSignedQty = decimalString(3).refine((v) => Number(v) !== 0, 'Cannot be zero');
export const zPercent = decimalString(2).refine(
  (v) => Number(v) >= 0 && Number(v) <= 100,
  'Between 0 and 100',
);
export const zId = z.uuid();
export const zCode = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9._-]+$/, 'Letters, digits, dot, dash and underscore only');
const zName = z.string().trim().min(1).max(160);
const zOptText = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const zDate = z.coerce.date();
const zOptDate = z.coerce.date().optional().nullable();

/* ---------- auth & admin ---------- */
export const zPassword = z
  .string()
  .min(12, 'At least 12 characters')
  .max(128)
  .regex(/[a-z]/, 'Needs a lower-case letter')
  .regex(/[A-Z]/, 'Needs an upper-case letter')
  .regex(/\d/, 'Needs a digit');

export const LoginSchema = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(1).max(128),
});

export const UserCreateSchema = z.object({
  email: z.email().max(254).toLowerCase(),
  name: zName,
  roleId: zId,
  password: zPassword,
});
export const UserUpdateSchema = z.object({
  name: zName.optional(),
  roleId: zId.optional(),
  isActive: z.boolean().optional(),
});
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: zPassword,
});
export const RoleSchema = z.object({
  name: zName,
  description: zOptText(300),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])).max(100),
});
export const CompanySettingsSchema = z.object({
  name: zName,
  legalName: zOptText(200),
  vatNumber: z
    .string()
    .trim()
    .regex(/^OM\d{10}$/, 'Oman VATIN looks like OM1100012345')
    .optional()
    .nullable(),
  crNumber: zOptText(40),
  address: zOptText(400),
  phone: zOptText(40),
  email: z.email().optional().nullable(),
  invoiceFooter: zOptText(500),
  allowNegativeStock: z.boolean(),
  defaultPaymentTermsDays: z.coerce.number().int().min(0).max(365),
});

/* ---------- catalog ---------- */
export const CategorySchema = z.object({ name: zName, parentId: zId.optional().nullable() });
export const UnitSchema = z.object({ code: zCode, name: zName });
export const ProductSchema = z.object({
  sku: zCode,
  name: zName,
  description: zOptText(),
  barcode: zOptText(64),
  categoryId: zId.optional().nullable(),
  unitId: zId,
  costPrice: zMoney,
  salePrice: zMoney,
  vatCategory: z.enum(VAT_CATEGORY),
  reorderPoint: decimalString(3).default('0'),
  reorderQty: decimalString(3).default('0'),
  trackBatches: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export const PriceListSchema = z.object({
  name: zName,
  isDefault: z.boolean().default(false),
  items: z
    .array(z.object({ productId: zId, price: zMoney }))
    .max(5000)
    .default([]),
});

/* ---------- inventory ---------- */
export const WarehouseSchema = z.object({
  code: zCode,
  name: zName,
  address: zOptText(400),
  isActive: z.boolean().default(true),
  locations: z.array(z.object({ code: zCode, name: zOptText(80) })).max(500).default([]),
});

const stockLine = z.object({
  productId: zId,
  quantity: zQty,
  batchCode: zOptText(40),
});
export const TransferSchema = z
  .object({
    fromWarehouseId: zId,
    toWarehouseId: zId,
    note: zOptText(500),
    lines: z.array(stockLine).min(1).max(500),
  })
  .refine((t) => t.fromWarehouseId !== t.toWarehouseId, {
    message: 'Source and destination must differ',
    path: ['toWarehouseId'],
  });
export const AdjustmentSchema = z.object({
  warehouseId: zId,
  reason: z.enum(['DAMAGE', 'EXPIRY', 'THEFT', 'FOUND', 'CORRECTION', 'OPENING']),
  note: zOptText(500),
  lines: z
    .array(
      z.object({
        productId: zId,
        quantity: zSignedQty,
        unitCost: zMoney.optional(),
        batchCode: zOptText(40),
        expiryDate: zOptDate,
      }),
    )
    .min(1)
    .max(500),
});
export const StockCountCreateSchema = z.object({
  warehouseId: zId,
  note: zOptText(500),
  categoryId: zId.optional().nullable(),
});
export const StockCountEntrySchema = z.object({
  lines: z
    .array(z.object({ productId: zId, countedQty: decimalString(3) }))
    .min(1)
    .max(5000),
});

/* ---------- parties ---------- */
const party = {
  code: zCode,
  name: zName,
  email: z.email().optional().nullable().or(z.literal('').transform(() => null)),
  phone: zOptText(40),
  vatNumber: zOptText(20),
  address: zOptText(400),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  isActive: z.boolean().default(true),
};
export const SupplierSchema = z.object({ ...party });
export const CustomerSchema = z.object({
  ...party,
  creditLimit: zMoney.default('0'),
  priceListId: zId.optional().nullable(),
});

/* ---------- documents ---------- */
export const DocLineSchema = z.object({
  productId: zId,
  quantity: zQty,
  unitPrice: zMoney,
  discountPct: zPercent.default('0'),
  vatRate: zPercent.optional(),
});
export const PurchaseOrderSchema = z.object({
  supplierId: zId,
  warehouseId: zId,
  orderDate: zDate,
  expectedDate: zOptDate,
  notes: zOptText(),
  lines: z.array(DocLineSchema.omit({ discountPct: true })).min(1).max(500),
});
export const GoodsReceiptSchema = z.object({
  purchaseOrderId: zId,
  note: zOptText(500),
  lines: z
    .array(
      z.object({
        purchaseOrderLineId: zId,
        quantity: zQty,
        batchCode: zOptText(40),
        expiryDate: zOptDate,
      }),
    )
    .min(1)
    .max(500),
});
export const SupplierBillSchema = z.object({
  purchaseOrderId: zId,
  supplierReference: z.string().trim().min(1).max(60),
  issueDate: zDate,
  dueDate: zOptDate,
});
export const QuotationSchema = z.object({
  customerId: zId,
  validUntil: zDate,
  notes: zOptText(),
  lines: z.array(DocLineSchema).min(1).max(500),
});
export const SalesOrderSchema = z.object({
  customerId: zId,
  warehouseId: zId,
  orderDate: zDate,
  requestedDate: zOptDate,
  notes: zOptText(),
  lines: z.array(DocLineSchema).min(1).max(500),
});
export const DeliverySchema = z.object({
  salesOrderId: zId,
  note: zOptText(500),
  lines: z
    .array(z.object({ salesOrderLineId: zId, quantity: zQty }))
    .min(1)
    .max(500),
});
export const InvoiceFromOrderSchema = z.object({
  salesOrderId: zId,
  issueDate: zDate.optional(),
});
export const CreditNoteSchema = z.object({
  invoiceId: zId,
  reason: z.string().trim().min(3).max(300),
  restockWarehouseId: zId.optional().nullable(),
  lines: z
    .array(z.object({ invoiceLineId: zId, quantity: zQty }))
    .min(1)
    .max(500),
});
export const PaymentSchema = z
  .object({
    direction: z.enum(['IN', 'OUT']),
    invoiceId: zId.optional().nullable(),
    billId: zId.optional().nullable(),
    amount: zMoney.refine((v) => Number(v) > 0, 'Must be more than zero'),
    method: z.enum(PAYMENT_METHOD),
    paidAt: zDate,
    reference: zOptText(80),
  })
  .refine((p) => (p.direction === 'IN' ? !!p.invoiceId : !!p.billId), {
    message: 'Incoming payments need an invoice, outgoing payments need a bill',
  });

/* ---------- queries ---------- */
export const ListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().max(40).optional(),
  cursor: zId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.string().max(40).optional(),
});
export const AssistantQuestionSchema = z.object({
  question: z.string().trim().min(2).max(500),
});

export type LoginInput = z.infer<typeof LoginSchema>;
export type ProductInput = z.input<typeof ProductSchema>;
export type CustomerInput = z.input<typeof CustomerSchema>;
export type SupplierInput = z.input<typeof SupplierSchema>;
export type SalesOrderInput = z.input<typeof SalesOrderSchema>;
export type PurchaseOrderInput = z.input<typeof PurchaseOrderSchema>;
export type ListQuery = z.infer<typeof ListQuerySchema>;
