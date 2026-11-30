import { cookies } from 'next/headers';

// The shopping list lives in a cookie: no account needed to build one.
const COOKIE = 'cw_list';
export const MAX_LIST = 30;

export async function readList(): Promise<string[]> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((s) => typeof s === 'string' && /^[a-z0-9-]{1,120}$/.test(s)).slice(0, MAX_LIST) : [];
  } catch {
    return [];
  }
}

export async function writeList(slugs: string[]) {
  (await cookies()).set(COOKIE, JSON.stringify([...new Set(slugs)].slice(0, MAX_LIST)), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 86400,
  });
}
