import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="text-base-content/70">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center text-base-content/60">
      <Inbox className="size-10" />
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm">{hint}</p>}
    </div>
  );
}

export function StatCard({
  title,
  value,
  desc,
  tone,
}: {
  title: string;
  value: ReactNode;
  desc?: string;
  tone?: 'error' | 'warning' | 'success';
}) {
  const color = tone
    ? { error: 'text-error', warning: 'text-warning', success: 'text-success' }[tone]
    : '';
  return (
    <div className="stat rounded-box bg-base-100 shadow">
      <div className="stat-title">{title}</div>
      <div className={`stat-value text-3xl ${color}`}>{value}</div>
      {desc && <div className="stat-desc">{desc}</div>}
    </div>
  );
}

export function ErrorAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="alert alert-error alert-soft">
      <span>{message}</span>
    </div>
  );
}
