export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export function ConnectionStatusBadge({ status }: { status: ConnectionStatus }) {
  const dotClass =
    status === 'connected'
      ? 'bg-emerald-600'
      : status === 'reconnecting'
        ? 'bg-amber-500'
        : 'bg-rose-600';

  const label =
    status === 'connected'
      ? 'Live Connected'
      : status === 'reconnecting'
        ? 'Reconnecting'
        : 'Offline';

  return (
    <span
      data-testid="connection-status"
      className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted"
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
