import { NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { appUrl } from '@/lib/config';

// Records a coupon click (or a deal's coupon reveal), then sends the shopper to the store.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(appUrl());
  const coupon = await one<{ url: string }>(
    `WITH c AS (INSERT INTO outbound_clicks (coupon_id) SELECT id FROM coupons WHERE id = $1 RETURNING coupon_id)
     SELECT co.url FROM c JOIN coupons co ON co.id = c.coupon_id`, [id]);
  const url = coupon?.url ?? (await one<{ url: string }>(
    `WITH c AS (INSERT INTO outbound_clicks (deal_id) SELECT id FROM deals WHERE id = $1 RETURNING deal_id)
     SELECT d.url FROM c JOIN deals d ON d.id = c.deal_id`, [id]))?.url;
  return NextResponse.redirect(url && /^https?:\/\//.test(url) ? url : appUrl(), 302);
}
