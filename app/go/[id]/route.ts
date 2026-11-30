import { NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { appUrl } from '@/lib/config';

// Records a click from a deal card or the shopping list, then sends the shopper to the retailer.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(appUrl());
  const src = new URL(req.url).searchParams.get('src') === 'list' ? 'list' : 'deal';
  const row = await one<{ offer_url: string }>(
    `WITH c AS (INSERT INTO deal_clicks (observation_id, source) SELECT id, $2 FROM observations WHERE id = $1 RETURNING observation_id)
     SELECT o.offer_url FROM c JOIN observations o ON o.id = c.observation_id`, [id, src]);
  const url = row?.offer_url && /^https?:\/\//.test(row.offer_url) ? row.offer_url : appUrl();
  return NextResponse.redirect(url, 302);
}
