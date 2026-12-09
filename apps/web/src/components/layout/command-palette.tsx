'use client';
import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { CornerDownLeft, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ALL_NAV_ITEMS } from '@/lib/nav';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const { can } = useSession();
  const items = ALL_NAV_ITEMS.filter((i) => can(i.permission));
  const sections = [...new Set(items.map((i) => i.section))];

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="surface fixed top-[12vh] left-1/2 z-50 w-[min(640px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden"
        >
          <Dialog.Title className="sr-only">{t('Command palette')}</Dialog.Title>
          <Command loop className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-[0.14em] [&_[cmdk-group-heading]]:text-zinc-600 [&_[cmdk-group-heading]]:uppercase">
            <div className="flex items-center gap-3 border-b border-white/5 px-4">
              <Search className="size-4 text-crimson-300" />
              <Command.Input
                autoFocus
                placeholder={t('Jump to a module or action…')}
                className="h-14 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-zinc-600"
              />
              <kbd className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">ESC</kbd>
            </div>
            <Command.List className="max-h-[55vh] overflow-y-auto p-2">
              <Command.Empty className="py-10 text-center text-sm text-zinc-500">{t('No matches.')}</Command.Empty>
              {sections.map((s) => (
                <Command.Group key={s} heading={s}>
                  {items
                    .filter((i) => i.section === s)
                    .map((i) => (
                      <Command.Item
                        key={i.href}
                        value={`${tr(i.label)} ${i.label} ${tr(i.section)} ${i.keywords ?? ''}`}
                        onSelect={() => go(i.href)}
                        className="group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 data-[selected=true]:bg-gradient-to-r data-[selected=true]:from-crimson-600/25 data-[selected=true]:to-transparent data-[selected=true]:text-white"
                      >
                        <span className="grid size-8 place-items-center rounded-lg bg-white/[0.04] ring-1 ring-white/[0.06] group-data-[selected=true]:ring-crimson-500/40">
                          <i.icon className="size-4 text-zinc-400 group-data-[selected=true]:text-crimson-300" />
                        </span>
                        {tr(i.label)}
                        <CornerDownLeft className="ms-auto size-3.5 opacity-0 group-data-[selected=true]:opacity-60" />
                      </Command.Item>
                    ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
