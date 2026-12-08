'use client';

import { DocForm } from '@/components/docs/doc-form';
import { useSupplierOptions } from '@/hooks/use-lookups';

export default function NewPurchaseOrderPage() {
  const suppliers = useSupplierOptions();
  return (
    <DocForm
      kind="Purchase order"
      back={{ href: '/purchase-orders', label: 'Purchase orders' }}
      path="/purchase-orders"
      detailHref={(id) => `/purchase-orders/${id}`}
      partyKey="supplierId"
      partyLabel="Supplier"
      parties={suppliers.data?.items}
      warehouse
      dates={[{ key: 'orderDate', label: 'Order date', required: true, defaultDays: 0 }, { key: 'expectedDate', label: 'Expected', defaultDays: 7 }]}
      priceOf={(p) => String(Number(p.costPrice))}
      showDiscount={false}
      invalidate={['/purchase-orders']}
      submitLabel="Save draft"
    />
  );
}
