import { NextResponse } from 'next/server';
import { runEvaluation } from '@/lib/evaluate';

export const dynamic = 'force-dynamic';

// Called by Vercel Cron (see vercel.json). Vercel sends "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const summary = await runEvaluation();
  return NextResponse.json({ ok: true, ...summary, at: new Date().toISOString() });
}
