const ERC8004_TYPE = "https://eips.ethereum.org/EIPS/eip-8004#registration-v1";

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Deterministic, low-stakes structural audit.
 * This is not a security certification or a trust score.
 */
export function auditAgentRegistration(registration) {
  const findings = [];
  const add = (id, status, message) => findings.push({ id, status, message });

  if (!registration || typeof registration !== "object" || Array.isArray(registration)) {
    return {
      schema: "agentpulse.audit.v0",
      valid: false,
      score: 0,
      verdict: "invalid_input",
      findings: [{ id: "registration.object", status: "fail", message: "Expected a JSON object." }],
    };
  }

  const nameOk = typeof registration.name === "string" && registration.name.trim().length > 0;
  add("identity.name", nameOk ? "pass" : "fail", nameOk ? "Agent name is present." : "A non-empty name is required.");

  const descriptionOk = typeof registration.description === "string" && registration.description.trim().length > 0;
  add("identity.description", descriptionOk ? "pass" : "warn", descriptionOk ? "Description is present." : "Description is missing.");

  const typeOk = registration.type === ERC8004_TYPE;
  add("erc8004.type", typeOk ? "pass" : "warn", typeOk ? "Recognised ERC-8004 registration type." : "Registration does not declare the ERC-8004 registration-v1 type.");

  const services = Array.isArray(registration.services) ? registration.services : [];
  add("services.present", services.length > 0 ? "pass" : "warn", services.length > 0 ? `${services.length} service endpoint(s) declared.` : "No service endpoints are declared.");

  const serviceNames = services.map((service) => String(service?.name || "").toLowerCase());
  const a2aService = services.find((service) => ["a2a", "agent2agent"].includes(String(service?.name || "").toLowerCase()));
  const mcpService = services.find((service) => String(service?.name || "").toLowerCase() === "mcp");
  const x402Service = services.find((service) => String(service?.name || "").toLowerCase() === "x402");

  add("discovery.a2a", a2aService ? "pass" : "warn", a2aService ? "An A2A service is advertised." : "No A2A service is advertised.");
  add("discovery.mcp", mcpService ? "pass" : "info", mcpService ? "An MCP service is advertised." : "No MCP service is advertised.");

  const urls = services.map((service) => ({
    name: String(service?.name || "unnamed"),
    endpoint: service?.endpoint,
  }));
  const invalidEndpoints = urls.filter(({ endpoint }) => !isHttpsUrl(endpoint));
  add(
    "services.https",
    invalidEndpoints.length === 0 && urls.length > 0 ? "pass" : invalidEndpoints.length > 0 ? "fail" : "warn",
    invalidEndpoints.length === 0 && urls.length > 0
      ? "All declared service endpoints use HTTPS."
      : invalidEndpoints.length > 0
        ? `${invalidEndpoints.length} endpoint(s) are missing a valid HTTPS URL.`
        : "No endpoints available to check."
  );

  const x402Advertised = registration.x402Support === true || Boolean(x402Service);
  add("payments.x402", x402Advertised ? "pass" : "info", x402Advertised ? "x402 support is advertised; this audit does not verify payment settlement." : "No x402 support is advertised.");

  const activeOk = registration.active !== false;
  add("status.active", activeOk ? "pass" : "warn", activeOk ? "Registration is not marked inactive." : "Registration is explicitly marked inactive.");

  const weights = { pass: 1, warn: 0.5, info: 0.5, fail: 0 };
  const score = Math.round((findings.reduce((sum, item) => sum + weights[item.status], 0) / findings.length) * 100);
  const valid = nameOk && invalidEndpoints.length === 0;
  const verdict = !valid ? "needs_attention" : score >= 80 ? "well_formed" : "partially_complete";

  return {
    schema: "agentpulse.audit.v0",
    audited_at: new Date().toISOString(),
    valid,
    score,
    verdict,
    counts: {
      pass: findings.filter((item) => item.status === "pass").length,
      warn: findings.filter((item) => item.status === "warn").length,
      info: findings.filter((item) => item.status === "info").length,
      fail: findings.filter((item) => item.status === "fail").length,
    },
    advertised: {
      a2a: Boolean(a2aService),
      mcp: Boolean(mcpService),
      x402: x402Advertised,
      serviceNames,
    },
    endpoints: urls,
    findings,
    limitations: [
      "This is a structural metadata audit, not a security review.",
      "It does not contact the advertised endpoints.",
      "It does not verify wallet ownership, x402 settlement, agent identity, uptime, or service quality.",
      "A high score is not a trust guarantee or certification.",
    ],
  };
}

export function validateAuditRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  if (!body.registration || typeof body.registration !== "object" || Array.isArray(body.registration)) {
    return { ok: false, error: "A registration JSON object is required in 'registration'." };
  }
  const bytes = Buffer.byteLength(JSON.stringify(body.registration), "utf8");
  if (bytes > 48 * 1024) return { ok: false, error: "Registration exceeds the 48 KB limit." };
  return { ok: true };
}
