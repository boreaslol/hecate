import {
  compareTier,
  defaultModelForTier,
  getModelTier,
  isModelName,
  recommendedTierFor,
  tierAtOrBelow,
  tierRank
} from "./modelCatalog.js";
import { selectProductRoute, type ProductRouteSelection } from "./productRouting.js";
import type { EmployeePolicyRecord, SpendContext, TeamPolicyRecord } from "../types/policy.js";
import type { CombinedClassification, RouterDecisionResponse, RouterInput } from "../types/router.js";
import type { ModelName, Tier } from "../types/model.js";

interface DecideRouteParams {
  input: RouterInput;
  classification: CombinedClassification;
  employeePolicy: EmployeePolicyRecord | null;
  teamPolicy: TeamPolicyRecord | null;
  spendContext: SpendContext;
}

const highRiskIntents = new Set(["legal_finance_hr", "security_review", "customer_response"]);

export function decideRoute(params: DecideRouteParams): RouterDecisionResponse {
  if (isObserveMode(params.teamPolicy)) {
    return decideObserveRoute(params);
  }

  const { input, classification, employeePolicy, teamPolicy, spendContext } = params;
  const reasonCodes = [...classification.reason_codes];
  const requestedModel = input.requested_model;

  const reject = (code: string, message: string): RouterDecisionResponse => {
    reasonCodes.push(code);
    return buildResponse("reject", requestedModel, null, null, null, classification, reasonCodes, message);
  };

  if (!employeePolicy || !employeePolicy.enabled) {
    return reject("EMPLOYEE_DISABLED", "Employee policy is missing or disabled.");
  }

  if (teamPolicy && !teamPolicy.enabled) {
    return reject("TEAM_DISABLED", "Team policy is disabled.");
  }

  if (!isModelName(requestedModel)) {
    return reject("UNKNOWN_MODEL", "Requested model is not an allowed internal model name.");
  }

  if (classification.intent === "unsafe_or_disallowed") {
    return reject("UNSAFE_OR_DISALLOWED", "Request is not allowed by company usage policy.");
  }

  if (classification.sensitivity === "S4") {
    return reject("SECRET_DATA_REJECT", "Secret-like data is not allowed in LLM prompts.");
  }

  if (employeePolicy.blockedIntents.includes(classification.intent)) {
    return reject("INTENT_BLOCKED_FOR_EMPLOYEE", "This intent is blocked for the employee.");
  }

  const intentAllowed =
    employeePolicy.allowedIntents.includes("*") || employeePolicy.allowedIntents.includes(classification.intent);
  if (!intentAllowed) {
    reasonCodes.push("INTENT_NOT_ALLOWED_FOR_EMPLOYEE");
    return buildResponse(
      "needs_approval",
      requestedModel,
      null,
      null,
      null,
      classification,
      reasonCodes,
      "This request needs approval because the intent is not allowed for the employee."
    );
  }

  if (classification.sensitivity === "S3" && !employeePolicy.canHandleSensitive) {
    reasonCodes.push("SENSITIVE_DATA_APPROVAL_REQUIRED");
    return buildResponse(
      "needs_approval",
      requestedModel,
      null,
      null,
      null,
      classification,
      reasonCodes,
      "Regulated or HR-sensitive data needs approval for this employee."
    );
  }

  let requiredTier = recommendedTierFor(classification.intent, classification.difficulty, classification.sensitivity);
  let forcedModel: ModelName | null = null;
  if (classification.sensitivity === "S3" && employeePolicy.canHandleSensitive) {
    requiredTier = "T5";
    forcedModel = "private-sensitive-chat";
    reasonCodes.push("SENSITIVE_DATA_USE_PRIVATE_MODEL");
  }

  if (spendContext.lookupFailed) {
    reasonCodes.push("LITELLM_SPEND_LOOKUP_FAILED");
  }

  if (typeof spendContext.remainingBudgetUsd === "number" && spendContext.remainingBudgetUsd <= 0) {
    return reject("BUDGET_EXHAUSTED", "Monthly budget is exhausted.");
  }

  if (typeof spendContext.remainingTokens === "number" && spendContext.remainingTokens <= 0) {
    return reject("TOKEN_BUDGET_EXHAUSTED", "Monthly token budget is exhausted.");
  }

  let budgetTierCap: Tier | null = null;
  if (typeof spendContext.remainingTokens === "number" && spendContext.remainingTokens < 20_000) {
    budgetTierCap = "T1";
    reasonCodes.push("LOW_TOKEN_BUDGET_DOWNGRADE");
  } else if (typeof spendContext.remainingBudgetUsd === "number" && spendContext.remainingBudgetUsd < 5) {
    budgetTierCap = "T1";
    reasonCodes.push("LOW_BUDGET_DOWNGRADE");
  } else if (spendContext.source === "fallback") {
    budgetTierCap = "T1";
    reasonCodes.push("ROUTER_FALLBACK_STANDARD_MODEL");
  }

  if (budgetTierCap && compareTier(requiredTier, budgetTierCap) > 0) {
    requiredTier = budgetTierCap;
    forcedModel = null;
  }

  if (requiredTier === "T4" && !employeePolicy.canUseReasoning && employeePolicy.permissionLevel !== "P4") {
    reasonCodes.push("REASONING_NOT_ALLOWED");
    requiredTier = classification.risk === "R2" || classification.risk === "R3" ? requiredTier : "T3";
    if (classification.risk === "R2" || classification.risk === "R3") {
      return buildResponse(
        "needs_approval",
        requestedModel,
        null,
        null,
        null,
        classification,
        reasonCodes,
        "Reasoning-tier access needs approval for this employee."
      );
    }
  }

  if (compareTier(requiredTier, employeePolicy.maxTier) > 0) {
    reasonCodes.push("EMPLOYEE_MAX_TIER_CAP");
    if (
      classification.risk === "R2" ||
      classification.risk === "R3" ||
      classification.difficulty === "L4" ||
      highRiskIntents.has(classification.intent)
    ) {
      return buildResponse(
        "needs_approval",
        requestedModel,
        null,
        null,
        null,
        classification,
        reasonCodes,
        "The task needs a higher model tier than the employee may use."
      );
    }
    requiredTier = tierAtOrBelow(requiredTier, employeePolicy.maxTier);
    forcedModel = null;
  }

  if (classification.risk === "R3") {
    reasonCodes.push("CRITICAL_RISK_APPROVAL_REQUIRED");
    return buildResponse(
      "needs_approval",
      requestedModel,
      null,
      null,
      null,
      classification,
      reasonCodes,
      "Critical-risk requests need human approval."
    );
  }

  return routeByTier(input, requestedModel, requiredTier, forcedModel, classification, reasonCodes);
}

function decideObserveRoute(params: DecideRouteParams): RouterDecisionResponse {
  const { input, classification, employeePolicy, teamPolicy, spendContext } = params;
  const requestedModel = input.requested_model;
  const reasonCodes = [...classification.reason_codes, "POLICY_OBSERVE_MODE"];

  if (!employeePolicy) {
    reasonCodes.push("EMPLOYEE_POLICY_MISSING_OBSERVE_WARNING");
  } else if (!employeePolicy.enabled) {
    reasonCodes.push("EMPLOYEE_DISABLED_OBSERVE_WARNING");
  }

  if (teamPolicy && !teamPolicy.enabled) {
    reasonCodes.push("TEAM_DISABLED_OBSERVE_WARNING");
  }

  if (classification.intent === "unsafe_or_disallowed") {
    reasonCodes.push("UNSAFE_OR_DISALLOWED_OBSERVE_WARNING");
  }

  if (classification.sensitivity === "S4") {
    reasonCodes.push("SECRET_DATA_OBSERVE_WARNING");
  }

  if (employeePolicy?.blockedIntents.includes(classification.intent)) {
    reasonCodes.push("INTENT_BLOCKED_OBSERVE_WARNING");
  }

  const intentAllowed =
    !employeePolicy ||
    employeePolicy.allowedIntents.includes("*") ||
    employeePolicy.allowedIntents.includes(classification.intent);
  if (!intentAllowed) {
    reasonCodes.push("INTENT_NOT_ALLOWED_OBSERVE_WARNING");
  }

  if (classification.sensitivity === "S3" && !employeePolicy?.canHandleSensitive) {
    reasonCodes.push("SENSITIVE_DATA_OBSERVE_WARNING");
  }

  if (spendContext.lookupFailed) {
    reasonCodes.push("LITELLM_SPEND_LOOKUP_FAILED");
  }

  if (typeof spendContext.remainingBudgetUsd === "number" && spendContext.remainingBudgetUsd <= 0) {
    reasonCodes.push("BUDGET_EXHAUSTED_OBSERVE_WARNING");
  }

  if (typeof spendContext.remainingTokens === "number" && spendContext.remainingTokens <= 0) {
    reasonCodes.push("TOKEN_BUDGET_EXHAUSTED_OBSERVE_WARNING");
  } else if (typeof spendContext.remainingTokens === "number" && spendContext.remainingTokens < 20_000) {
    reasonCodes.push("LOW_TOKEN_BUDGET_OBSERVE_WARNING");
  } else if (typeof spendContext.remainingBudgetUsd === "number" && spendContext.remainingBudgetUsd < 5) {
    reasonCodes.push("LOW_BUDGET_OBSERVE_WARNING");
  } else if (spendContext.source === "fallback") {
    reasonCodes.push("ROUTER_FALLBACK_OBSERVE_WARNING");
  }

  if (classification.risk === "R3") {
    reasonCodes.push("CRITICAL_RISK_OBSERVE_WARNING");
  }

  if (!isModelName(requestedModel)) {
    reasonCodes.push("UNKNOWN_MODEL_OBSERVE_REWRITE");
    const selectedRoute = selectProductRoute(input, "standard-chat", classification);
    reasonCodes.push(...selectedRoute.reasonCodes);
    return buildResponse(
      "rewrite_model",
      requestedModel,
      "standard-chat",
      "T1",
      selectedRoute,
      classification,
      reasonCodes,
      "Observe mode: unknown model was rewritten instead of rejected."
    );
  }

  const requestedTier = getModelTier(requestedModel);
  const recommendedTier = recommendedTierFor(classification.intent, classification.difficulty, classification.sensitivity);
  const maxTier = employeePolicy?.maxTier ?? teamPolicy?.defaultMaxTier ?? "T1";

  if (requestedTier === "T4" && !employeePolicy?.canUseReasoning && employeePolicy?.permissionLevel !== "P4") {
    reasonCodes.push("REASONING_OBSERVE_WARNING");
  }

  if (compareTier(requestedTier, maxTier) > 0) {
    reasonCodes.push("EMPLOYEE_MAX_TIER_OBSERVE_WARNING");
  }

  if (compareTier(requestedTier, recommendedTier) > 0) {
    reasonCodes.push("USER_SELECTED_HIGHER_THAN_RECOMMENDED");
  } else if (compareTier(requestedTier, recommendedTier) < 0) {
    reasonCodes.push("USER_SELECTED_LOWER_THAN_RECOMMENDED");
  }

  reasonCodes.push("USER_SELECTED_MODEL_PRESERVED");
  const selectedRoute = selectProductRoute(input, requestedModel, classification);
  reasonCodes.push(...selectedRoute.reasonCodes);

  return buildResponse(
    "allow",
    requestedModel,
    requestedModel,
    requestedTier,
    selectedRoute,
    classification,
    reasonCodes,
    "Observe mode: selected model is preserved and only warnings are recorded."
  );
}

function routeByTier(
  input: RouterInput,
  requestedModel: string,
  requiredTier: Tier,
  forcedModel: ModelName | null,
  classification: CombinedClassification,
  reasonCodes: string[]
): RouterDecisionResponse {
  const requestedModelName = isModelName(requestedModel) ? requestedModel : defaultModelForTier(requiredTier);
  const requestedTier = getModelTier(requestedModelName);
  const routedModel = forcedModel ?? defaultModelForTier(requiredTier);
  const routedTier = forcedModel ? getModelTier(forcedModel) : requiredTier;
  const selectedRoute = selectProductRoute(input, routedModel, classification);
  reasonCodes.push(...selectedRoute.reasonCodes);

  if (forcedModel && requestedModel !== forcedModel) {
    return buildResponse(
      "rewrite_model",
      requestedModel,
      routedModel,
      routedTier,
      selectedRoute,
      classification,
      reasonCodes,
      "Request is routed to the private sensitive model."
    );
  }

  if (compareTier(requestedTier, requiredTier) > 0) {
    reasonCodes.push("REQUESTED_MODEL_TOO_EXPENSIVE_FOR_TASK");
    return buildResponse(
      "downgrade",
      requestedModel,
      routedModel,
      routedTier,
      selectedRoute,
      classification,
      reasonCodes,
      "Request is allowed with a lower-cost internal model."
    );
  }

  if (compareTier(requestedTier, requiredTier) < 0) {
    reasonCodes.push("TASK_REQUIRES_STRONGER_MODEL");
    return buildResponse(
      "upgrade",
      requestedModel,
      routedModel,
      routedTier,
      selectedRoute,
      classification,
      reasonCodes,
      "Request is allowed with a stronger internal model."
    );
  }

  return buildResponse(
    "allow",
    requestedModel,
    requestedModelName,
    requestedTier,
    selectedRoute,
    classification,
    reasonCodes,
    "Request is allowed."
  );
}

function isObserveMode(teamPolicy: TeamPolicyRecord | null): boolean {
  return teamPolicy?.sensitivePolicy.enforcementMode === "observe";
}

function buildResponse(
  decision: RouterDecisionResponse["decision"],
  requestedModel: string,
  routedModel: ModelName | null,
  routedTier: Tier | null,
  productRoute: ProductRouteSelection | null,
  classification: CombinedClassification,
  reasonCodes: string[],
  humanMessage: string
): RouterDecisionResponse {
  return {
    decision,
    requested_model: requestedModel,
    routed_model: routedModel,
    routed_tier: routedTier,
    execution_model: productRoute?.executionModel ?? null,
    routing_profile: productRoute?.routingProfile ?? null,
    route_variant: productRoute?.routeVariant ?? null,
    route_tags: productRoute?.routeTags ?? [],
    intent: classification.intent,
    difficulty: classification.difficulty,
    sensitivity: classification.sensitivity,
    risk: classification.risk,
    confidence: Number(classification.confidence.toFixed(3)),
    reason_codes: [...new Set(reasonCodes)],
    human_message: humanMessage,
    controls: controlsFor(routedTier, classification)
  };
}

function controlsFor(tier: Tier | null, classification: CombinedClassification) {
  const rank = tier ? tierRank[tier] : 1;
  const max_tokens = rank <= 1 ? 2048 : rank === 2 ? 4096 : 8192;
  const lowTemperatureIntents = new Set(["simple_code", "code_debug", "data_analysis", "security_review"]);
  const temperature = lowTemperatureIntents.has(classification.intent) ? 0.2 : 0.7;
  const audit_required =
    ["S2", "S3", "S4"].includes(classification.sensitivity) || ["R2", "R3"].includes(classification.risk);

  return { max_tokens, temperature, audit_required };
}
