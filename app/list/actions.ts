'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { readList, writeList } from '@/lib/list';
import { parseDollars } from '@/lib/rules';
import { saveWatches } from '@/lib/watches';

const safeReturn = (p: string) => (p.startsWith('/') && !p.startsWith('//') ? p : '/');

export async function toggleInList(form: FormData) {
  const slug = String(form.get('slug') ?? '');
  const list = await readList();
  await writeList(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]);
  revalidatePath('/', 'layout');
  redirect(safeReturn(String(form.get('returnTo') ?? '/')));
}

export async function clearList() {
  await writeList([]);
  redirect('/list');
}

/** Watch every product on the list with one email confirmation. */
export async function watchList(form: FormData) {
  const slugs = await readList();
  if (!slugs.length) redirect('/list');
  const products = await q<{ id: string; slug: string }>(`SELECT id, slug FROM products WHERE active AND slug = ANY($1)`, [slugs]);
  const items = [];
  for (const p of products) {
    if (form.get(`include_${p.slug}`) !== 'on') continue;
    const t = parseDollars(String(form.get(`target_${p.slug}`) ?? ''));
    if (!t || t < 100 || t > 10_000_00) redirect(`/list?error=target&item=${p.slug}`);
    items.push({ productId: p.id, targetCents: t! });
  }
  if (!items.length) redirect('/list?error=none');
  if (form.get('confirm') !== 'on') redirect('/list?error=confirm');

  const res = await saveWatches(items, String(form.get('email') ?? ''),
    `${items.length} product${items.length === 1 ? '' : 's'} on your CartWise list`);
  if (res.kind === 'error') redirect(`/list?error=${res.code}`);
  if (res.kind === 'saved') redirect('/watches?saved=1');
  if (res.kind === 'verify') redirect(`/check-email?e=${encodeURIComponent(res.email)}`);
}
