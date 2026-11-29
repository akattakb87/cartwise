import { Pool, type QueryResultRow } from 'pg';

const g = globalThis as unknown as { __cartwisePool?: Pool };

function makePool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  return new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
}

export function pool(): Pool {
  if (!g.__cartwisePool) g.__cartwisePool = makePool();
  return g.__cartwisePool;
}

export async function q<T extends QueryResultRow = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function one<T extends QueryResultRow = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}
