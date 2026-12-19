import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { ConnectionStatus } from '../types/domain';

interface Props {
  status: ConnectionStatus;
}

export function ConnectionStatusBadge({ status }: Props) {
  if (status === 'connected') {
    return (
      <span
        data-testid="connection-status"
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20"
      >
        <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
        Live Connected
      </span>
    );
  }

  if (status === 'reconnecting') {
    return (
      <span
        data-testid="connection-status"
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20"
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Reconnecting…
      </span>
    );
  }

  return (
    <span
      data-testid="connection-status"
      className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-600/20"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      Offline
    </span>
  );
}
