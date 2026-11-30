import { q } from './db';
import { createAuthToken, currentUser, findOrCreateUser, isValidEmail, normalizeEmail, recentAuthEmails } from './auth';
import { links, sendEmail, verifyEmail } from './email';
import { runEvaluation } from './evaluate';

export type WatchItem = { productId: string; targetCents: number };
export type SaveResult =
  | { kind: 'saved' }                        // signed-in verified user: watches active now
  | { kind: 'verify'; email: string }        // confirmation email sent
  | { kind: 'error'; code: 'email' | 'rate' | 'unsubscribed' };

/**
 * Create or update watches for one or more products.
 * Signed-in, verified users: active immediately. Signed out: pending until the email is confirmed,
 * and existing watches are never changed directly (the change waits in pending_target_cents).
 */
export async function saveWatches(items: WatchItem[], emailInput: string | null, label: string): Promise<SaveResult> {
  const signedIn = await currentUser();
  if (signedIn?.verified_at) {
    for (const it of items) {
      const [w] = await q(
        `INSERT INTO watches (user_id, product_id, target_cents, status, activated_at)
         VALUES ($1, $2, $3, 'active', now())
         ON CONFLICT (user_id, product_id) WHERE deleted_at IS NULL
         DO UPDATE SET target_cents = EXCLUDED.target_cents, pending_target_cents = NULL,
                       last_alert_total_cents = NULL, updated_at = now()
         RETURNING id, status`, [signedIn.id, it.productId, it.targetCents]);
      if (w.status === 'active') await runEvaluation({ watchId: w.id });
    }
    return { kind: 'saved' };
  }

  const email = normalizeEmail(signedIn?.email ?? emailInput ?? '');
  if (!isValidEmail(email)) return { kind: 'error', code: 'email' };
  const user = signedIn ?? (await findOrCreateUser(email));
  if (user.unsubscribed_at) return { kind: 'error', code: 'unsubscribed' };
  if ((await recentAuthEmails(user.email)) >= 5) return { kind: 'error', code: 'rate' };

  for (const it of items) {
    await q(
      `INSERT INTO watches (user_id, product_id, target_cents, status)
       VALUES ($1, $2, $3, 'pending')
       ON CONFLICT (user_id, product_id) WHERE deleted_at IS NULL
       DO UPDATE SET pending_target_cents = EXCLUDED.target_cents, updated_at = now()`,
      [user.id, it.productId, it.targetCents]);
  }
  const token = await createAuthToken(user.id, 'verify');
  await sendEmail({ to: user.email, kind: 'verify', ...verifyEmail(links.verify(token), label) });
  return { kind: 'verify', email: user.email };
}
