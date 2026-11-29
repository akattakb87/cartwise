import { requestLogin } from './actions';

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="card" style={{ maxWidth: 520 }}>
      <h1>Manage your watches</h1>
      <p className="muted">Enter the email you used. We&rsquo;ll send a sign-in link. No password needed.</p>
      {error === 'email' && <div className="notice err" style={{ marginBottom: 12 }}>Enter a valid email address.</div>}
      {error === 'rate' && <div className="notice err" style={{ marginBottom: 12 }}>Too many links requested. Try again in an hour.</div>}
      <form action={requestLogin} className="stack">
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <button type="submit">Email me a sign-in link</button>
      </form>
    </div>
  );
}
