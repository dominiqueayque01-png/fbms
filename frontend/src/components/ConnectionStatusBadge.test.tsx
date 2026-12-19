import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConnectionStatusBadge } from './ConnectionStatusBadge';

describe('ConnectionStatusBadge', () => {
  it('displays Live Connected when connected', () => {
    render(<ConnectionStatusBadge status="connected" />);
    expect(screen.getByTestId('connection-status')).toHaveTextContent('Live Connected');
  });

  it('displays Reconnecting when reconnecting', () => {
    render(<ConnectionStatusBadge status="reconnecting" />);
    expect(screen.getByTestId('connection-status')).toHaveTextContent('Reconnecting');
  });

  it('displays Offline when offline (Plan #26 visibility foundation)', () => {
    render(<ConnectionStatusBadge status="offline" />);
    expect(screen.getByTestId('connection-status')).toHaveTextContent('Offline');
  });
});
