import { cn } from '@/lib/cn';

export function Card({
  className,
  children,
  hero,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { hero?: boolean }) {
  return (
    <div className={cn('surface', hero && 'surface-hero', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="min-w-0">
        <h3 className="truncate text-sm font-semibold text-zinc-100">{title}</h3>
        {subtitle && <p className="mt-0.5 truncate text-xs text-zinc-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
