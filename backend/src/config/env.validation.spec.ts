import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('accepts a valid local development configuration', () => {
    const config = validateEnv({
      NODE_ENV: 'development',
      PORT: '3000',
      JWT_SECRET: 'dev-only-jwt-secret-change-before-staging-or-production-32chars',
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
    });

    expect(config.NODE_ENV).toBe('development');
    expect(config.CORS_ALLOWED_ORIGINS).toEqual(['http://localhost:5173']);
    expect(config.DB_SSL).toBe(false);
    expect(config.SWAGGER_ENABLED).toBe(true);
  });

  it('rejects localhost or wildcard CORS origins in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@private-db:5432/fbms_prod',
        JWT_SECRET: 'x9K!mP2$vL8#nQ5@rT1^wY4&zB7*cF0+hJ3%dN6_uS9',
        CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
      }),
    ).toThrow(/Invalid production CORS origin/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@private-db:5432/fbms_prod',
        JWT_SECRET: 'x9K!mP2$vL8#nQ5@rT1^wY4&zB7*cF0+hJ3%dN6_uS9',
        CORS_ALLOWED_ORIGINS: '*',
      }),
    ).toThrow(/Invalid production CORS origin/);
  });

  it('rejects weak or placeholder JWT secrets in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@private-db:5432/fbms_prod',
        JWT_SECRET: 'CHANGE_ME_TO_A_CRYPTOGRAPHICALLY_RANDOM_64_CHAR_SECRET',
        CORS_ALLOWED_ORIGINS: 'https://fbms.example.com',
      }),
    ).toThrow(/Production JWT_SECRET/);
  });

  it('accepts a hardened production configuration', () => {
    const config = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@private-db:5432/fbms_prod',
      JWT_SECRET: 'x9K!mP2$vL8#nQ5@rT1^wY4&zB7*cF0+hJ3%dN6_uS9',
      CORS_ALLOWED_ORIGINS: 'https://fbms.example.com',
    });

    expect(config.DB_SSL).toBe(true);
    expect(config.SWAGGER_ENABLED).toBe(false);
    expect(config.CORS_ALLOWED_ORIGINS).toEqual(['https://fbms.example.com']);
  });
});
