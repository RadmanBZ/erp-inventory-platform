import type { FieldDef } from './crud-sheet';

export const PARTY_FIELDS: FieldDef[] = [
  { name: 'code', label: 'Code' },
  { name: 'name', label: 'Name' },
  { name: 'email', label: 'Email', type: 'email', nullable: true },
  { name: 'phone', label: 'Phone' },
  { name: 'vatNumber', label: 'VAT number (VATIN)', placeholder: 'OM1100012345' },
  { name: 'paymentTermsDays', label: 'Payment terms (days)', type: 'number' },
  { name: 'address', label: 'Address', type: 'textarea' },
];
