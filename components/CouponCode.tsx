'use client';

import { useState } from 'react';

/** Reveal-and-copy coupon code. Revealing also opens the store (tracked) in a new tab, like most coupon sites. */
export default function CouponCode({ id, code }: { id: string; code: string | null }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const go = `/go/c/${id}`;
  if (!code) {
    return <a className="btn" href={go} target="_blank" rel="nofollow sponsored noopener">Get offer (no code needed)</a>;
  }
  if (!shown) {
    return (
      <a className="btn coupon-reveal" href={go} target="_blank" rel="nofollow sponsored noopener" onClick={() => setShown(true)}>
        Show code <span aria-hidden className="coupon-peek">…{code.slice(-2)}</span>
      </a>
    );
  }
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
      <code className="coupon-code">{code}</code>
      <button type="button" className="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
      }}>{copied ? 'Copied ✓' : 'Copy'}</button>
    </div>
  );
}
