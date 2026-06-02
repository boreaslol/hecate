import { Prisma, type PrismaClient } from "@prisma/client";
import { hashPrompt, sanitizePrompt } from "./auditLog.js";
import type { MediaAuditWriteInput } from "../types/audit.js";

export async function writeMediaAuditLog(
  prisma: PrismaClient,
  audit: MediaAuditWriteInput,
  enablePromptAudit: boolean
): Promise<void> {
  const prompt = audit.input.prompt_text ?? "";
  const canStorePrompt = enablePromptAudit && audit.decision.sensitivity !== "S4";

  await prisma.mediaAuditLog.create({
    data: {
      requestId: audit.input.request_id,
      employeeId: audit.input.employee_id,
      teamId: audit.input.team_id,
      apiKeyHash: audit.input.api_key_hash ?? null,
      capability: audit.input.capability,
      provider: audit.input.provider,
      requestedModel: audit.input.requested_model,
      routedModel: audit.decision.routed_model,
      decision: audit.decision.decision,
      sensitivity: audit.decision.sensitivity,
      risk: audit.decision.risk,
      reasonCodes: audit.decision.reason_codes as Prisma.InputJsonValue,
      humanMessage: audit.decision.human_message,
      controls: audit.decision.controls as unknown as Prisma.InputJsonValue,
      monthlyRequestCount: audit.input.monthly_request_count,
      monthlyRequestLimit: audit.decision.controls.monthly_request_limit,
      promptHash: prompt ? hashPrompt(prompt) : null,
      promptLength: prompt.length,
      promptExcerpt: canStorePrompt ? sanitizePrompt(prompt) : null,
      inputMediaRefs: (audit.input.input_media_refs ?? []) as Prisma.InputJsonValue,
      outputMediaRefs: (audit.input.output_media_refs ?? []) as Prisma.InputJsonValue,
      mediaStorage: audit.decision.controls.media_storage as unknown as Prisma.InputJsonValue,
      latencyMs: audit.latencyMs
    }
  });
}
