import { readFile } from 'node:fs/promises';
import pg from 'pg';

// Neon (Vercel Marketplace) sets DATABASE_URL; Vercel Postgres-style setups set POSTGRES_URL.
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  if (process.env.VERCEL) {
    console.warn('\n⚠  No database connected (DATABASE_URL is not set). Skipping migration.\n' +
      '   Add Neon under the project\'s Storage tab, then redeploy. The site will not work until then.\n');
    process.exit(0);
  }
  console.error('DATABASE_URL is not set. Put it in .env.local or your shell.');
  process.exit(1);
}
const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(sql);
await client.end();
console.log('Schema applied.');
