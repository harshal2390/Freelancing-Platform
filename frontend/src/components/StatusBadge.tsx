export type BadgeStatus = 'ok' | 'down' | 'checking' | 'unknown';

interface StatusBadgeProps {
  label: string;
  status: BadgeStatus;
  text: string;
}

const STATUS_STYLES: Record<BadgeStatus, { dot: string; pill: string }> = {
  ok: { dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  down: { dot: 'bg-red-500', pill: 'bg-red-50 text-red-700 ring-red-200' },
  checking: {
    dot: 'bg-amber-400 animate-pulse',
    pill: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  unknown: { dot: 'bg-slate-400', pill: 'bg-slate-50 text-slate-600 ring-slate-200' },
};

/** One row of the status page: a label on the left and a coloured status pill on the right. */
export function StatusBadge({ label, status, text }: StatusBadgeProps) {
  const styles = STATUS_STYLES[status];

  return (
    <div className="flex items-center justify-between py-3">
      <span className="font-medium text-slate-700">{label}</span>
      <span
        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm ring-1 ring-inset ${styles.pill}`}
      >
        <span className={`h-2 w-2 rounded-full ${styles.dot}`} aria-hidden="true" />
        {text}
      </span>
    </div>
  );
}
