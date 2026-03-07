/**
 * Run once to create the $15 one-time product in your Stripe account:
 *   npx tsx server/seedStripe.ts
 */
import { getUncachableStripeClient } from "./stripeClient";

(async () => {
  const stripe = await getUncachableStripeClient();

  // Check if recurring monthly price already exists
  const products = await stripe.products.list({ active: true, limit: 20 });
  const existing = products.data.find((p) => p.metadata?.app === "session_chronicle");

  if (existing) {
    const prices = await stripe.prices.list({ product: existing.id, active: true });
    const existingRecurring = prices.data.find(
      (p) => p.unit_amount === 1500 && p.recurring?.interval === "month"
    );
    if (existingRecurring) {
      console.log(`✓ Product already exists: ${existing.name} (${existing.id})`);
      console.log(`✓ Monthly price already exists: $15.00/month (${existingRecurring.id})`);
      process.exit(0);
    }

    // Archive any old one-time prices for this product
    const oneTimePrices = prices.data.filter((p) => !p.recurring);
    for (const p of oneTimePrices) {
      await stripe.prices.update(p.id, { active: false });
      console.log(`Archived one-time price: ${p.id}`);
    }

    // Create monthly price on existing product
    const price = await stripe.prices.create({
      product: existing.id,
      unit_amount: 1500,
      currency: "usd",
      recurring: { interval: "month" },
    });
    console.log(`✓ Product exists: ${existing.name} (${existing.id})`);
    console.log(`✓ Created monthly price: $15.00/month (${price.id})`);
    console.log("\nDone! Monthly paywall is ready.");
    process.exit(0);
  }

  const product = await stripe.products.create({
    name: "Session Chronicle — Monthly Access",
    description: "Monthly subscription for Session Chronicle, the AI D&D session note generator.",
    metadata: { app: "session_chronicle" },
  });

  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: 1500, // $15.00
    currency: "usd",
    recurring: { interval: "month" },
  });

  console.log(`✓ Created product: ${product.name} (${product.id})`);
  console.log(`✓ Created monthly price: $15.00/month (${price.id})`);
  console.log("\nDone! Monthly paywall is ready.");
})().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
