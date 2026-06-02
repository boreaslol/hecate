import type { EmployeePolicyRecord, SpendContext, TeamPolicyRecord } from "../types/policy.js";
import type { CombinedClassification, Intent, Difficulty, Sensitivity, Risk, RouterInput } from "../types/router.js";

export function employeePolicy(overrides: Partial<EmployeePolicyRecord> = {}): EmployeePolicyRecord {
  return {
    employeeId: "u_eng_001",
    employeeEmail: "eng@example.com",
    teamId: "engineering",
    role: "software_engineer",
    permissionLevel: "P2",
    maxTier: "T3",
    monthlyBudgetUsd: 100,
    monthlyTokenBudget: 1_000_000,
    canHandleSensitive: false,
    canUseReasoning: false,
    allowedIntents: [
      "general_qa",
      "writing_polish",
      "translation",
      "summarization",
      "knowledge_lookup",
      "simple_code",
      "code_debug",
      "system_design",
      "security_review"
    ],
    blockedIntents: ["legal_finance_hr"],
    allowedCapabilities: [],
    blockedCapabilities: [],
    modelOverrides: {},
    mediaQuota: {},
    enabled: true,
    ...overrides
  };
}

export function teamPolicy(overrides: Partial<TeamPolicyRecord> = {}): TeamPolicyRecord {
  return {
    teamId: "engineering",
    teamName: "Engineering",
    defaultMaxTier: "T3",
    teamBudgetUsd: 5000,
    monthlyTokenBudget: 10_000_000,
    allowedProviders: ["openai", "anthropic", "azure"],
    blockedProvidersForSensitiveData: ["openai", "anthropic"],
    auditRequiredFor: ["security_review", "S2", "S3"],
    sensitivePolicy: { s3Model: "private-sensitive-chat", s4: "reject" },
    allowedCapabilities: ["*"],
    blockedCapabilities: [],
    mediaQuota: {
      "*": { monthlyRequests: 100, monthlyTokens: 1_000_000, maxInputBytes: 10_000_000, maxOutputFiles: 4 }
    },
    mediaAuditPolicy: {
      persistMedia: true,
      storage: "local",
      storageDir: "/tmp/policy-router-media-audit",
      retainDays: 30,
      storePromptExcerpt: false
    },
    enabled: true,
    ...overrides
  };
}

export function routerInput(overrides: Partial<RouterInput> = {}): RouterInput {
  return {
    request_id: "req_test_001",
    employee_id: "u_eng_001",
    employee_email: "eng@example.com",
    team_id: "engineering",
    requested_model: "standard-chat",
    messages: [{ role: "user", content: "hello" }],
    ...overrides
  };
}

export function classification(overrides: Partial<CombinedClassification> = {}): CombinedClassification {
  return {
    intent: "general_qa" as Intent,
    difficulty: "L1" as Difficulty,
    sensitivity: "S0" as Sensitivity,
    risk: "R0" as Risk,
    confidence: 0.8,
    reason_codes: ["TEST_CLASSIFICATION"],
    ...overrides
  };
}

export function spendContext(overrides: Partial<SpendContext> = {}): SpendContext {
  return {
    monthlySpendUsd: 10,
    remainingBudgetUsd: 90,
    monthlyTokensUsed: 1000,
    remainingTokens: 999000,
    source: "request",
    lookupFailed: false,
    ...overrides
  };
}
