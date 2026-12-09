'use client';
import { ChevronsLeft, LogOut } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/cn';
import { findNav, NAV } from '@/lib/nav';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

export function Sidebar({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const { can, user, logout } = useSession();
  const active = findNav(pathname)?.href;

  return (
    <motion.aside
      animate={{ width: collapsed ? 80 : 268 }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}
      className="sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-white/[0.05] bg-ink-950/80 lg:flex"
    >
      {/* crimson wash behind the logo */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-70"
        style={{
          background: 'radial-gradient(90% 70% at 10% 0%, rgba(173,37,64,.22), transparent 70%)',
        }}
      />
      <div className="relative flex h-16 items-center justify-between px-5">
        <Link href="/dashboard" aria-label={t('Rayza home')}>
          <Logo compact={collapsed} />
        </Link>
        {!collapsed && (
          <button
            onClick={onToggle}
            className="grid size-7 place-items-center rounded-lg text-zinc-500 transition hover:bg-white/5 hover:text-white"
            aria-label={t('Collapse sidebar')}
          >
            <ChevronsLeft className='size-4 rtl:-scale-x-100' />
          </button>
        )}
      </div>

      <nav className="relative flex-1 space-y-5 overflow-y-auto px-3 pt-2 pb-6" aria-label={t('Main')}>
        {collapsed && (
          <button
            onClick={onToggle}
            className="mx-auto mb-2 grid size-9 place-items-center rounded-lg text-zinc-500 hover:bg-white/5 hover:text-white"
            aria-label={t('Expand sidebar')}
          >
            <ChevronsLeft className='size-4 rotate-180 rtl:-scale-x-100' />
          </button>
        )}
        {NAV.map((section) => {
          const items = section.items.filter((i) => can(i.permission));
          if (!items.length) return null;
          return (
            <div key={section.id}>
              {!collapsed && (
                <p className="mb-1.5 px-3 text-[10.5px] font-semibold tracking-[0.14em] text-zinc-600 uppercase">
                  {tr(section.label)}
                </p>
              )}
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const isActive = active === item.href;
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={collapsed ? tr(item.label) : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'group relative flex h-9 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors',
                          collapsed && 'justify-center px-0',
                          isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100',
                        )}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="nav-active"
                            className="absolute inset-0 rounded-xl bg-gradient-to-r from-crimson-600/35 via-crimson-700/15 to-transparent ring-1 ring-crimson-500/25 ring-inset"
                            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                          >
                            <span className="absolute top-1/2 -start-3 h-5 w-[3px] -translate-y-1/2 rounded-e-full bg-crimson-400 shadow-[0_0_12px_2px_rgba(201,58,85,.6)]" />
                          </motion.span>
                        )}
                        {!isActive && (
                          <span className="absolute inset-0 rounded-xl bg-white/[0.035] opacity-0 transition-opacity group-hover:opacity-100" />
                        )}
                        <Icon
                          className={cn(
                            'relative size-[17px] shrink-0 transition-colors',
                            isActive ? 'text-crimson-300' : 'text-zinc-500 group-hover:text-zinc-300',
                          )}
                        />
                        {!collapsed && <span className="relative truncate">{tr(item.label)}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="relative border-t border-white/[0.05] p-3">
        <div className={cn('flex items-center gap-3 rounded-xl p-2', collapsed && 'justify-center')}>
          <Avatar name={user.name} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-zinc-100">{user.name}</p>
              <p className="truncate text-[11px] text-zinc-500">{tr(user.role.name)}</p>
            </div>
          )}
          {!collapsed && (
            <button
              onClick={logout}
              className="grid size-8 place-items-center rounded-lg text-zinc-500 transition hover:bg-white/5 hover:text-crimson-300"
              aria-label={t('Sign out')}
            >
              <LogOut className='size-4 rtl:-scale-x-100' />
            </button>
          )}
        </div>
      </div>
    </motion.aside>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-crimson-500 to-crimson-900 text-xs font-semibold text-white ring-1 ring-white/15',
        className,
      )}
    >
      {initials}
    </span>
  );
}
