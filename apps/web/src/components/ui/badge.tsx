import { humanize } from '@/lib/format';
import { cn } from '@/lib/cn';

type Tone = 'neutral' | 'crimson' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<Tone, string> = {
  neutral: 'bg-white/[0.05] text-zinc-300 ring-white/10',
  crimson: 'bg-crimson-500/12 text-crimson-300 ring-crimson-500/30',
  success: 'bg-success/10 text-success ring-success/25',
  warning: 'bg-warning/10 text-warning ring-warning/25',
  danger: 'bg-danger/10 text-danger ring-danger/25',
  info: 'bg-info/10 text-info ring-info/25',
};

export function Badge({
  tone = 'neutral',
  children,
  dot,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  DRAFT: 'neutral',
  OPEN: 'info',
  SENT: 'info',
  APPROVED: 'info',
  CONFIRMED: 'info',
  IN_TRANSIT: 'warning',
  PARTIALLY_RECEIVED: 'warning',
  PARTIALLY_DELIVERED: 'warning',
  PARTIALLY_PAID: 'warning',
  ISSUED: 'crimson',
  RECEIVED: 'success',
  DELIVERED: 'success',
  INVOICED: 'success',
  ACCEPTED: 'success',
  PAID: 'success',
  POSTED: 'success',
  ACTIVE: 'success',
  SENT_OK: 'success',
  PENDING: 'warning',
  FAILED: 'danger',
  REJECTED: 'danger',
  EXPIRED: 'danger',
  OVERDUE: 'danger',
  CANCELLED: 'danger',
  VOID: 'danger',
  INACTIVE: 'neutral',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={STATUS_TONE[status] ?? 'neutral'} dot>
      {humanize(status)}
    </Badge>
  );
}
