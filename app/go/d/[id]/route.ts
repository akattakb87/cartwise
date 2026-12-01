import { NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { appUrl } from '@/lib/config';

// Records a click on a deal, then sends the shopper to the store (affiliate link where available).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(appUrl());
  const row = await one<{ url: string }>(
    `WITH c AS (INSERT INTO outbound_clicks (deal_id) SELECT id FROM deals WHERE id = $1 RETURNING deal_id)
     SELECT d.url FROM c JOIN deals d ON d.id = c.deal_id`, [id]);
  return NextResponse.redirect(row?.url && /^https?:\/\//.test(row.url) ? row.url : appUrl(), 302);
}
