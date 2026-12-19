import dotenv from 'dotenv';

dotenv.config();

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Не задана обязательная переменная окружения ${name}`);
  }
  return value;
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Переменная ${name} должна быть положительным целым числом`);
  }
  return value;
}

export const config = {
  port: optionalNumber('PORT', 3000),
  databaseUrl: required('DATABASE_URL'),
  jwtAccessSecret: required('JWT_ACCESS_SECRET'),
  jwtRefreshSecret: required('JWT_REFRESH_SECRET'),
  accessTokenTtlSeconds: optionalNumber('ACCESS_TOKEN_TTL_SECONDS', 15 * 60),
  refreshTokenTtlSeconds: optionalNumber('REFRESH_TOKEN_TTL_SECONDS', 7 * 24 * 60 * 60),
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:3000,http://localhost:7100')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
} as const;
