import { selectBalancedProvider, assertSpendWithinCap } from "../lib/agentpulse/economics.js";

const quotes = [
  {
    providerId: "scrape-agent",
    quoteId: "scrape-001",
    priceAtomic: "10000", // $0.01
    capabilities: ["web-extract"],
    reliability: 0.88,
    latencyMs: 1800,
    verificationScore: 0.90,
    status: "available",
  },
  {
    providerId: "fast-extract-agent",
    quoteId: "fast-001",
    priceAtomic: "18000", // $0.018
    capabilities: ["web-extract"],
    reliability: 0.96,
    latencyMs: 700,
    verificationScore: 0.97,
    status: "available",
  },
  {
    providerId: "premium-agent",
    quoteId: "premium-001",
    priceAtomic: "48000", // $0.048; leaves no room for fixed costs
    capabilities: ["web-extract"],
    reliability: 0.99,
    latencyMs: 500,
    verificationScore: 0.99,
    status: "available",
  },
];

const settledPayment = 100000n; // simulated $0.10 USDC
const platformCost = 2000n; // simulated $0.002
const paymentFees = 1000n; // simulated $0.001

console.log("AGENTPULSE — SIMULATION ONLY (no real payments or provider calls)");
console.log("Customer payment: $0.10 USDC (simulated settled payment)");
console.log("Fixed attributable costs: $0.003 USDC");

const decision = selectBalancedProvider({
  quotes,
  settledPayment,
  platformCost,
  paymentFees,
  requiredCapability: "web-extract",
});

console.log("\nProvider decision:");
console.log(JSON.stringify(decision, (_, value) =>
  typeof value === "bigint" ? value.toString() : value, 2));

if (decision.accepted) {
  const spendCheck = assertSpendWithinCap({
    settledPayment,
    providerCost: BigInt(decision.selected.priceAtomic),
    platformCost,
    paymentFees,
  });
  console.log("\nFinal spend authorization (simulated):");
  console.log(JSON.stringify(spendCheck, null, 2));
} else {
  console.log("\nTask rejected: no provider fits the economic policy.");
}
