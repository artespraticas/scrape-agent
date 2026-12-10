import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBudget,
  selectBalancedProvider,
  assertSpendWithinCap,
} from "../lib/agentpulse/economics.js";

const quotes = [
  {
    providerId: "cheapest-unreliable",
    quoteId: "q-cheap",
    priceAtomic: "10000",
    capabilities: ["web-extract"],
    reliability: 0.45,
    latencyMs: 12000,
    verificationScore: 0.50,
    status: "available",
  },
  {
    providerId: "balanced-provider",
    quoteId: "q-balanced",
    priceAtomic: "18000",
    capabilities: ["web-extract"],
    reliability: 0.94,
    latencyMs: 2200,
    verificationScore: 0.96,
    status: "available",
  },
  {
    providerId: "over-budget",
    quoteId: "q-expensive",
    priceAtomic: "51000",
    capabilities: ["web-extract"],
    reliability: 0.99,
    latencyMs: 500,
    verificationScore: 0.99,
    status: "available",
  },
];

test("spend ceiling is exactly half of settled incoming payment", () => {
  const budget = calculateBudget({ settledPayment: 100000n });
  assert.equal(budget.maxTotalSpend, 50000n);
  assert.equal(budget.maxProviderSpend, 50000n);
});

test("fixed costs reduce the amount available to providers", () => {
  const budget = calculateBudget({
    settledPayment: 100000n,
    platformCost: 3000n,
    paymentFees: 2000n,
  });
  assert.equal(budget.maxTotalSpend, 50000n);
  assert.equal(budget.maxProviderSpend, 45000n);
});

test("balanced strategy can prefer a reliable provider over the cheapest", () => {
  const result = selectBalancedProvider({
    quotes,
    settledPayment: 100000n,
    requiredCapability: "web-extract",
  });
  assert.equal(result.accepted, true);
  assert.equal(result.strategy, "balanced");
  assert.equal(result.selected.providerId, "balanced-provider");
  assert.equal(result.evaluations.find((q) => q.providerId === "over-budget").reason, "over_budget");
});

test("no provider is selected if all quotes exceed the spend cap", () => {
  const result = selectBalancedProvider({
    quotes: [quotes[2]],
    settledPayment: 100000n,
    requiredCapability: "web-extract",
  });
  assert.equal(result.accepted, false);
  assert.equal(result.selected, null);
});

test("settled payment is mandatory and must be positive", () => {
  assert.throws(() => calculateBudget({ settledPayment: 0n }), /positive settled payment/);
});

test("final spend check includes all attributable costs", () => {
  assert.deepEqual(
    assertSpendWithinCap({
      settledPayment: 100000n,
      providerCost: 42000n,
      platformCost: 3000n,
      paymentFees: 5000n,
    }),
    { allowed: true, totalSpend: "50000", maxTotalSpend: "50000", grossContribution: "50000" },
  );
  assert.equal(
    assertSpendWithinCap({
      settledPayment: 100000n,
      providerCost: 43000n,
      platformCost: 3000n,
      paymentFees: 5000n,
    }).allowed,
    false,
  );
});
