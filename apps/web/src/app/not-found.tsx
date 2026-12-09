'use client';

import Link from 'next/link';
import { t } from '@/lib/i18n';

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="text-center">
        <p className="text-gradient text-7xl font-semibold tracking-tight">404</p>
        <p className="mt-3 text-zinc-400">{t('This page is not in the ledger.')}</p>
        <Link href="/dashboard" className="btn-primary mt-6">{t('Back to dashboard')}</Link>
      </div>
    </div>
  );
}
