'use client';

import { useEffect, useState } from 'react';
import { CommandPalette } from './command-palette';
import { DemoBanner } from './demo-banner';
import { MobileNav } from './mobile-nav';
import { RouteProgress } from './route-progress';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

const COLLAPSE_KEY = 'rayza.sidebar.collapsed';

export function AppShell({ children }: { children: React.ReactNode }) {
  // The shell only renders client-side (after the session loads), so reading storage here is safe.
  const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && localStorage.getItem(COLLAPSE_KEY) === '1');
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });

  return (
    <div className="relative flex min-h-dvh">
      <RouteProgress />
      {/* ambient gradient field behind every page */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-[30%] left-[20%] size-[70vmax] animate-float rounded-full opacity-[0.55] blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(122,22,41,.32), transparent 62%)' }}
        />
        <div
          className="absolute -right-[20%] -bottom-[40%] size-[60vmax] rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(217,130,74,.08), transparent 60%)' }}
        />
      </div>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <Topbar onOpenPalette={() => setPalette(true)} />
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>
      <MobileNav />
      <CommandPalette open={palette} onOpenChange={setPalette} />
    </div>
  );
}
