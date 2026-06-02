import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { AuditWriteInput } from "../types/audit.js";

export function hashPrompt(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function sanitizePrompt(text: string): string {
  return text
    .replace(/(api[_ -]?key|openai_api_key|aws_secret_access_key)\s*[:=]\s*["']?[^"'\s]+/gi, "$1=[REDACTED]")
    .replace(/(password|token|secret)\s*[:=]\s*["']?[^"'\s]+/gi, "$1=[REDACTED]")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[REDACTED_PRIVATE_KEY]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\b1[3-9]\d{9}\b/g, "[REDACTED_PHONE]")
    .slice(0, 1000);
}

export async function writeAuditLog(prisma: PrismaClient, audit: AuditWriteInput, enablePromptAudit: boolean): Promise<void> {
  const latestUserTextHash = audit.latestUserText ? hashPrompt(audit.latestUserText) : null;
  const canStorePrompt = enablePromptAudit && audit.decision.sensitivity !== "S4";
  const promptExcerpt = canStorePrompt ? sanitizePrompt(audit.latestUserText) : null;

  await prisma.routerAuditLog.create({
    data: {
      requestId: audit.input.request_id,
      litellmCallId: audit.input.litellm_call_id ?? null,
      employeeId: audit.input.employee_id,
      teamId: audit.input.team_id,
      apiKeyHash: audit.input.api_key_hash ?? null,
      requestedModel: audit.decision.requested_model,
      routedModel: audit.decision.routed_model,
      executionModel: audit.decision.execution_model,
      routingProfile: audit.decision.routing_profile,
      routeVariant: audit.decision.route_variant,
      routeTags: audit.decision.route_tags as Prisma.InputJsonValue,
      decision: audit.decision.decision,
      intent: audit.decision.intent,
      difficulty: audit.decision.difficulty,
      sensitivity: audit.decision.sensitivity,
      risk: audit.decision.risk,
      confidence: audit.decision.confidence,
      reasonCodes: audit.decision.reason_codes as Prisma.InputJsonValue,
      humanMessage: audit.decision.human_message,
      controls: audit.decision.controls as unknown as Prisma.InputJsonValue,
      monthlySpendUsd: audit.spendContext.monthlySpendUsd,
      remainingBudgetUsd: audit.spendContext.remainingBudgetUsd,
      monthlyTokensUsed: audit.spendContext.monthlyTokensUsed,
      remainingTokens: audit.spendContext.remainingTokens,
      latestUserTextHash,
      latestUserTextLength: audit.latestUserText.length,
      promptExcerpt,
      latencyMs: audit.latencyMs
    }
  });
}
