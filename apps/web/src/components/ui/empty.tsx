import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

export function Empty({
  icon: Icon = Inbox,
  title,
  hint,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="relative mb-4">
        <div className="absolute inset-0 rounded-2xl bg-crimson-500/30 blur-xl" />
        <div className="relative grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-ink-700 to-ink-850 ring-1 ring-white/10">
          <Icon className="size-5 text-crimson-300" />
        </div>
      </div>
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-xs text-zinc-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
