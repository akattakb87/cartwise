import { cookies } from 'next/headers';
import { one, q } from './db';
import { hashToken, newToken } from './tokens';
import { appUrl } from './config';

const COOKIE = 'cw_session';
const SESSION_DAYS = 60;

export type User = { id: string; email: string; verified_at: Date | null; unsubscribed_at: Date | null; unsubscribe_token: string };

export function normalizeEmail(e: string) {
  return e.trim().toLowerCase();
}
export function isValidEmail(e: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
}

export async function findOrCreateUser(email: string): Promise<User> {
  const row = await one<User>(
    `INSERT INTO users (email) VALUES ($1)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING *`, [normalizeEmail(email)]);
  return row!;
}

export async function createAuthToken(userId: string, purpose: 'verify' | 'login'): Promise<string> {
  const raw = newToken();
  const minutes = purpose === 'verify' ? 24 * 60 : 30;
  await q(`INSERT INTO auth_tokens (user_id, token_hash, purpose, expires_at)
           VALUES ($1,$2,$3, now() + ($4 || ' minutes')::interval)`, [userId, hashToken(raw), purpose, String(minutes)]);
  return raw;
}

/** Returns the user id if the token is valid, and marks it used. */
export async function consumeAuthToken(raw: string, purpose: 'verify' | 'login'): Promise<string | null> {
  const row = await one<{ user_id: string }>(
    `UPDATE auth_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`, [hashToken(raw), purpose]);
  return row?.user_id ?? null;
}

/** Rate limit: at most N auth emails per address per hour. */
export async function recentAuthEmails(email: string): Promise<number> {
  const row = await one<{ n: string }>(
    `SELECT count(*) AS n FROM emails WHERE to_email = $1 AND kind IN ('verify','login') AND created_at > now() - interval '1 hour'`,
    [normalizeEmail(email)]);
  return Number(row?.n ?? 0);
}

export async function startSession(userId: string) {
  const raw = newToken();
  await q(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2, now() + interval '${SESSION_DAYS} days')`,
    [hashToken(raw), userId]);
  (await cookies()).set(COOKIE, raw, {
    httpOnly: true, sameSite: 'lax', secure: appUrl().startsWith('https://'), path: '/', maxAge: SESSION_DAYS * 86400,
  });
}

export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  return one<User>(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`, [hashToken(raw)]);
}

export async function endSession() {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (raw) await q('DELETE FROM sessions WHERE token_hash = $1', [hashToken(raw)]);
  jar.delete(COOKIE);
}
