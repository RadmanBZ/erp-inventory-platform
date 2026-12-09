'use client';
import * as Dialog from '@radix-ui/react-dialog';
import { Boxes, ClipboardList, Gauge, LayoutGrid, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { findNav, NAV } from '@/lib/nav';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

const TABS = [
  { href: '/dashboard', label: 'Home', icon: Gauge },
  { href: '/inventory', label: 'Stock', icon: Boxes },
  { href: '/sales-orders', label: 'Orders', icon: ClipboardList },
  { href: '/assistant', label: 'Ask AI', icon: Sparkles },
];

/** Bottom tab bar for phones, plus a full-screen module launcher. */
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { can } = useSession();
  const active = findNav(pathname)?.href;

  return (
    <>
      <nav
        aria-label={t('Primary')}
        className="fixed inset-x-3 bottom-3 z-40 flex h-16 items-center justify-around rounded-2xl border border-white/[0.07] bg-ink-900/85 px-1 shadow-[0_20px_50px_-10px_rgba(0,0,0,.9)] backdrop-blur-xl lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {TABS.map((tx) => {
          const isActive = active === tx.href;
          return (
            <Link
              key={tx.href}
              href={tx.href}
              className="relative flex w-16 flex-col items-center gap-1 py-2"
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && (
                <motion.span
                  layoutId="tab-active"
                  className="absolute inset-x-2 inset-y-1 rounded-xl bg-gradient-to-b from-crimson-500/30 to-crimson-800/10 ring-1 ring-crimson-500/30"
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                />
              )}
              <tx.icon className={cn('relative size-5', isActive ? 'text-crimson-200' : 'text-zinc-500')} />
              <span className={cn('relative text-[10px] font-medium', isActive ? 'text-white' : 'text-zinc-500')}>
                {tr(tx.label)}
              </span>
            </Link>
          );
        })}
        <button
          onClick={() => setOpen(true)}
          className="flex w-16 flex-col items-center gap-1 py-2 text-zinc-500"
          aria-label={t('All modules')}
        >
          <LayoutGrid className="size-5" />
          <span className="text-[10px] font-medium">{t('Menu')}</span>
        </button>
      </nav>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <AnimatePresence>
          {open && (
            <Dialog.Portal forceMount>
              <Dialog.Content forceMount asChild aria-describedby={undefined}>
                <motion.div
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 40 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 34 }}
                  className="fixed inset-0 z-50 overflow-y-auto bg-ink-950/95 px-4 pt-5 pb-28 backdrop-blur-2xl lg:hidden"
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 h-72"
                    style={{ background: 'radial-gradient(80% 60% at 50% 0%, rgba(173,37,64,.28), transparent 70%)' }}
                  />
                  <div className="relative mb-6 flex items-center justify-between">
                    <Dialog.Title className="text-xl font-semibold text-white">{t('All modules')}</Dialog.Title>
                    <Dialog.Close className="grid size-10 place-items-center rounded-xl bg-white/5 text-zinc-300" aria-label={t('Close')}>
                      <X className="size-5" />
                    </Dialog.Close>
                  </div>
                  <div className="relative space-y-6">
                    {NAV.map((section, si) => {
                      const items = section.items.filter((i) => can(i.permission));
                      if (!items.length) return null;
                      return (
                        <motion.section
                          key={section.id}
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.04 * si, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <h3 className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">
                            {tr(section.label)}
                          </h3>
                          <div className="grid grid-cols-3 gap-2">
                            {items.map((i) => (
                              <Link
                                key={i.href}
                                href={i.href}
                                onClick={() => setOpen(false)}
                                className={cn(
                                  'surface flex flex-col items-center gap-2 px-2 py-3.5 text-center',
                                  active === i.href && 'surface-hero',
                                )}
                              >
                                <i.icon className="size-5 text-crimson-300" />
                                <span className="text-[11px] leading-tight font-medium text-zinc-200">{tr(i.label)}</span>
                              </Link>
                            ))}
                          </div>
                        </motion.section>
                      );
                    })}
                  </div>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>
    </>
  );
}
