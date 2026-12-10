/**
 * AgentPulse deterministic economic policy.
 * All money values are integer USDC atomic units (6 decimals).
 * This module is deliberately independent of the LLM and payment SDKs.
 */

export const USDC_DECIMALS = 6;
export const MAX_SPEND_BPS = 5_000; // 50.00%
export const MIN_CONTRIBUTION_BPS = 5_000; // 50.00%

const asAmount = (value, label) => {
  const amount = typeof value === "bigint" ? value : BigInt(value);
  if (amount < 0n) throw new RangeError(`${label} must not be negative`);
  return amount;
};

const clamp01 = (value) => Math.max(0, Math.min(1, Number(value)));

export function calculateBudget({ settledPayment, platformCost = 0n, paymentFees = 0n }) {
  const payment = asAmount(settledPayment, "settledPayment");
  const platform = asAmount(platformCost, "platformCost");
  const fees = asAmount(paymentFees, "paymentFees");
  if (payment <= 0n) throw new RangeError("A positive settled payment is required");

  // Integer arithmetic rounds the permitted spend down, never up.
  const maxTotalSpend = (payment * BigInt(MAX_SPEND_BPS)) / 10_000n;
  const fixedCosts = platform + fees;
  return {
    settledPayment: payment,
    maxTotalSpend,
    fixedCosts,
    maxProviderSpend: maxTotalSpend > fixedCosts ? maxTotalSpend - fixedCosts : 0n,
    minimumContribution: payment - maxTotalSpend,
  };
}

export function assessQuote({ quote, budget, now = Date.now(), requiredCapability }) {
  if (!quote || typeof quote !== "object") return { eligible: false, reason: "invalid_quote" };
  if (!quote.providerId || !quote.quoteId) return { eligible: false, reason: "missing_identity" };
  if (quote.status && quote.status !== "available") return { eligible: false, reason: "provider_unavailable" };
  if (requiredCapability && !(quote.capabilities || []).includes(requiredCapability)) {
    return { eligible: false, reason: "capability_mismatch" };
  }
  if (quote.expiresAt && Date.parse(quote.expiresAt) <= now) {
    return { eligible: false, reason: "quote_expired" };
  }
  const price = asAmount(quote.priceAtomic, "quote.priceAtomic");
  if (price > budget.maxProviderSpend) return { eligible: false, reason: "over_budget" };
  if (quote.reliability == null || quote.latencyMs == null || quote.verificationScore == null) {
    return { eligible: false, reason: "insufficient_provider_evidence" };
  }
  return { eligible: true, price };
}

/**
 * Balanced selection: quality and delivery evidence matter alongside price.
 * Weights are explicit and deterministic; no LLM output can alter them.
 * Price is a value score, not a mandate to select the cheapest provider.
 */
export function scoreProvider({ quote, price, budget }) {
  const reliability = clamp01(quote.reliability);
  const verification = clamp01(quote.verificationScore);
  const latency = Number(quote.latencyMs);
  if (!Number.isFinite(latency) || latency < 0) throw new RangeError("latencyMs must be non-negative");
  const latencyScore = 1 / (1 + latency / 5_000);
  const providerBudget = budget.maxProviderSpend;
  const priceRatio = providerBudget === 0n ? 1 : Number(price * 1_000_000n / providerBudget) / 1_000_000;
  const priceScore = clamp01(1 - priceRatio);
  const total = (0.40 * reliability) + (0.25 * priceScore) +
    (0.20 * latencyScore) + (0.15 * verification);
  return Number(total.toFixed(6));
}

export function selectBalancedProvider({ quotes, settledPayment, platformCost = 0n, paymentFees = 0n, requiredCapability, now = Date.now() }) {
  const budget = calculateBudget({ settledPayment, platformCost, paymentFees });
  const evaluated = (quotes || []).map((quote) => {
    const assessment = assessQuote({ quote, budget, now, requiredCapability });
    if (!assessment.eligible) return { providerId: quote?.providerId ?? null, eligible: false, reason: assessment.reason };
    return {
      providerId: quote.providerId,
      quoteId: quote.quoteId,
      eligible: true,
      priceAtomic: assessment.price.toString(),
      score: scoreProvider({ quote, price: assessment.price, budget }),
      reliability: clamp01(quote.reliability),
      latencyMs: Number(quote.latencyMs),
      verificationScore: clamp01(quote.verificationScore),
    };
  });

  const eligible = evaluated.filter((item) => item.eligible)
    .sort((a, b) => b.score - a.score || (BigInt(a.priceAtomic) < BigInt(b.priceAtomic) ? -1 : 1));
  const winner = eligible[0] || null;
  return {
    accepted: Boolean(winner),
    strategy: "balanced",
    budget: {
      settledPayment: budget.settledPayment.toString(),
      maxTotalSpend: budget.maxTotalSpend.toString(),
      fixedCosts: budget.fixedCosts.toString(),
      maxProviderSpend: budget.maxProviderSpend.toString(),
      minimumContribution: budget.minimumContribution.toString(),
    },
    selected: winner,
    evaluations: evaluated,
    reason: winner ? "best_balanced_provider_within_hard_cap" : "no_eligible_provider_within_budget",
  };
}

/**
 * Validate the final attributable spend after execution.
 * The controller must call this before any buyer-side payment.
 */
export function assertSpendWithinCap({ settledPayment, providerCost, platformCost = 0n, paymentFees = 0n }) {
  const budget = calculateBudget({ settledPayment, platformCost, paymentFees });
  const provider = asAmount(providerCost, "providerCost");
  const total = provider + budget.fixedCosts;
  if (total > budget.maxTotalSpend) {
    return { allowed: false, totalSpend: total.toString(), maxTotalSpend: budget.maxTotalSpend.toString() };
  }
  return {
    allowed: true,
    totalSpend: total.toString(),
    maxTotalSpend: budget.maxTotalSpend.toString(),
    grossContribution: (budget.settledPayment - total).toString(),
  };
}
