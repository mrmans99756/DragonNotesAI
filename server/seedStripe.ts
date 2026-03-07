/**
 * Run once to create Stripe products/prices:
 *   npx tsx server/seedStripe.ts
 *
 * Plans:
 *   - Monthly: $15/month with 14-day free trial
 *   - Yearly:  $120/year (no trial)
 */
import { getUncachableStripeClient } from "./stripeClient";

(async () => {
  const stripe = await getUncachableStripeClient();

  const products = await stripe.products.list({ active: true, limit: 20 });
  const existing = products.data.find((p) => p.metadata?.app === "session_chronicle");

  let productId: string;

  if (existing) {
    productId = existing.id;
    console.log(`✓ Product exists: ${existing.name} (${productId})`);
  } else {
    const product = await stripe.products.create({
      name: "Session Chronicle",
      description: "AI-powered D&D session transcription and note generation.",
      metadata: { app: "session_chronicle" },
    });
    productId = product.id;
    console.log(`✓ Created product: ${product.name} (${productId})`);
  }

  const allPrices = await stripe.prices.list({ product: productId, active: true, limit: 20 });

  // Monthly — $15/month
  const hasMonthly = allPrices.data.some(
    (p) => p.unit_amount === 1500 && p.recurring?.interval === "month"
  );
  if (hasMonthly) {
    console.log("✓ Monthly price already exists: $15.00/month");
  } else {
    const price = await stripe.prices.create({
      product: productId,
      unit_amount: 1500,
      currency: "usd",
      recurring: { interval: "month" },
      metadata: { plan: "monthly" },
    });
    console.log(`✓ Created monthly price: $15.00/month (${price.id})`);
  }

  // Yearly — $120/year
  const hasYearly = allPrices.data.some(
    (p) => p.unit_amount === 12000 && p.recurring?.interval === "year"
  );
  if (hasYearly) {
    console.log("✓ Yearly price already exists: $120.00/year");
  } else {
    const price = await stripe.prices.create({
      product: productId,
      unit_amount: 12000,
      currency: "usd",
      recurring: { interval: "year" },
      metadata: { plan: "yearly" },
    });
    console.log(`✓ Created yearly price: $120.00/year (${price.id})`);
  }

  // Archive any old one-time prices
  const inactivePrices = allPrices.data.filter((p) => !p.recurring);
  for (const p of inactivePrices) {
    await stripe.prices.update(p.id, { active: false });
    console.log(`Archived one-time price: ${p.id}`);
  }

  console.log("\nDone! Both plans are ready.");
})().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
