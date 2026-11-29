'use server';

import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { createAuthToken, currentUser, findOrCreateUser, isValidEmail, normalizeEmail, recentAuthEmails } from '@/lib/auth';
import { parseDollars } from '@/lib/rules';
import { links, sendEmail, verifyEmail } from '@/lib/email';
import { runEvaluation } from '@/lib/evaluate';

export async function createWatch(form: FormData) {
  const productId = String(form.get('productId') ?? '');
  const slug = String(form.get('slug') ?? '');
  const back = (err: string) => redirect(`/products/${encodeURIComponent(slug)}?error=${err}#watch`);

  const product = await one(`SELECT * FROM products WHERE id = $1 AND active`, [productId]);
  if (!product) redirect('/');
  const target = parseDollars(String(form.get('target') ?? ''));
  if (!target || target < 100 || target > 10_000_00) back('target');
  if (form.get('confirm') !== 'on') back('confirm');

  const signedIn = await currentUser();
  let user = signedIn;
  if (!user) {
    const email = normalizeEmail(String(form.get('email') ?? ''));
    if (!isValidEmail(email)) back('email');
    user = await findOrCreateUser(email);
    if (user.unsubscribed_at) back('unsubscribed');
  }

  if (signedIn && signedIn.verified_at) {
    // Signed-in, verified users skip email confirmation.
    const watch = await one(
      `INSERT INTO watches (user_id, product_id, target_cents, status, activated_at)
       VALUES ($1, $2, $3, 'active', now())
       ON CONFLICT (user_id, product_id) WHERE deleted_at IS NULL
       DO UPDATE SET target_cents = EXCLUDED.target_cents, pending_target_cents = NULL,
                     last_alert_total_cents = NULL, updated_at = now()
       RETURNING *`, [signedIn.id, productId, target]);
    if (watch.status === 'active') await runEvaluation({ watchId: watch.id });
    redirect(`/watches?saved=${watch.id}`);
  }

  // Signed out: never change an existing watch directly. The change waits for email confirmation.
  await q(
    `INSERT INTO watches (user_id, product_id, target_cents, status)
     VALUES ($1, $2, $3, 'pending')
     ON CONFLICT (user_id, product_id) WHERE deleted_at IS NULL
     DO UPDATE SET pending_target_cents = EXCLUDED.target_cents, updated_at = now()`,
    [user!.id, productId, target]);

  if ((await recentAuthEmails(user!.email)) >= 5) back('rate');
  const token = await createAuthToken(user!.id, 'verify');
  const mail = verifyEmail(links.verify(token), `${product.brand} ${product.model} (${product.configuration})`);
  await sendEmail({ to: user!.email, kind: 'verify', ...mail });
  redirect(`/check-email?e=${encodeURIComponent(user!.email)}`);
}

