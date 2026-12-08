'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { DocForm } from '@/components/docs/doc-form';
import { useCustomerOptions } from '@/hooks/use-lookups';

function Form() {
  const customers = useCustomerOptions();
  const customerId = useSearchParams().get('customer') ?? undefined;
  return (
    <DocForm
      kind="Sales order"
      back={{ href: '/sales-orders', label: 'Sales orders' }}
      path="/sales-orders"
      detailHref={(id) => `/sales-orders/${id}`}
      partyKey="customerId"
      partyLabel="Customer"
      parties={customers.data?.items}
      initialPartyId={customerId}
      warehouse
      dates={[{ key: 'orderDate', label: 'Order date', required: true, defaultDays: 0 }, { key: 'requestedDate', label: 'Requested by', defaultDays: 3 }]}
      customerPricing
      invalidate={['/sales-orders']}
      submitLabel="Save draft"
    />
  );
}

export default function NewSalesOrderPage() {
  return <Suspense><Form /></Suspense>;
}
