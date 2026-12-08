import { AppShell } from '@/components/layout/app-shell';
import { Splash } from '@/components/ui/splash';
import { SessionProvider } from '@/providers/session';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider fallback={<Splash />}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
