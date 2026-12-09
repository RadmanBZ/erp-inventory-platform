'use client';
import { DocForm } from '@/components/docs/doc-form';
import { useCustomerOptions } from '@/hooks/use-lookups';
import { t } from '@/lib/i18n';

export default function NewQuotationPage() {
  const customers = useCustomerOptions();
  return (
    <DocForm
      kind="Quotation"
      back={{ href: '/quotations', label: t('Quotations') }}
      path="/quotations"
      detailHref={(id) => `/quotations/${id}`}
      partyKey="customerId"
      partyLabel="Customer"
      parties={customers.data?.items}
      dates={[{ key: 'validUntil', label: t('Valid until'), required: true, defaultDays: 14 }]}
      customerPricing
      invalidate={['/quotations']}
      submitLabel={t('Save quotation')}
    />
  );
}
