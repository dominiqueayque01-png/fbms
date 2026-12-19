import { APP_TIMEZONE } from '../common/constants/domain.constants';

export interface ValidatedEnvConfig {
  NODE_ENV: 'development' | 'test' | 'production';
  APP_ENV: 'development' | 'test' | 'production';
  PORT: number;
  APP_TIMEZONE: string;
  DATABASE_URL?: string;
  DB_HOST: string;
  DB_PORT: number;
  DB_USERNAME: string;
  DB_PASSWORD: string;
  DB_NAME: string;
  DB_SSL: boolean;
  DB_SSL_REJECT_UNAUTHORIZED: boolean;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  CORS_ALLOWED_ORIGINS: string[];
  THROTTLE_TTL_MS: number;
  THROTTLE_LIMIT: number;
  AUTH_THROTTLE_LIMIT: number;
  SWAGGER_ENABLED: boolean;
}

function parseBool(value: unknown, defaultValue: boolean): boolean {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  return String(value).toLowerCase() === 'true';
}

function parsePositiveInt(value: unknown, fallback: number, name: string): number {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer.`);
  }
  return parsed;
}

export function validateEnv(raw: Record<string, unknown>): ValidatedEnvConfig {
  const nodeEnvRaw = String(raw.NODE_ENV || 'development');
  if (!['development', 'test', 'production'].includes(nodeEnvRaw)) {
    throw new Error(`NODE_ENV must be one of development, test, production. Got "${nodeEnvRaw}".`);
  }
  const NODE_ENV = nodeEnvRaw as ValidatedEnvConfig['NODE_ENV'];
  const APP_ENV = String(raw.APP_ENV || NODE_ENV) as ValidatedEnvConfig['APP_ENV'];
  const isProd = NODE_ENV === 'production';

  const PORT = parsePositiveInt(raw.PORT, 3000, 'PORT');
  const APP_TIMEZONE_VAL = String(raw.APP_TIMEZONE || APP_TIMEZONE);

  const DATABASE_URL = raw.DATABASE_URL ? String(raw.DATABASE_URL).trim() : undefined;
  const DB_HOST = String(raw.DB_HOST || '127.0.0.1');
  const DB_PORT = parsePositiveInt(raw.DB_PORT, 5432, 'DB_PORT');
  const DB_USERNAME = String(raw.DB_USERNAME || 'fbms_dev');
  const DB_PASSWORD = String(raw.DB_PASSWORD || 'fbms_dev_local_only');
  const DB_NAME = String(raw.DB_NAME || 'fbms_dev');
  const DB_SSL = parseBool(raw.DB_SSL, isProd);
  const DB_SSL_REJECT_UNAUTHORIZED = parseBool(raw.DB_SSL_REJECT_UNAUTHORIZED, isProd);

  const JWT_SECRET = String(raw.JWT_SECRET || '');
  if (!JWT_SECRET || JWT_SECRET.length < 24) {
    throw new Error('JWT_SECRET must be set and at least 24 characters long.');
  }

  if (isProd) {
    if (JWT_SECRET.length < 32 || /change_me|dev-only|secret/i.test(JWT_SECRET)) {
      throw new Error(
        'Production JWT_SECRET must be at least 32 characters and must not use placeholder or dev values.',
      );
    }
    if (!DATABASE_URL && (!raw.DB_HOST || !raw.DB_USERNAME || !raw.DB_PASSWORD || !raw.DB_NAME)) {
      throw new Error(
        'Production requires DATABASE_URL or explicit DB_HOST, DB_USERNAME, DB_PASSWORD, and DB_NAME.',
      );
    }
  }

  const JWT_EXPIRES_IN = String(raw.JWT_EXPIRES_IN || '8h');

  const corsRaw = String(raw.CORS_ALLOWED_ORIGINS || (isProd ? '' : 'http://localhost:5173'));
  const CORS_ALLOWED_ORIGINS = corsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (isProd) {
    if (CORS_ALLOWED_ORIGINS.length === 0) {
      throw new Error('Production requires explicit CORS_ALLOWED_ORIGINS.');
    }
    for (const origin of CORS_ALLOWED_ORIGINS) {
      if (
        origin === '*' ||
        /localhost|127\.0\.0\.1/i.test(origin) ||
        !origin.startsWith('https://')
      ) {
        throw new Error(
          `Invalid production CORS origin "${origin}". Production origins must use HTTPS and must not be "*" or localhost.`,
        );
      }
    }
  }

  return {
    NODE_ENV,
    APP_ENV,
    PORT,
    APP_TIMEZONE: APP_TIMEZONE_VAL,
    DATABASE_URL,
    DB_HOST,
    DB_PORT,
    DB_USERNAME,
    DB_PASSWORD,
    DB_NAME,
    DB_SSL,
    DB_SSL_REJECT_UNAUTHORIZED,
    JWT_SECRET,
    JWT_EXPIRES_IN,
    CORS_ALLOWED_ORIGINS,
    THROTTLE_TTL_MS: parsePositiveInt(raw.THROTTLE_TTL_MS, 60000, 'THROTTLE_TTL_MS'),
    THROTTLE_LIMIT: parsePositiveInt(raw.THROTTLE_LIMIT, 120, 'THROTTLE_LIMIT'),
    AUTH_THROTTLE_LIMIT: parsePositiveInt(raw.AUTH_THROTTLE_LIMIT, 10, 'AUTH_THROTTLE_LIMIT'),
    SWAGGER_ENABLED: parseBool(raw.SWAGGER_ENABLED, !isProd),
  };
}
