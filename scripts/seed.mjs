// Seeds clearly labeled EXAMPLE data so the full journey can be demoed
// before a real price source is connected. Everything here is synthetic.
// Add the real products and retailers for your pilot in /admin.
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const { rows: [retailer] } = await client.query(
  `INSERT INTO retailers (slug, name, data_basis, is_example)
   VALUES ('example-store', 'Example Store', 'Synthetic demo data', true)
   ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`);

const products = [
  ['example-vacuum-a', 'Example', 'Vacuum A', 'with self-emptying dock',
   'Synthetic demo product for walking through the CartWise journey.', 42900, 0],
  ['example-vacuum-b', 'Example', 'Vacuum B', 'robot only, no dock',
   'Synthetic demo product. Shipping on its example listing is unknown, so it never alerts.', 27900, null],
];

for (const [slug, brand, model, configuration, description, price, shipping] of products) {
  const { rows: [p] } = await client.query(
    `INSERT INTO products (slug, brand, model, configuration, description, is_example)
     VALUES ($1,$2,$3,$4,$5,true)
     ON CONFLICT (slug) DO UPDATE SET description = EXCLUDED.description RETURNING id`,
    [slug, brand, model, configuration, description]);
  const { rowCount } = await client.query('SELECT 1 FROM observations WHERE product_id=$1', [p.id]);
  if (!rowCount) {
    await client.query(
      `INSERT INTO observations (product_id, retailer_id, price_cents, shipping_cents, seller,
         offer_url, observed_at, is_example, note)
       VALUES ($1,$2,$3,$4,'Example Store',$5, now(), true, 'Seeded example observation')`,
      [p.id, retailer.id, price, shipping, 'https://example.com/']);
  }
}
await client.end();
console.log('Example data seeded.');
