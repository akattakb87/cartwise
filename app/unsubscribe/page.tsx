import { one } from '@/lib/db';
import { unsubscribe } from './actions';

export const dynamic = 'force-dynamic';

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token, done } = await searchParams;
  if (done) {
    return (
      <div className="card" style={{ maxWidth: 520 }}>
        <h1>You&rsquo;re unsubscribed</h1>
        <p>CartWise won&rsquo;t email you again. All your watches are paused. You can turn alerts back on from My watches.</p>
      </div>
    );
  }
  const user = token ? await one(`SELECT email FROM users WHERE unsubscribe_token = $1`, [token]) : null;
  if (!user) {
    return <div className="card" style={{ maxWidth: 520 }}><h1>Link not recognized</h1><p>Please use the unsubscribe link from a recent CartWise email.</p></div>;
  }
  return (
    <div className="card" style={{ maxWidth: 520 }}>
      <h1>Unsubscribe {user.email}?</h1>
      <p className="muted">This stops every CartWise email and pauses all your watches.</p>
      <form action={unsubscribe}>
        <input type="hidden" name="token" value={token} />
        <button type="submit">Unsubscribe</button>
      </form>
    </div>
  );
}
