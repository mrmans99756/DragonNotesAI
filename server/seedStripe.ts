/**
 * Run once to create the $15 one-time product in your Stripe account:
 *   npx tsx server/seedStripe.ts
 */
import { getUncachableStripeClient } from "./stripeClient";

(async () => {
  const stripe = await getUncachableStripeClient();

  // Check if product already exists
  const products = await stripe.products.list({ active: true, limit: 20 });
  const existing = products.data.find((p) => p.metadata?.app === "session_chronicle");

  if (existing) {
    const prices = await stripe.prices.list({ product: existing.id, active: true });
    const existingPrice = prices.data.find((p) => p.unit_amount === 1500 && !p.recurring);
    if (existingPrice) {
      console.log(`✓ Product already exists: ${existing.name} (${existing.id})`);
      console.log(`✓ Price already exists: $15.00 (${existingPrice.id})`);
      process.exit(0);
    }
  }

  const product = await stripe.products.create({
    name: "Session Chronicle — Lifetime Access",
    description: "One-time purchase for lifetime access to Session Chronicle, the AI D&D session note generator.",
    metadata: { app: "session_chronicle" },
  });

  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: 1500, // $15.00
    currency: "usd",
  });

  console.log(`✓ Created product: ${product.name} (${product.id})`);
  console.log(`✓ Created price: $15.00 (${price.id})`);
  console.log("\nDone! The paywall is ready.");
})().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
