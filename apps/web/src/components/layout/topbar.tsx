'use client';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Bell, ChevronRight, LogOut, Plus, Search, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/ui/logo';
import { findNav } from '@/lib/nav';
import { useSession } from '@/providers/session';
import { Avatar } from './sidebar';
import { t, tr } from '@/lib/i18n';
import { LangSwitch } from '@/components/ui/lang-switch';

const QUICK_CREATE = [
  { href: '/sales-orders/new', label: 'Sales order', permission: 'sales.write' },
  { href: '/quotations/new', label: 'Quotation', permission: 'sales.write' },
  { href: '/purchase-orders/new', label: 'Purchase order', permission: 'purchasing.write' },
  { href: '/inventory/transfers/new', label: 'Stock transfer', permission: 'inventory.write' },
  { href: '/products?new=1', label: 'Product', permission: 'catalog.write' },
] as const;

export function Topbar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const pathname = usePathname();
  const nav = findNav(pathname);
  const { user, can, logout } = useSession();
  const creatable = QUICK_CREATE.filter((q) => can(q.permission));

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/[0.05] bg-ink-950/70 px-4 backdrop-blur-xl sm:px-6">
      <Link href="/dashboard" className="lg:hidden" aria-label={t('Home')}>
        <Logo compact />
      </Link>

      <nav aria-label={t('Breadcrumb')} className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex">
        <span className="text-zinc-500">{nav ? tr(nav.section) : t('Rayza')}</span>
        <ChevronRight className='size-3.5 text-zinc-700 rtl:-scale-x-100' />
        <span className="truncate font-medium text-zinc-200">{tr(nav?.label ?? '')}</span>
      </nav>

      <div className="flex-1" />

      <button
        onClick={onOpenPalette}
        className="group flex h-9 items-center gap-2 rounded-xl bg-white/[0.03] px-3 text-sm text-zinc-500 ring-1 ring-white/[0.07] transition ring-inset hover:bg-white/[0.06] hover:text-zinc-300 sm:w-64"
        aria-label={t('Search and jump')}
      >
        <Search className="size-4" />
        <span className="hidden sm:inline">{t('Search or jump to…')}</span>
        <kbd className="ms-auto hidden rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 ring-1 ring-white/10 sm:inline">
          ⌘K
        </kbd>
      </button>

      {creatable.length > 0 && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button className="btn-primary hidden h-9 sm:inline-flex" aria-label={t('Create new')}>
              <Plus className="size-4" /> {t('New')}</button>
          </DropdownMenu.Trigger>
          <MenuContent>
            {creatable.map((q) => (
              <DropdownMenu.Item key={q.href} asChild>
                <Link href={q.href} className={menuItem}>
                  <Plus className="size-3.5 text-crimson-300" /> {tr(q.label)}
                </Link>
              </DropdownMenu.Item>
            ))}
          </MenuContent>
        </DropdownMenu.Root>
      )}

      <LangSwitch tone="dark" />

      <Link
        href="/inventory?filter=low"
        className="relative grid size-9 place-items-center rounded-xl text-zinc-400 ring-1 ring-white/[0.07] transition ring-inset hover:bg-white/5 hover:text-white"
        aria-label={t('Low stock alerts')}
      >
        <Bell className="size-4" />
        <span className="absolute top-2 end-2 size-2 rounded-full bg-crimson-400 shadow-[0_0_8px_rgba(201,58,85,.9)]" />
      </Link>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button aria-label={t('Account menu')} className="rounded-xl">
            <Avatar name={user.name} className="size-9" />
          </button>
        </DropdownMenu.Trigger>
        <MenuContent>
          <div className="px-3 py-2">
            <p className="text-sm font-medium text-white">{user.name}</p>
            <p className="text-xs text-zinc-500">{user.email}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-white/5" />
          <DropdownMenu.Item asChild>
            <Link href="/account" className={menuItem}>
              <UserRound className="size-3.5" /> {t('Account & security')}</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={logout} className={menuItem}>
            <LogOut className='size-3.5 rtl:-scale-x-100' /> {t('Sign out')}</DropdownMenu.Item>
        </MenuContent>
      </DropdownMenu.Root>
    </header>
  );
}

const menuItem =
  'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-300 outline-none data-[highlighted]:bg-white/[0.06] data-[highlighted]:text-white';

function MenuContent({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="end"
        sideOffset={8}
        className="surface z-50 min-w-52 origin-[var(--radix-dropdown-menu-content-transform-origin)] p-1.5 data-[state=open]:animate-in"
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}
