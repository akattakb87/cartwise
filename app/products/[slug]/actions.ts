'use server';

import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { parseDollars } from '@/lib/rules';
import { saveWatches } from '@/lib/watches';

export async function createWatch(form: FormData) {
  const productId = String(form.get('productId') ?? '');
  const slug = String(form.get('slug') ?? '');
  const back = (err: string) => redirect(`/products/${encodeURIComponent(slug)}?error=${err}#watch`);

  const product = await one(`SELECT * FROM products WHERE id = $1 AND active`, [productId]);
  if (!product) redirect('/tracker');
  const target = parseDollars(String(form.get('target') ?? ''));
  if (!target || target < 100 || target > 10_000_00) back('target');
  if (form.get('confirm') !== 'on') back('confirm');

  const res = await saveWatches([{ productId, targetCents: target! }], String(form.get('email') ?? ''),
    `${product.brand} ${product.model} (${product.configuration})`);
  if (res.kind === 'error') back(res.code);
  if (res.kind === 'saved') redirect('/watches?saved=1');
  if (res.kind === 'verify') redirect(`/check-email?e=${encodeURIComponent(res.email)}`);
}
