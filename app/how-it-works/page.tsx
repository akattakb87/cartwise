import { CHECK_CADENCE, STALE_HOURS } from '@/lib/config';

export default function HowItWorks() {
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h1>How CartWise decides to email you</h1>
      <p className="lead">Accuracy matters more than volume. If we aren&rsquo;t sure an offer fits your rule, we don&rsquo;t send it.</p>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>We alert only when all of this is true</h2>
        <ul>
          <li>The listing is confirmed as your exact model and configuration.</li>
          <li>It&rsquo;s new, in stock, and sold by the retailer or an approved seller.</li>
          <li>Shipping is known, and price plus shipping, before tax, is at or below your target.</li>
          <li>The price doesn&rsquo;t depend on a coupon.</li>
          <li>The price was checked within the last {STALE_HOURS} hours.</li>
        </ul>
        <h2>And we don&rsquo;t repeat ourselves</h2>
        <p>After an alert, you hear from us again only if the total drops lower. Changing your target starts fresh.</p>
        <h2>How prices are checked</h2>
        <p>{CHECK_CADENCE}</p>
        <h2>What we never do</h2>
        <p>No invented price history, no &ldquo;lowest ever&rdquo; claims, no guaranteed savings, and no automatic checkout. You always review and buy at the retailer.</p>
      </div>
    </div>
  );
}
