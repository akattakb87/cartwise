import { NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { appUrl } from '@/lib/config';

// Records that the shopper opened the offer from an alert, then sends them to the retailer.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(appUrl());
  const row = await one<{ offer_url: string }>(
    `WITH a AS (UPDATE alerts SET clicked_at = coalesce(clicked_at, now()) WHERE id = $1 RETURNING observation_id)
     SELECT o.offer_url FROM a JOIN observations o ON o.id = a.observation_id`, [id]);
  const url = row?.offer_url && /^https?:\/\//.test(row.offer_url) ? row.offer_url : appUrl();
  return NextResponse.redirect(url, 302);
}
