import Link from 'next/link';
import { confirmEmail } from './actions';

export default async function Verify({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  if (error || !token) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>That link didn&rsquo;t work</h1>
        <p>It may have expired or already been used. If you already confirmed, <Link href="/signin">sign in</Link> to see your watches.
          Otherwise go back to the product and start the watch again.</p>
      </div>
    );
  }
  // A button (not an automatic GET) so email link scanners can't confirm on someone's behalf.
  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <div className="steps">
        <span>1. Pick model</span><span>2. Set target</span><span className="on">3. Confirm email</span><span>4. Watch active</span>
      </div>
      <h1>Confirm your email</h1>
      <p>One click and your watch is active.</p>
      <form action={confirmEmail}>
        <input type="hidden" name="token" value={token} />
        <button type="submit">Confirm and start watching</button>
      </form>
    </div>
  );
}
