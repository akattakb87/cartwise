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
const storeC = await retailer('demo-outfitters', 'Demo Outfitters');
const storeD = await retailer('placeholder-pharmacy', 'Placeholder Pharmacy');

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
// Example editor deals, a freebie and coupons for the deals feed. All labeled is_example and point at example.com.
await client.query(`UPDATE retailers SET website_url = 'https://example.com/' WHERE slug IN ('example-store','sample-mart','demo-outfitters','placeholder-pharmacy') AND website_url IS NULL`);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
const editorDeals = [
  // [title, retailer, category, price, regular, shipping, code, freebie, hoursAgo, description]
  ['Example Throw Blanket 2-pack for $14.99 at Example Store', storeA, 'home', 1499, 2999, 'Free store pickup', null, false, 3, 'Synthetic example deal: pick up in store to get this price.'],
  ['Example Wireless Mouse for $9.99 at Sample Mart with code', storeB, 'electronics', 999, 2499, 'Free shipping', 'EXAMPLE10', false, 7, 'Synthetic example deal: price after the example code at checkout.'],
  ['Free Example Photo Print (8x10) at Sample Mart', storeB, 'freebies', 0, 399, 'Free store pickup', 'FREEPRINT', true, 2, 'Synthetic example freebie: one per account.'],
  ['Example Kids Puzzle Set for $6 at Example Store', storeA, 'toys', 600, 1500, '+ $4.99 shipping', null, false, 20, 'Synthetic example deal.'],
  ['Example Men\'s Fleece Jacket for $19.99 at Demo Outfitters', storeC, 'apparel', 1999, 5999, 'Free shipping on $35+', null, false, 1, 'Synthetic example deal: select colors only.'],
  ['Example Running Shoes for $39.99 at Demo Outfitters with code', storeC, 'apparel', 3999, 8999, 'Free shipping', 'DEMO20', false, 5, 'Synthetic example deal: price after the example code.'],
  ['Example Winter Beanie 3-pack for $9.99 at Demo Outfitters', storeC, 'apparel', 999, 2400, '+ $5.99 shipping', null, false, 30, 'Synthetic example deal.'],
  ['Example Vitamin D3 (365 ct) for $5.49 at Placeholder Pharmacy', storeD, 'health', 549, 1299, 'Free store pickup', null, false, 4, 'Synthetic example deal: clip the example in-app coupon.'],
  ['Free Example Toothpaste after Rewards at Placeholder Pharmacy', storeD, 'freebies', 0, 449, 'Free store pickup', null, true, 9, 'Synthetic example freebie: paid price returned as example store rewards.'],
  ['Example Cast Iron Skillet 12-inch for $17.99 at Sample Mart', storeB, 'kitchen', 1799, 3499, 'Free store pickup', null, false, 11, 'Synthetic example deal.'],
  ['Example Cordless Drill Kit for $49 at Example Store', storeA, 'tools', 4900, 9900, 'Free shipping', null, false, 14, 'Synthetic example deal: includes battery and charger.'],
  ['Example LED Smart Bulb 4-pack for $12.99 at Sample Mart', storeB, 'home', 1299, 3999, 'Free shipping', null, false, 16, 'Synthetic example deal.'],
  ['Example Board Game for $11.99 at Example Store', storeA, 'toys', 1199, 2999, 'Free store pickup', null, false, 26, 'Synthetic example deal.'],
  ['Free Example Mobile Game Bundle (digital)', storeB, 'freebies', 0, 999, 'Digital download', null, true, 40, 'Synthetic example freebie.'],
  ['Example 32\" HD TV for $79.99 at Sample Mart', storeB, 'tv', 7999, 12999, 'Free store pickup', null, false, 6, 'Synthetic example deal: in-store only.'],
  ['Example Wireless Earbuds for $14.99 at Example Store', storeA, 'headphones', 1499, 4999, 'Free shipping', 'EXAMPLE10', false, 8, 'Synthetic example deal: price after code.'],
];
for (const [title, rid, category, price, reg, ship, code, freebie, hoursAgo, description] of editorDeals) {
  const exists = await client.query(`SELECT 1 FROM deals WHERE title = $1 AND is_example`, [title]);
  if (exists.rowCount) continue;
  await client.query(
    `INSERT INTO deals (slug, title, description, retailer_id, category, url, price_cents, regular_price_cents, shipping_note,
       coupon_code, is_freebie, source, status, is_example, posted_at)
     VALUES ($1,$2,$3,$4,$5,'https://example.com/',$6,$7,$8,$9,$10,'editor','published',true, now() - make_interval(hours => $11))`,
    [`${slugify(title)}-${Math.random().toString(36).slice(2, 7)}`, title, description, rid, category, price, reg, ship, code, freebie, hoursAgo]);
}
const coupons = [
  [storeA, '15% off your first order', 'EXAMPLE15', 'Synthetic example coupon. Min. order $25.'],
  [storeA, 'Free shipping on orders $35+', null, 'Synthetic example offer: no code needed.'],
  [storeB, '$10 off $50', 'SAMPLE10', 'Synthetic example coupon.'],
  [storeC, '20% off full-price items', 'DEMO20', 'Synthetic example coupon. Excludes clearance.'],
  [storeC, 'Extra 40% off clearance', null, 'Synthetic example sale: no code needed.'],
  [storeD, '$5 off $25 health & wellness', 'PLACE5', 'Synthetic example coupon.'],
];
for (const [rid, title, code, description] of coupons) {
  const exists = await client.query(`SELECT 1 FROM coupons WHERE retailer_id = $1 AND title = $2 AND is_example`, [rid, title]);
  if (exists.rowCount) continue;
  await client.query(
    `INSERT INTO coupons (retailer_id, title, code, description, url, verified_at, status, is_example)
     VALUES ($1,$2,$3,$4,'https://example.com/', now(), 'published', true)`, [rid, title, code, description]);
}
await client.end();
console.log('Example data seeded (re-running adds fresh example price checks). Run price checks in /admin to auto-post price-drop deals.');
