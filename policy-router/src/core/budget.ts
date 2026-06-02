import type { LiteLLMClient } from "./litellmClient.js";
import type { EmployeePolicyRecord, SpendContext } from "../types/policy.js";
import type { RouterInput } from "../types/router.js";

export interface ComputeSpendOptions {
  input: RouterInput;
  employeePolicy: EmployeePolicyRecord | null;
  litellmClient: LiteLLMClient;
  now?: Date;
  timeZone?: string;
}

export async function computeSpendContext(options: ComputeSpendOptions): Promise<SpendContext> {
  const { input, employeePolicy, litellmClient } = options;
  const monthlyBudget = employeePolicy?.monthlyBudgetUsd;
  const monthlyTokenBudget = employeePolicy?.monthlyTokenBudget;

  if (!employeePolicy || typeof monthlyBudget !== "number") {
    return requestOrFallback(input, undefined, true);
  }

  const { startDate, endDate } = currentMonthRange(options.now ?? new Date(), options.timeZone ?? "UTC");
  const activity = await litellmClient.getUserDailyActivity(input.employee_id, startDate, endDate);
  if (activity.ok) {
    const spend = extractSpend(activity.data);
    const tokens = extractTokenUsage(activity.data);
    if (typeof spend === "number" || typeof tokens === "number") {
      return {
        monthlySpendUsd: spend,
        remainingBudgetUsd: typeof spend === "number" ? monthlyBudget - spend : undefined,
        monthlyTokensUsed: tokens,
        remainingTokens:
          typeof monthlyTokenBudget === "number" && typeof tokens === "number" ? monthlyTokenBudget - tokens : undefined,
        source: "litellm",
        lookupFailed: false
      };
    }
  }

  const userInfo = await litellmClient.getUserInfo(input.employee_id);
  if (userInfo.ok) {
    const spend = extractSpend(userInfo.data);
    if (typeof spend === "number") {
      return {
        monthlySpendUsd: spend,
        remainingBudgetUsd: monthlyBudget - spend,
        source: "litellm",
        lookupFailed: false
      };
    }
  }

  if (input.team_id) {
    await litellmClient.getTeamInfo(input.team_id).catch(() => undefined);
  }

  return requestOrFallback(input, monthlyBudget, true);
}

function requestOrFallback(input: RouterInput, monthlyBudget: number | undefined, lookupFailed: boolean): SpendContext {
  if (
    typeof input.remaining_budget_usd === "number" ||
    typeof input.monthly_spend_usd === "number" ||
    typeof input.remaining_tokens === "number" ||
    typeof input.monthly_tokens_used === "number"
  ) {
    const monthlySpendUsd = input.monthly_spend_usd;
    const remainingBudgetUsd =
      typeof input.remaining_budget_usd === "number"
        ? input.remaining_budget_usd
        : typeof monthlyBudget === "number" && typeof monthlySpendUsd === "number"
          ? monthlyBudget - monthlySpendUsd
          : undefined;
    return {
      monthlySpendUsd,
      remainingBudgetUsd,
      monthlyTokensUsed: input.monthly_tokens_used,
      remainingTokens: input.remaining_tokens,
      source: "request",
      lookupFailed
    };
  }
  return { source: "fallback", lookupFailed };
}

export function extractSpend(data: unknown): number | undefined {
  if (!data || typeof data !== "object") return undefined;
  const obj = data as Record<string, unknown>;
  const directSpend = asNumber(obj.spend);
  if (directSpend !== undefined) return directSpend;

  const metadata = obj.metadata as Record<string, unknown> | undefined;
  const metadataSpend = asNumber(metadata?.total_spend);
  if (metadataSpend !== undefined) return metadataSpend;

  const userInfo = obj.user_info as Record<string, unknown> | undefined;
  const userSpend = asNumber(userInfo?.spend);
  if (userSpend !== undefined) return userSpend;

  const teamInfo = obj.team_info as Record<string, unknown> | undefined;
  const teamSpend = asNumber(teamInfo?.spend);
  if (teamSpend !== undefined) return teamSpend;

  const results = obj.results;
  if (Array.isArray(results)) {
    const total = results.reduce((sum, item) => {
      if (!item || typeof item !== "object") return sum;
      const metrics = (item as Record<string, unknown>).metrics as Record<string, unknown> | undefined;
      return sum + (asNumber(metrics?.spend) ?? 0);
    }, 0);
    return total;
  }

  return undefined;
}

export function extractTokenUsage(data: unknown): number | undefined {
  if (!data || typeof data !== "object") return undefined;
  const obj = data as Record<string, unknown>;
  const direct = asNumber(obj.total_tokens);
  if (direct !== undefined) return direct;

  const metrics = obj.metrics as Record<string, unknown> | undefined;
  const metricsTokens = asNumber(metrics?.total_tokens);
  if (metricsTokens !== undefined) return metricsTokens;

  const usage = obj.usage as Record<string, unknown> | undefined;
  const usageTokens = asNumber(usage?.total_tokens);
  if (usageTokens !== undefined) return usageTokens;

  const results = obj.results;
  if (Array.isArray(results)) {
    const total = results.reduce((sum, item) => {
      if (!item || typeof item !== "object") return sum;
      const itemObj = item as Record<string, unknown>;
      const itemMetrics = itemObj.metrics as Record<string, unknown> | undefined;
      return sum + (asNumber(itemMetrics?.total_tokens) ?? 0);
    }, 0);
    return total;
  }

  return undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function currentMonthRange(now: Date, timeZone: string): { startDate: string; endDate: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, part) => {
      if (part.type !== "literal") acc[part.type] = part.value;
      return acc;
    }, {});

  return {
    startDate: `${parts.year}-${parts.month}-01`,
    endDate: `${parts.year}-${parts.month}-${parts.day}`
  };
}
