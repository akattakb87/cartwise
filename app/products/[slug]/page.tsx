import { notFound } from 'next/navigation';
import Link from 'next/link';
import { one } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { latestObservations } from '@/lib/evaluate';
import { CHECK_CADENCE } from '@/lib/config';
import { formatCents } from '@/lib/rules';
import OfferTable from '@/components/OfferTable';
import { createWatch } from './actions';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  email: 'Enter a valid email address.',
  target: 'Enter a target price in dollars, for example 400 or 399.99.',
  confirm: 'Please confirm this is the exact model and configuration you want.',
  rate: 'Too many emails sent to this address in the last hour. Please try again later.',
  unsubscribed: 'This email unsubscribed from CartWise. Sign in from the link in a previous email to turn emails back on, or use another address.',
};

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { slug } = await params;
  const { error } = await searchParams;
  const product = await one(`SELECT * FROM products WHERE slug = $1 AND active`, [slug]);
  if (!product) notFound();
  const user = await currentUser();
  const existing = user
    ? await one(`SELECT * FROM watches WHERE user_id = $1 AND product_id = $2 AND deleted_at IS NULL`, [user.id, product.id])
    : null;
  const offers = await latestObservations([product.id]);

  return (
    <div className="stack">
      <div><Link href="/" className="small">← All products</Link></div>
      {product.is_example && (
        <div className="notice example"><b>Example product.</b> This product and its prices are synthetic demo data, not a live offer.</div>
      )}
      <div>
        <h1>{product.brand} {product.model}</h1>
        <div className="muted">Exact configuration: <b>{product.configuration}</b> · Condition: New</div>
        {product.description && <p className="muted small">{product.description}</p>}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Latest checked offers</h2>
        <OfferTable offers={offers} />
        <p className="muted tiny" style={{ marginBottom: 0 }}>{CHECK_CADENCE} Totals include known shipping and exclude tax.</p>
      </div>

      <div className="card" id="watch">
        <h2 style={{ marginTop: 0 }}>{existing ? 'Update your watch' : 'Watch this product'}</h2>
        {existing && (
          <div className="notice info" style={{ marginBottom: 14 }}>
            You&rsquo;re already watching this at {formatCents(existing.target_cents)}. Saving changes your target. <Link href="/watches">See my watches</Link>
          </div>
        )}
        {error && ERRORS[error] && <div className="notice err" style={{ marginBottom: 14 }}>{ERRORS[error]}</div>}
        <form action={createWatch} className="stack">
          <input type="hidden" name="productId" value={product.id} />
          <input type="hidden" name="slug" value={product.slug} />
          <div>
            <label htmlFor="target">Most you&rsquo;ll pay, including shipping, before tax</label>
            <div className="money" style={{ maxWidth: 220 }}>
              <span>$</span>
              <input id="target" name="target" type="text" inputMode="decimal" required placeholder="400"
                defaultValue={existing ? (existing.target_cents / 100).toString() : ''} />
            </div>
          </div>
          {!user && (
            <div>
              <label htmlFor="email">Email for your alert</label>
              <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" style={{ maxWidth: 360 }} />
              <div className="muted tiny">We&rsquo;ll send one link to confirm it. We only email you about your watches.</div>
            </div>
          )}
          <label className="check">
            <input type="checkbox" name="confirm" required />
            <span>This is the exact model and configuration I want: <b>{product.brand} {product.model}, {product.configuration}, new</b>. Alert me only for offers that match it, are in stock and have known shipping.</span>
          </label>
          <div className="row">
            <button type="submit">{existing ? 'Update target' : user ? 'Start watching' : 'Start watching'}</button>
            {user && <span className="muted small">Signed in as {user.email}</span>}
          </div>
        </form>
      </div>
    </div>
  );
}
