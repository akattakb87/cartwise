'use server';

import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { consumeAuthToken, createAuthToken, isValidEmail, normalizeEmail, recentAuthEmails, startSession, type User } from '@/lib/auth';
import { links, loginEmail, sendEmail } from '@/lib/email';

export async function requestLogin(form: FormData) {
  const email = normalizeEmail(String(form.get('email') ?? ''));
  if (!isValidEmail(email)) redirect('/signin?error=email');
  if ((await recentAuthEmails(email)) >= 5) redirect('/signin?error=rate');
  const user = await one<User>(`SELECT * FROM users WHERE email = $1 AND verified_at IS NOT NULL`, [email]);
  // Same response whether or not the account exists, so emails can't be probed.
  if (user) {
    const token = await createAuthToken(user.id, 'login');
    await sendEmail({ to: email, kind: 'login', ...loginEmail(links.login(token)) });
  }
  redirect(`/check-email?kind=login&e=${encodeURIComponent(email)}`);
}

export async function confirmLogin(form: FormData) {
  const userId = await consumeAuthToken(String(form.get('token') ?? ''), 'login');
  if (!userId) redirect('/signin/confirm?error=1');
  await startSession(userId!);
  redirect('/watches');
}
