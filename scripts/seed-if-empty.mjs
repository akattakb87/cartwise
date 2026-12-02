// Runs during the Vercel build. If the site has no deals and no products at all (a brand-new database), it loads the
// clearly labeled example data from seed.mjs so the site isn't blank. It never runs once real content exists.
// Turn it off with SEED_EXAMPLES=0.
import pg from 'pg';
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url || process.env.SEED_EXAMPLES === '0') process.exit(0);
const c = new pg.Client({ connectionString: url });
await c.connect();
const { rows: [r] } = await c.query(`SELECT (SELECT count(*) FROM deals)::int AS deals, (SELECT count(*) FROM products)::int AS products`);
await c.end();
if (r.deals === 0 && r.products === 0) {
  await import('./seed.mjs');
} else console.log('Database has content; skipping example data.');
