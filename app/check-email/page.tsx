import { one } from '@/lib/db';
import { normalizeEmail } from '@/lib/auth';
import { showDevLinks } from '@/lib/config';

export const dynamic = 'force-dynamic';

export default async function CheckEmail({ searchParams }: { searchParams: Promise<{ e?: string; kind?: string }> }) {
  const { e, kind } = await searchParams;
  const email = e ? normalizeEmail(e) : '';
  let devLink: string | null = null;
  if (email && showDevLinks()) {
    const last = await one<{ html: string }>(
      `SELECT html FROM emails WHERE to_email = $1 AND kind IN ('verify','login') ORDER BY created_at DESC LIMIT 1`, [email]);
    devLink = last?.html.match(/href="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&') ?? null;
  }
  const isLogin = kind === 'login';
  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <div className="steps">
        <span>1. Pick model</span><span>2. Set target</span><span className="on">3. Confirm email</span><span>4. Watch active</span>
      </div>
      <h1>Check your inbox</h1>
      <p>
        {isLogin ? 'If there is a CartWise account for ' : 'We sent a confirmation link to '}
        <b>{email || 'your email'}</b>{isLogin ? ', we sent it a sign-in link.' : '. Open it to start your watch.'}
      </p>
      <p className="muted small">It can take a minute. Check spam or promotions if you don&rsquo;t see it. The link expires {isLogin ? 'in 30 minutes' : 'in 24 hours'}.</p>
      {devLink && (
        <div className="notice example">
          <b>Development mode:</b> no email provider is configured, so the email was logged instead of sent.{' '}
          <a href={devLink}>Open the link</a>
        </div>
      )}
    </div>
  );
}
