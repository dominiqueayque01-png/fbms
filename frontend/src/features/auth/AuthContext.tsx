import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { ENV } from '../../config/env';
import { apiRequest, getStoredToken, setStoredToken } from '../../lib/api-client';
import { AuthUser, ConnectionStatus } from '../../types/domain';

export interface RealtimeNotification {
  event: string;
  businessUnitCode?: string;
  entityType?: string;
  entityId?: string;
  occurredAt: string;
}

const DOMAIN_REALTIME_EVENTS = [
  'business_unit.updated',
  'sale.created',
  'sale.voided',
  'payment.recorded',
  'purchase.created',
  'inventory.updated',
  'production.updated',
  'expense.recorded',
  'cash_closing.completed',
] as const;

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  connectionStatus: ConnectionStatus;
  authorizedRooms: string[];
  reconnectVersion: number;
  liveSyncVersion: number;
  lastRealtimeEvent: RealtimeNotification | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('offline');
  const [authorizedRooms, setAuthorizedRooms] = useState<string[]>([]);
  const [reconnectVersion, setReconnectVersion] = useState(0);
  const [liveSyncVersion, setLiveSyncVersion] = useState(0);
  const [lastRealtimeEvent, setLastRealtimeEvent] = useState<RealtimeNotification | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const hadConnectedOnceRef = useRef(false);

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    hadConnectedOnceRef.current = false;
    setAuthorizedRooms([]);
    setConnectionStatus('offline');
  }, []);

  const connectSocket = useCallback(
    (token: string) => {
      disconnectSocket();
      setConnectionStatus('reconnecting');

      const socket = io(`${ENV.wsUrl}/realtime`, {
        transports: ['websocket', 'polling'],
        auth: { token },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
      });

      socket.on('connection.ready', (payload: { rooms?: string[] }) => {
        setAuthorizedRooms(payload.rooms ?? []);
        setConnectionStatus('connected');
        if (hadConnectedOnceRef.current) {
          // Trigger API refresh across subscribed views after reconnection (Plan #27)
          setReconnectVersion((v) => v + 1);
          setLiveSyncVersion((v) => v + 1);
        }
        hadConnectedOnceRef.current = true;
      });

      for (const eventName of DOMAIN_REALTIME_EVENTS) {
        socket.on(eventName, (payload: RealtimeNotification) => {
          setLastRealtimeEvent(payload);
          setLiveSyncVersion((v) => v + 1);
        });
      }

      socket.on('disconnect', () => {
        setConnectionStatus(navigator.onLine ? 'reconnecting' : 'offline');
      });

      socket.on('connect_error', () => {
        setConnectionStatus(navigator.onLine ? 'reconnecting' : 'offline');
      });

      socketRef.current = socket;
    },
    [disconnectSocket],
  );

  // Reflect browser online/offline transitions immediately
  useEffect(() => {
    const onOffline = () => setConnectionStatus('offline');
    const onOnline = () => {
      if (socketRef.current && !socketRef.current.connected) {
        setConnectionStatus('reconnecting');
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // Restore existing session on page load
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    apiRequest<AuthUser>('/auth/me')
      .then((me) => {
        setUser(me);
        connectSocket(token);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));

    return () => {
      disconnectSocket();
    };
  }, [connectSocket, disconnectSocket]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: { username, password },
        token: null,
      });
      setStoredToken(res.accessToken);
      setUser(res.user);
      connectSocket(res.accessToken);
    },
    [connectSocket],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setStoredToken(null);
    setUser(null);
    disconnectSocket();
  }, [disconnectSocket]);

  const hasPermission = useCallback(
    (permission: string) => Boolean(user?.permissions.includes(permission)),
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        connectionStatus,
        authorizedRooms,
        reconnectVersion,
        liveSyncVersion,
        lastRealtimeEvent,
        login,
        logout,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
