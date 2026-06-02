import type { Intent } from "./router.js";
import type { Tier } from "./model.js";
import type { MediaCapability, MediaQuotaMap, MediaAuditPolicy } from "./capability.js";

export interface EmployeePolicyRecord {
  id?: string;
  employeeId: string;
  employeeEmail?: string | null;
  teamId: string;
  role?: string | null;
  permissionLevel: string;
  maxTier: Tier;
  monthlyBudgetUsd: number;
  monthlyTokenBudget: number;
  canHandleSensitive: boolean;
  canUseReasoning: boolean;
  allowedIntents: (Intent | "*")[];
  blockedIntents: Intent[];
  allowedCapabilities: (MediaCapability | "*")[];
  blockedCapabilities: MediaCapability[];
  modelOverrides: Record<string, unknown>;
  mediaQuota: MediaQuotaMap;
  enabled: boolean;
}

export interface TeamPolicyRecord {
  id?: string;
  teamId: string;
  teamName: string;
  defaultMaxTier: Tier;
  teamBudgetUsd: number;
  monthlyTokenBudget: number;
  allowedProviders: string[];
  blockedProvidersForSensitiveData: string[];
  auditRequiredFor: string[];
  sensitivePolicy: Record<string, unknown>;
  allowedCapabilities: (MediaCapability | "*")[];
  blockedCapabilities: MediaCapability[];
  mediaQuota: MediaQuotaMap;
  mediaAuditPolicy: MediaAuditPolicy;
  enabled: boolean;
}

export interface SpendContext {
  monthlySpendUsd?: number;
  remainingBudgetUsd?: number;
  monthlyTokensUsed?: number;
  remainingTokens?: number;
  source: "litellm" | "request" | "fallback";
  lookupFailed: boolean;
}
