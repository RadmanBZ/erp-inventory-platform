import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';
import { QueryProvider } from '@/providers/query';
import '@fontsource-variable/vazirmatn';
import './globals.css';
import { I18N_BOOT_SCRIPT, I18nProvider } from '@/lib/i18n';

export const metadata: Metadata = {
  title: { default: 'Rayza ERP', template: '%s · Rayza ERP' },
  description: 'Inventory, purchasing, sales and VAT invoicing for wholesale and distribution.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#070708',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: I18N_BOOT_SCRIPT }} />
      </head>
      <body>
        <QueryProvider>
          <I18nProvider>{children}</I18nProvider>
        </QueryProvider>
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{
            classNames: {
              toast: '!bg-ink-850 !border-white/10 !text-zinc-100 !rounded-xl',
              description: '!text-zinc-400',
            },
          }}
        />
      </body>
    </html>
  );
}
