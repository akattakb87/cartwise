import { permanentRedirect } from 'next/navigation';

// The tracker is now the home page. Keep old /tracker links (with their filters) working.
export default async function Tracker({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === 'string') p.set(k, v);
  const s = p.toString();
  permanentRedirect(s ? `/?${s}` : '/');
}
