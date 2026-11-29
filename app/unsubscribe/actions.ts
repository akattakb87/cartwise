'use server';

import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';

export async function unsubscribe(form: FormData) {
  const user = await one<{ id: string }>(
    `UPDATE users SET unsubscribed_at = coalesce(unsubscribed_at, now()) WHERE unsubscribe_token = $1 RETURNING id`,
    [String(form.get('token') ?? '')]);
  if (user) await q(`UPDATE watches SET status = 'paused', updated_at = now() WHERE user_id = $1 AND status = 'active'`, [user.id]);
  redirect('/unsubscribe?done=1');
}
