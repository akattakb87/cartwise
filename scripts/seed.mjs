// Seeds clearly labeled EXAMPLE data so the deal finder can be demoed before real prices are entered.
// Everything here is synthetic: "Example" brand, example.com links. Add real products in /admin (or bulk import).
import pg from 'pg';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const client = new pg.Client({ connectionString: url });
await client.connect();

async function retailer(slug, name) {
  const { rows: [r] } = await client.query(
    `INSERT INTO retailers (slug, name, data_basis, is_example) VALUES ($1,$2,'Synthetic demo data',true)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [slug, name]);
  return r.id;
}
const storeA = await retailer('example-store', 'Example Store');
const storeB = await retailer('sample-mart', 'Sample Mart');

// [slug, model, configuration, category, offers: [retailerId, price, shipping|null, regular|null]]
const products = [
  ['example-vacuum-a', 'Vacuum A', 'with self-emptying dock', 'robot-vacuum', [[storeA, 42900, 0, 59900], [storeB, 41900, 1500, null]]],
  ['example-vacuum-b', 'Vacuum B', 'robot only, no dock', 'robot-vacuum', [[storeA, 27900, null, null]]],
  ['example-tv-65', 'TV 65', '65-inch, 2025 model', 'tv', [[storeA, 89999, 0, 129999], [storeB, 92999, 0, 129999]]],
  ['example-buds-pro', 'Buds Pro', 'noise cancelling, black', 'headphones', [[storeA, 14900, 499, 24900], [storeB, 15900, 0, null]]],
  ['example-laptop-14', 'Laptop 14', '16GB RAM, 512GB SSD', 'laptop', [[storeB, 69900, 0, 89900]]],
  ['example-air-fryer', 'Air Fryer XL', '6-quart, stainless', 'kitchen', [[storeA, 7999, 0, 12999], [storeB, 8499, 0, 12999]]],
];

for (const [slug, model, configuration, category, offers] of products) {
  const { rows: [p] } = await client.query(
    `INSERT INTO products (slug, brand, model, configuration, category, description, is_example)
     VALUES ($1,'Example',$2,$3,$4,'Synthetic demo product: not a real offer.',true)
     ON CONFLICT (slug) DO UPDATE SET category = EXCLUDED.category RETURNING id`, [slug, model, configuration, category]);
  for (const [rid, price, ship, reg] of offers) {
    await client.query(
      `INSERT INTO observations (product_id, retailer_id, price_cents, shipping_cents, regular_price_cents, seller,
         offer_url, observed_at, is_example, note)
       VALUES ($1,$2,$3,$4,$5,'',$6, now(), true, 'Seeded example observation')`,
      [p.id, rid, price, ship, reg, 'https://example.com/']);
  }
}
await client.end();
console.log('Example data seeded (re-running adds fresh example price checks).');
