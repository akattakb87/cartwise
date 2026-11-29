import Link from 'next/link';
import { confirmLogin } from '../actions';

export default async function ConfirmLogin({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  if (error || !token) {
    return (
      <div className="card" style={{ maxWidth: 520 }}>
        <h1>That link didn&rsquo;t work</h1>
        <p>It may have expired or already been used. <Link href="/signin">Request a new one</Link>.</p>
      </div>
    );
  }
  return (
    <div className="card" style={{ maxWidth: 520 }}>
      <h1>Sign in to CartWise</h1>
      <form action={confirmLogin}>
        <input type="hidden" name="token" value={token} />
        <button type="submit">Open my watches</button>
      </form>
    </div>
  );
}
