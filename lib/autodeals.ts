// Auto-posted deals: created from verified price checks, never from guesses.
// A product gets an auto deal when its best trusted offer is at least AUTO_DEAL_MIN_PCT below the
// retailer's own listed regular price. The deal is updated as prices move and expired when it no longer qualifies.
import { q } from './db';
import { getDeals } from './deals';
import { formatCents } from './rules';
import { dealSlug } from './feed';

export const autoDealMinPct = () => Number(process.env.AUTO_DEAL_MIN_PCT || 15);

export async function refreshAutoDeals(productIds?: string[]): Promise<{ posted: number; updated: number; expired: number }> {
  const items = await getDeals(productIds ? { ids: productIds } : {});
  const existing = await q<{ id: string; product_id: string; price_cents: number }>(
    `SELECT id, product_id, price_cents FROM deals WHERE source = 'auto' AND status <> 'expired'
     ${productIds ? 'AND product_id = ANY($1)' : ''}`, productIds ? [productIds] : []);
  const byProduct = new Map(existing.map((d) => [d.product_id, d]));
  const res = { posted: 0, updated: 0, expired: 0 };
  const min = autoDealMinPct();

  for (const { product: p, deal } of items) {
    const cur = byProduct.get(p.id);
    const qualifies = deal && (deal.pctOffRegular ?? 0) >= min;
    if (!qualifies) {
      if (cur) { await q(`UPDATE deals SET status = 'expired', updated_at = now() WHERE id = $1`, [cur.id]); res.expired++; }
      continue;
    }
    const o = deal!.observation;
    const ship = o.shippingCents === 0 ? (o.row.seller?.includes('pickup') ? 'Pickup / in-store price' : 'Free shipping') : `+ ${formatCents(o.shippingCents!)} shipping`;
    const title = `${p.brand} ${p.model}${p.configuration && !p.configuration.startsWith(p.brand) ? ` (${p.configuration.slice(0, 60)})` : ''} for ${formatCents(o.priceCents)} at ${o.row.retailer_name}`;
    const desc = `Verified price ${deal!.pctOffRegular}% below ${o.row.retailer_name}'s listed regular price of ${formatCents(o.regularPriceCents!)}. `
      + `Confirmed as the exact item, new and in stock when checked. Prices can change; confirm at checkout.`;
    const vals = [title, desc, o.row.retailer_id, p.category, o.row.offer_url, p.image_url, o.priceCents, o.regularPriceCents, ship, o.id, p.is_example];
    if (cur) {
      // A lower price re-surfaces the deal in "New"; otherwise keep its original post time.
      await q(`UPDATE deals SET title=$2, description=$3, retailer_id=$4, category=$5, url=$6, image_url=$7, price_cents=$8,
                 regular_price_cents=$9, shipping_note=$10, observation_id=$11, is_example=$12, status='published', updated_at=now(),
                 posted_at = CASE WHEN $8 < price_cents THEN now() ELSE posted_at END
               WHERE id = $1`, [cur.id, ...vals]);
      res.updated++;
    } else {
      await q(`INSERT INTO deals (slug, title, description, retailer_id, category, url, image_url, price_cents, regular_price_cents,
                 shipping_note, observation_id, is_example, source, product_id)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'auto',$13)`, [dealSlug(title), ...vals, p.id]);
      res.posted++;
    }
  }
  return res;
}
