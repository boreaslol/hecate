import type { PrismaClient } from "@prisma/client";
import type { EmployeePolicyRecord, TeamPolicyRecord } from "../types/policy.js";
import { isTier } from "./modelCatalog.js";
import type { Intent } from "../types/router.js";
import type { MediaCapability } from "../types/capability.js";

export async function loadEmployeePolicy(
  prisma: PrismaClient,
  employeeId: string
): Promise<EmployeePolicyRecord | null> {
  const record = await prisma.employeePolicy.findUnique({ where: { employeeId } });
  return record ? normalizeEmployeePolicy(record) : null;
}

export async function loadTeamPolicy(prisma: PrismaClient, teamId: string): Promise<TeamPolicyRecord | null> {
  const record = await prisma.teamPolicy.findUnique({ where: { teamId } });
  return record ? normalizeTeamPolicy(record) : null;
}

export function normalizeEmployeePolicy(record: Record<string, unknown>): EmployeePolicyRecord {
  const maxTier = String(record.maxTier);
  return {
    id: String(record.id ?? ""),
    employeeId: String(record.employeeId),
    employeeEmail: nullableString(record.employeeEmail),
    teamId: String(record.teamId),
    role: nullableString(record.role),
    permissionLevel: String(record.permissionLevel),
    maxTier: isTier(maxTier) ? maxTier : "T1",
    monthlyBudgetUsd: Number(record.monthlyBudgetUsd),
    monthlyTokenBudget: normalizeNumber(record.monthlyTokenBudget, 1_000_000),
    canHandleSensitive: Boolean(record.canHandleSensitive),
    canUseReasoning: Boolean(record.canUseReasoning),
    allowedIntents: normalizeStringArray(record.allowedIntents) as (Intent | "*")[],
    blockedIntents: normalizeStringArray(record.blockedIntents) as Intent[],
    allowedCapabilities: normalizeStringArray(record.allowedCapabilities) as (MediaCapability | "*")[],
    blockedCapabilities: normalizeStringArray(record.blockedCapabilities) as MediaCapability[],
    modelOverrides: normalizeObject(record.modelOverrides),
    mediaQuota: normalizeObject(record.mediaQuota) as EmployeePolicyRecord["mediaQuota"],
    enabled: Boolean(record.enabled)
  };
}

export function normalizeTeamPolicy(record: Record<string, unknown>): TeamPolicyRecord {
  const defaultMaxTier = String(record.defaultMaxTier);
  return {
    id: String(record.id ?? ""),
    teamId: String(record.teamId),
    teamName: String(record.teamName),
    defaultMaxTier: isTier(defaultMaxTier) ? defaultMaxTier : "T1",
    teamBudgetUsd: Number(record.teamBudgetUsd),
    monthlyTokenBudget: normalizeNumber(record.monthlyTokenBudget, 10_000_000),
    allowedProviders: normalizeStringArray(record.allowedProviders),
    blockedProvidersForSensitiveData: normalizeStringArray(record.blockedProvidersForSensitiveData),
    auditRequiredFor: normalizeStringArray(record.auditRequiredFor),
    sensitivePolicy: normalizeObject(record.sensitivePolicy),
    allowedCapabilities: normalizeStringArray(record.allowedCapabilities) as (MediaCapability | "*")[],
    blockedCapabilities: normalizeStringArray(record.blockedCapabilities) as MediaCapability[],
    mediaQuota: normalizeObject(record.mediaQuota) as TeamPolicyRecord["mediaQuota"],
    mediaAuditPolicy: normalizeMediaAuditPolicy(record.mediaAuditPolicy),
    enabled: Boolean(record.enabled)
  };
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function normalizeObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function normalizeNumber(value: unknown, fallback: number): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : fallback;
}

function normalizeMediaAuditPolicy(value: unknown) {
  const object = normalizeObject(value);
  return {
    persistMedia: object.persistMedia !== false,
    storage: typeof object.storage === "string" ? object.storage : "local",
    storageDir: typeof object.storageDir === "string" ? object.storageDir : undefined,
    retainDays: normalizeOptionalNumber(object.retainDays),
    storePromptExcerpt: object.storePromptExcerpt === true
  };
}

function normalizeOptionalNumber(value: unknown): number | undefined {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : undefined;
}
