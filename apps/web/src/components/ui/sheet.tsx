'use client';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { isRtl, t } from '@/lib/i18n';

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return mobile;
}

/** Side panel on desktop, bottom sheet on phones. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const mobile = useIsMobile();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                initial={mobile ? { y: '100%' } : { x: isRtl() ? '-100%' : '100%' }}
                animate={mobile ? { y: 0 } : { x: 0 }}
                exit={mobile ? { y: '100%' } : { x: isRtl() ? '-100%' : '100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 40 }}
                className={cn(
                  'fixed z-50 flex flex-col border-white/[0.07] bg-ink-900 shadow-[0_0_80px_-10px_rgba(0,0,0,.9)]',
                  mobile
                    ? 'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl border-t'
                    : cn('inset-y-0 end-0 w-full border-s', wide ? 'max-w-3xl' : 'max-w-lg'),
                )}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 h-40"
                  style={{ background: 'radial-gradient(70% 100% at 20% 0%, rgba(173,37,64,.18), transparent 70%)' }}
                />
                {mobile && <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/15" />}
                <div className="relative flex items-start justify-between gap-4 px-6 pt-5 pb-4">
                  <div>
                    <Dialog.Title className="text-lg font-semibold text-white">{title}</Dialog.Title>
                    {description && <p className="mt-0.5 text-sm text-zinc-500">{description}</p>}
                  </div>
                  <Dialog.Close className="grid size-8 place-items-center rounded-lg text-zinc-500 hover:bg-white/5 hover:text-white" aria-label={t('Close')}>
                    <X className="size-4" />
                  </Dialog.Close>
                </div>
                <div className="relative flex-1 overflow-y-auto px-6 pb-6">{children}</div>
                {footer && (
                  <div
                    className="relative flex items-center justify-end gap-2 border-t border-white/[0.06] bg-ink-900/90 px-6 py-4"
                    style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
                  >
                    {footer}
                  </div>
                )}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** Small centred confirmation for state changes that matter (post, void, cancel). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  busy,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="surface fixed top-1/2 left-1/2 z-50 w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 p-6"
        >
          <Dialog.Title className="text-base font-semibold text-white">{title}</Dialog.Title>
          {body && <div className="mt-2 text-sm text-zinc-400">{body}</div>}
          {children}
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close className="btn-ghost">{t('Cancel')}</Dialog.Close>
            <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
              {confirmLabel ?? t('Confirm')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
