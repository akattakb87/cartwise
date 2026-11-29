'use server';

import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { consumeAuthToken, startSession } from '@/lib/auth';
import { runEvaluation } from '@/lib/evaluate';

export async function confirmEmail(form: FormData) {
  const userId = await consumeAuthToken(String(form.get('token') ?? ''), 'verify');
  if (!userId) redirect('/verify?error=1');

  await q(`UPDATE users SET verified_at = coalesce(verified_at, now()) WHERE id = $1`, [userId]);
  // Apply target changes that were waiting for confirmation, then activate pending watches.
  await q(`UPDATE watches SET target_cents = pending_target_cents, pending_target_cents = NULL,
             last_alert_total_cents = NULL, updated_at = now()
           WHERE user_id = $1 AND deleted_at IS NULL AND pending_target_cents IS NOT NULL`, [userId]);
  const activated = await q<{ id: string }>(
    `UPDATE watches SET status = 'active', activated_at = now(), updated_at = now()
     WHERE user_id = $1 AND deleted_at IS NULL AND status = 'pending' RETURNING id`, [userId]);
  await startSession(userId!);
  for (const w of await q<{ id: string }>(`SELECT id FROM watches WHERE user_id = $1 AND status = 'active' AND deleted_at IS NULL`, [userId])) {
    await runEvaluation({ watchId: w.id });
  }
  redirect(`/watches?activated=${activated.length}`);
}
