import { Pool } from 'pg';

export const databaseUrl =
  process.env['DATABASE_URL']?.trim() ||
  process.env['SOURCE_DATABASE_URL']?.trim() ||
  undefined;

const useSsl =
  Boolean(databaseUrl) &&
  !/localhost|127\.0\.0\.1/i.test(databaseUrl!) &&
  !/sslmode=disable/i.test(databaseUrl!);

export const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: 10000,
    })
  : null;

pool?.on('error', (err) => {
  console.error('[humograph-db] Erreur sur un client idle du pool Postgres :', err.message);
});

export function isDatabaseConfigured(): boolean {
  return pool !== null;
}
