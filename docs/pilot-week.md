# CartWise pilot week

The plan for the next 48 hours and the rest of the week, built from the reviewer's feedback. Fill in the blanks. Leave any line empty rather than invent it.

## 1. Five real prices (today)

Pick **one category** and 5 products your testers would really buy. Robot vacuums match the original pilot. Headphones are easier to find testers for.

1. Go to **Admin → Bulk import → 1. Products** and paste:

   ```csv
   brand,model,configuration,category,gtin,description
   ,,,headphones,,
   ,,,headphones,,
   ,,,headphones,,
   ,,,headphones,,
   ,,,headphones,,
   ```

   `configuration` is whatever makes it exact: color, size or bundle. `gtin` is the barcode from the listing, if shown.

2. Copy each product's slug from **Admin → Products & retailers**. Then open each listing at 2 real retailers and paste one row per listing into **2. Price checks**:

   ```csv
   product,retailer,price,shipping,regular_price,in_stock,exact_match,seller,url,checked_at
   ,,,,,yes,yes,,,
   ```

   Leave `checked_at` blank so it records "now". Leave `shipping` blank if you can't see it, so the offer correctly never counts.
   Fill in `regular_price` only if the listing itself shows one.

3. In **Admin → Products & retailers**, hide the example products. In **Admin → Deals / Coupons**, hide the example deals and coupons.
   (On the `refocus-tracker-home` branch, the home page drops examples on its own once one real product exists.)

4. Prices go stale after 26 hours, so re-check the 10 listings once a day during the test week.

## 2. Three to five testers (this week)

Ask each person to use a real product they plan to buy. Don't coach them. Log each session in **Admin → Tests**.

| Task you give them | What to watch for |
|---|---|
| "Find a product you'd actually buy and add it to your list." | Do they understand "exact model"? |
| "Set the most you'd pay, including shipping." | Do they hesitate over shipping or tax? |
| "Get CartWise to email you when it hits that price." | Do they find the email and consent box, and confirm their email? |
| "Tell me what you'd expect to happen next." | Do they expect live monitoring, or know prices are checked by hand? |

For each tester, record their name, the product, where they stopped or asked a question, what you changed, and whether a retest passed.

## 3. Three short interviews

Talk to people who **recently waited for a price drop**. Ask about what they did, not what they would do.

- What did you last wait to buy? When was that?
- How did you keep track of the price? How often did you check?
- Did you use a store's price alert, a browser extension, a deals site or a chatbot? What annoyed you about it?
- Did you end up buying? Where, and for how much?

## 4. Four slides to add to the deck

**Open with a story** (replaces the opening problem slide): *[Name] wanted [product]. They checked [N] times over [N] days using [tool]. Then [what happened].*

**Alternatives** (3 rows). Fill each cell from your own interviews and testing.

| | What it does well | Where it falls short for this shopper |
|---|---|---|
| A store's own price alert | | |
| A browser price-tracking extension or deals site | | |
| Asking ChatGPT | | |
| **CartWise** | One verified total with shipping, for the exact model, across the retailers it checks | Small catalog, prices checked by hand |

**Tester feedback and changes**: 3–5 rows from the Tests log export: tester → where they got stuck → what you changed → whether the retest passed.

**First 10 users and AARRR**: list the 10 people by first name and where you'll reach them. Then one line for each AARRR stage:
- Acquisition: where they come from
- Activation: a watch created and its email confirmed
- Retention: still watching after 7 days
- Referral: shares a product page
- Revenue: affiliate commission when an alert leads to a purchase, disclosed on the site

Use real counts from **Admin**: verified watches, alerts delivered and offers opened.

**Out of scope** (one line): deals feed, coupons, stores and freebies are out of this pilot. They are no longer linked from the nav.
