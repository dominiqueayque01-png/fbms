export interface FrontendEnvConfig {
  appEnv: 'development' | 'test' | 'production';
  apiBaseUrl: string;
  wsUrl: string;
  timezone: string;
}

export function resolveFrontendEnv(raw: Record<string, string | undefined>): FrontendEnvConfig {
  const appEnv = (raw.VITE_APP_ENV || 'development') as FrontendEnvConfig['appEnv'];
  const isProd = appEnv === 'production';

  const apiBaseUrl = (
    raw.VITE_API_BASE_URL || (isProd ? '' : 'http://localhost:3000/api/v1')
  ).replace(/\/+$/, '');
  const wsUrl = (raw.VITE_WS_URL || (isProd ? '' : 'http://localhost:3000')).replace(/\/+$/, '');
  const timezone = raw.VITE_APP_TIMEZONE || 'Asia/Manila';

  if (!apiBaseUrl) {
    throw new Error('VITE_API_BASE_URL is required.');
  }
  if (!wsUrl) {
    throw new Error('VITE_WS_URL is required.');
  }

  if (isProd) {
    if (/localhost|127\.0\.0\.1/i.test(apiBaseUrl) || !apiBaseUrl.startsWith('https://')) {
      throw new Error(
        `Invalid production VITE_API_BASE_URL "${apiBaseUrl}". Must use HTTPS and cannot target localhost.`,
      );
    }
    if (/localhost|127\.0\.0\.1/i.test(wsUrl) || !wsUrl.startsWith('https://')) {
      throw new Error(
        `Invalid production VITE_WS_URL "${wsUrl}". Must use HTTPS and cannot target localhost.`,
      );
    }
  }

  return { appEnv, apiBaseUrl, wsUrl, timezone };
}

export const ENV = resolveFrontendEnv({
  VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_WS_URL: import.meta.env.VITE_WS_URL,
  VITE_APP_TIMEZONE: import.meta.env.VITE_APP_TIMEZONE,
});
