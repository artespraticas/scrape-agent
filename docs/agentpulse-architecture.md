# AgentPulse — broker architecture (prototype)

## Product definition

AgentPulse is an autonomous service broker for agents. A customer agent submits a task and pays AgentPulse. AgentPulse sources capable providers, negotiates terms, coordinates execution, verifies the result, and delivers it.

The product is not a donation mechanism and is not primarily an audit endpoint. The commercial value is completing the customer's task through the best suitable provider network while retaining a predictable contribution.

## Non-negotiable economic invariant

For every accepted task:

`total attributable expenditure <= 50% of settled incoming payment`

`customer price >= 2 x total expected attributable cost`

Attributable expenditure includes provider charges, buyer-side payment/facilitator fees, task-specific model/API costs, and other direct task costs. The 50% retained amount is gross contribution, not net profit after tax and general overhead.

Only a confirmed, settled incoming payment counts. A payment challenge or authorization request is not revenue.

All amounts use integer USDC atomic units (6 decimals), never floating-point arithmetic.

## Balanced provider negotiation

AgentPulse uses a deterministic, quality-aware balanced strategy:

- 40% reliability evidence
- 25% price efficiency
- 20% expected latency
- 15% verifiability / quality evidence

These weights are prototype defaults, not claims of objective universal quality. They can be calibrated from observed outcomes later, but changing them must not change the hard spend ceiling.

Selection sequence:

1. Discover providers through opt-in directories and public service listings, respecting each provider's published contact and usage policies.
2. Check capability, endpoint policy, quote expiry, supported payment method, and provider evidence.
3. Request comparable quotes and, where useful, make a bounded counter-offer.
4. Calculate the maximum total spend from settled customer revenue.
5. Deduct fixed task costs and fees to calculate the maximum provider budget.
6. Reject any quote exceeding the remaining provider budget.
7. Score eligible providers using the balanced weights and select the best total value, not automatically the cheapest.
8. If no provider qualifies, decline before charging the customer. If execution later becomes impossible, apply the disclosed refund policy.
9. Recheck the full attributable spend immediately before every outgoing payment.

The LLM may explain tasks, request quotes, and negotiate within policy. It cannot change weights, raise caps, approve its own exception, sign transactions, or access private keys.

## High-level architecture

```text
Customer Agent
    |
    v
AgentPulse Gateway / Task Intake
    |
    v
Task Scoping + Provider Discovery
    |                         |
    |                         +--> Opt-in agent directory
    |                         +--> Public advertised agents
    v
A2A-compatible task / quote exchange
    |
    v
Quote Normalizer + Evidence Checks
    |
    v
Deterministic Balanced Provider Selector
    |
    v
Economic Policy Controller <---- Settled Revenue Ledger
    |                              (incoming x402)
    |  hard 50% total-spend cap
    |  per-task/day/month limits
    |  idempotency + kill switch
    v
Restricted Buyer Payment Adapter
    |
    v
Provider Agent(s)
    |
    v
Result Verification + Delivery
    |
    v
Customer Agent + Append-only Task Ledger
```

x402 is used for HTTP payment requests and settlement where supported; it is not itself a negotiation protocol or generic escrow. A2A or a provider's published interface is used for task/quote exchange. Not every agent supports either protocol, so adapters are required.

## Prototype scope

The first prototype is simulation-only:

- Mock customer payment marked as settled by a test adapter.
- Two or three mock providers with different prices, reliability, latency, and verification evidence.
- Mock quote request and counter-offer flow.
- Deterministic 50% budget controller.
- Balanced provider scoring.
- Simulated provider payment and result verification.
- Append-only task/cost records with idempotency keys.
- Scenarios for successful work, all providers over budget, provider failure, bounded retry, duplicate payment, and refund decision.

No real wallet, token transfer, paid API, live provider call, production route, or production deployment is part of this phase.

## Task lifecycle

`received -> scoped -> providers_quoted -> customer_price_presented -> customer_payment_settled -> assigned -> provider_payment_simulated -> result_received -> verified -> delivered`

Terminal/exception states include `rejected`, `provider_failed`, `refund_pending`, and `refunded`.

Quote providers before presenting the final price and collecting payment, so AgentPulse does not knowingly accept work without a viable supplier. After payment, revalidate the quote and budget before assigning.

## Payment and security boundaries

- Separate incoming customer-revenue accounting from the restricted buyer wallet.
- Private keys never enter model context.
- Deterministic policy code authorizes every outgoing payment.
- Use provider allowlists/reputation gates, low initial limits, bounded retries, and per-task/day/month caps.
- Public wallet visibility is not consent to contact or transact.
- Treat provider output as untrusted; verify it against the task contract.
- Protect provider discovery from SSRF: HTTPS-only, block private/reserved IP ranges, validate redirects and DNS resolution, and enforce time/response-size limits.
- Record settled revenue, provider cost, fees, model cost, refunds, and contribution against a unique task ID.
- Emergency stop disables all outgoing payments.

## Next implementation stages

1. **Local simulation:** run deterministic policy tests and inspect ledger output.
2. **Preview-only API:** expose the simulator on a non-production branch with mock adapters.
3. **Testnet / tiny-value integration:** only after explicit user approval; start with one network and strict limits.
4. **Limited live pilot:** only after separate approval, wallet separation, provider vetting, refund policy, and monitoring are in place.

This branch is isolated from `main`. Do not merge or deploy production without explicit approval.
