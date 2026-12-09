'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { DocForm } from '@/components/docs/doc-form';
import { useCustomerOptions } from '@/hooks/use-lookups';
import { t } from '@/lib/i18n';

function Form() {
  const customers = useCustomerOptions();
  const customerId = useSearchParams().get('customer') ?? undefined;
  return (
    <DocForm
      kind="Sales order"
      back={{ href: '/sales-orders', label: t('Sales orders') }}
      path="/sales-orders"
      detailHref={(id) => `/sales-orders/${id}`}
      partyKey="customerId"
      partyLabel="Customer"
      parties={customers.data?.items}
      initialPartyId={customerId}
      warehouse
      dates={[{ key: 'orderDate', label: t('Order date'), required: true, defaultDays: 0 }, { key: 'requestedDate', label: t('Requested by'), defaultDays: 3 }]}
      customerPricing
      invalidate={['/sales-orders']}
      submitLabel={t('Save draft')}
    />
  );
}

export default function NewSalesOrderPage() {
  return <Suspense><Form /></Suspense>;
}
