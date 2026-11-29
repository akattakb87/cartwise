'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { currentUser, endSession } from '@/lib/auth';
import { parseDollars } from '@/lib/rules';
import { runEvaluation } from '@/lib/evaluate';

async function requireUser() {
  const u = await currentUser();
  if (!u) redirect('/signin');
  return u!;
}

export async function updateTarget(form: FormData) {
  const u = await requireUser();
  const target = parseDollars(String(form.get('target') ?? ''));
  if (!target || target < 100 || target > 10_000_00) redirect('/watches?error=target');
  const id = String(form.get('id'));
  await q(`UPDATE watches SET target_cents = $3, pending_target_cents = NULL, last_alert_total_cents = NULL, updated_at = now()
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, [id, u.id, target]);
  await runEvaluation({ watchId: id });
  revalidatePath('/watches');
}

export async function setPaused(form: FormData) {
  const u = await requireUser();
  const id = String(form.get('id'));
  const pause = form.get('pause') === '1';
  await q(`UPDATE watches SET status = $3, updated_at = now()
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL AND status <> 'pending'`, [id, u.id, pause ? 'paused' : 'active']);
  if (!pause) await runEvaluation({ watchId: id });
  revalidatePath('/watches');
}

export async function deleteWatch(form: FormData) {
  const u = await requireUser();
  await q(`UPDATE watches SET deleted_at = now(), updated_at = now() WHERE id = $1 AND user_id = $2`, [String(form.get('id')), u.id]);
  redirect('/watches?deleted=1');
}

export async function resubscribe() {
  const u = await requireUser();
  await q(`UPDATE users SET unsubscribed_at = NULL WHERE id = $1`, [u.id]);
  revalidatePath('/watches');
}

export async function signOut() {
  await endSession();
  redirect('/');
}
