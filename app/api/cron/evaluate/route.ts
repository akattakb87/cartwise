import { NextResponse } from 'next/server';
import { runEvaluation } from '@/lib/evaluate';
import { syncBestBuy } from '@/lib/sources/sync';
import { bestBuyConfigured } from '@/lib/sources/bestbuy';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Called by Vercel Cron (see vercel.json). Vercel sends "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const bestbuy = bestBuyConfigured() ? await syncBestBuy() : null;
  const summary = await runEvaluation();
  return NextResponse.json({ ok: true, bestbuy, ...summary, at: new Date().toISOString() });
}
