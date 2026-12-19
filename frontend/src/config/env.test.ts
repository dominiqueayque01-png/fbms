import { describe, expect, it } from 'vitest';
import { resolveFrontendEnv } from './env';

describe('resolveFrontendEnv', () => {
  it('defaults safely in local development', () => {
    const env = resolveFrontendEnv({ VITE_APP_ENV: 'development' });
    expect(env.apiBaseUrl).toBe('http://localhost:3000/api/v1');
    expect(env.wsUrl).toBe('http://localhost:3000');
    expect(env.timezone).toBe('Asia/Manila');
  });

  it('rejects localhost URLs in production', () => {
    expect(() =>
      resolveFrontendEnv({
        VITE_APP_ENV: 'production',
        VITE_API_BASE_URL: 'http://localhost:3000/api/v1',
        VITE_WS_URL: 'https://api.example.com',
      }),
    ).toThrow(/Invalid production VITE_API_BASE_URL/);
  });

  it('accepts HTTPS URLs in production', () => {
    const env = resolveFrontendEnv({
      VITE_APP_ENV: 'production',
      VITE_API_BASE_URL: 'https://api.example.com/api/v1/',
      VITE_WS_URL: 'https://api.example.com/',
    });
    expect(env.apiBaseUrl).toBe('https://api.example.com/api/v1');
    expect(env.wsUrl).toBe('https://api.example.com');
  });
});
