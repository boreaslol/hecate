import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";
import { decryptJson, encryptJson } from "./cryptoBox.js";
import { hashPrompt, sanitizePrompt } from "./auditLog.js";
import { normalizeContentToText } from "./extractMessages.js";
import type { RouterDecisionResponse, RouterInput, RouterMessage } from "../types/router.js";

interface InteractionRequestInput {
  input: RouterInput;
  decision: RouterDecisionResponse;
  latestUserText: string;
  latencyMs: number;
}

export interface InteractionEventInput {
  request_id: string;
  litellm_call_id?: string;
  status: "success" | "failure";
  model?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  latency_ms?: number;
  response?: unknown;
  error?: unknown;
  metadata?: Record<string, unknown>;
}

export async function writeInteractionRequest(
  prisma: PrismaClient,
  payload: InteractionRequestInput,
  config: AppConfig
): Promise<void> {
  if (!config.STORE_FULL_INTERACTIONS) return;

  const { input, decision, latestUserText, latencyMs } = payload;
  const retentionUntil = new Date(Date.now() + config.INTERACTION_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const requestBodyEncrypted = encryptJson(
    {
      messages: input.messages,
      metadata: input.metadata ?? {},
      requested_model: input.requested_model
    },
    config.LLM_INTERACTION_ENCRYPTION_KEY
  );

  const interaction = await prisma.llmInteraction.upsert({
    where: { requestId: input.request_id },
    update: {
      litellmCallId: input.litellm_call_id ?? undefined,
      employeeId: input.employee_id,
      teamId: input.team_id,
      apiKeyHash: input.api_key_hash ?? null,
      clientApp: typeof input.metadata?.client_app === "string" ? input.metadata.client_app : null,
      channel: typeof input.metadata?.channel === "string" ? input.metadata.channel : null,
      userAgent: typeof input.metadata?.user_agent === "string" ? input.metadata.user_agent : null,
      requestedModel: decision.requested_model,
      routedModel: decision.routed_model,
      executionModel: decision.execution_model,
      routingProfile: decision.routing_profile,
      routeVariant: decision.route_variant,
      routeTags: decision.route_tags as Prisma.InputJsonValue,
      decision: decision.decision,
      intent: decision.intent,
      difficulty: decision.difficulty,
      sensitivity: decision.sensitivity,
      risk: decision.risk,
      reasonCodes: decision.reason_codes as Prisma.InputJsonValue,
      promptHash: latestUserText ? hashPrompt(latestUserText) : null,
      promptLength: latestUserText.length,
      requestRedactedPreview: latestUserText ? sanitizePrompt(latestUserText).slice(0, 2000) : null,
      requestBodyEncrypted: requestBodyEncrypted as unknown as Prisma.InputJsonValue,
      latencyMs,
      retentionUntil
    },
    create: {
      requestId: input.request_id,
      litellmCallId: input.litellm_call_id ?? null,
      employeeId: input.employee_id,
      teamId: input.team_id,
      apiKeyHash: input.api_key_hash ?? null,
      clientApp: typeof input.metadata?.client_app === "string" ? input.metadata.client_app : null,
      channel: typeof input.metadata?.channel === "string" ? input.metadata.channel : null,
      userAgent: typeof input.metadata?.user_agent === "string" ? input.metadata.user_agent : null,
      requestedModel: decision.requested_model,
      routedModel: decision.routed_model,
      executionModel: decision.execution_model,
      routingProfile: decision.routing_profile,
      routeVariant: decision.route_variant,
      routeTags: decision.route_tags as Prisma.InputJsonValue,
      decision: decision.decision,
      intent: decision.intent,
      difficulty: decision.difficulty,
      sensitivity: decision.sensitivity,
      risk: decision.risk,
      reasonCodes: decision.reason_codes as Prisma.InputJsonValue,
      promptHash: latestUserText ? hashPrompt(latestUserText) : null,
      promptLength: latestUserText.length,
      requestRedactedPreview: latestUserText ? sanitizePrompt(latestUserText).slice(0, 2000) : null,
      requestBodyEncrypted: requestBodyEncrypted as unknown as Prisma.InputJsonValue,
      latencyMs,
      retentionUntil
    }
  });

  await prisma.llmInteractionMessage.deleteMany({ where: { interactionId: interaction.id } });
  if (input.messages.length > 0) {
    await prisma.llmInteractionMessage.createMany({
      data: input.messages.map((message, index) => serializeMessage(interaction.id, message, index, config))
    });
  }
}

export async function updateInteractionEvent(
  prisma: PrismaClient,
  event: InteractionEventInput,
  config: AppConfig
): Promise<void> {
  if (!config.STORE_FULL_INTERACTIONS) return;

  const responsePreview = event.response ? extractResponsePreview(event.response) : null;
  const policyMetadata = policyMetadataFromEvent(event.metadata);
  const updateData: Prisma.LlmInteractionUpdateInput = {
    litellmCallId: event.litellm_call_id ?? undefined,
    status: event.status,
    routedModel: event.model ?? undefined,
    executionModel: policyMetadata.executionModel ?? event.model ?? undefined,
    routingProfile: policyMetadata.routingProfile ?? undefined,
    routeVariant: policyMetadata.routeVariant ?? undefined,
    routeTags: policyMetadata.routeTags as Prisma.InputJsonValue | undefined,
    responseRedactedPreview: responsePreview,
    responseEncrypted: event.response
      ? (encryptJson(event.response, config.LLM_INTERACTION_ENCRYPTION_KEY) as unknown as Prisma.InputJsonValue)
      : undefined,
    errorEncrypted: event.error
      ? (encryptJson(event.error, config.LLM_INTERACTION_ENCRYPTION_KEY) as unknown as Prisma.InputJsonValue)
      : undefined,
    inputTokens: event.usage?.prompt_tokens,
    outputTokens: event.usage?.completion_tokens,
    totalTokens: event.usage?.total_tokens,
    latencyMs: event.latency_ms
  };

  await prisma.llmInteraction.upsert({
    where: { requestId: event.request_id },
    update: updateData,
    create: {
      requestId: event.request_id,
      litellmCallId: event.litellm_call_id ?? null,
      employeeId: "unknown",
      teamId: "unknown",
      requestedModel: event.model ?? "unknown",
      routedModel: event.model ?? null,
      executionModel: policyMetadata.executionModel ?? event.model ?? null,
      routingProfile: policyMetadata.routingProfile ?? null,
      routeVariant: policyMetadata.routeVariant ?? null,
      routeTags: (policyMetadata.routeTags ?? []) as Prisma.InputJsonValue,
      status: event.status,
      reasonCodes: [],
      responseRedactedPreview: responsePreview,
      responseEncrypted: event.response
        ? (encryptJson(event.response, config.LLM_INTERACTION_ENCRYPTION_KEY) as unknown as Prisma.InputJsonValue)
        : undefined,
      errorEncrypted: event.error
        ? (encryptJson(event.error, config.LLM_INTERACTION_ENCRYPTION_KEY) as unknown as Prisma.InputJsonValue)
        : undefined,
      inputTokens: event.usage?.prompt_tokens,
      outputTokens: event.usage?.completion_tokens,
      totalTokens: event.usage?.total_tokens,
      latencyMs: event.latency_ms,
      retentionUntil: new Date(Date.now() + config.INTERACTION_RETENTION_DAYS * 24 * 60 * 60 * 1000)
    }
  });
}

export async function readInteractionDetail(
  prisma: PrismaClient,
  request: FastifyRequest,
  requestId: string,
  includeContent: boolean,
  config: AppConfig
) {
  const interaction = await prisma.llmInteraction.findUnique({
    where: { requestId },
    include: { messages: { orderBy: { sequence: "asc" } } }
  });
  if (!interaction) return null;

  await prisma.llmInteractionReadAudit.create({
    data: {
      interactionId: interaction.id,
      requestId,
      requesterIp: request.ip,
      includeContent
    }
  });

  const base = {
    id: interaction.id,
    request_id: interaction.requestId,
    employee_id: interaction.employeeId,
    team_id: interaction.teamId,
    client_app: interaction.clientApp,
    requested_model: interaction.requestedModel,
    routed_model: interaction.routedModel,
    execution_model: interaction.executionModel,
    routing_profile: interaction.routingProfile,
    route_variant: interaction.routeVariant,
    route_tags: interaction.routeTags,
    decision: interaction.decision,
    status: interaction.status,
    intent: interaction.intent,
    sensitivity: interaction.sensitivity,
    risk: interaction.risk,
    reason_codes: interaction.reasonCodes,
    prompt_length: interaction.promptLength,
    request_preview: interaction.requestRedactedPreview,
    response_preview: interaction.responseRedactedPreview,
    input_tokens: interaction.inputTokens,
    output_tokens: interaction.outputTokens,
    total_tokens: interaction.totalTokens,
    created_at: interaction.createdAt,
    updated_at: interaction.updatedAt
  };

  if (!includeContent) return base;

  return {
    ...base,
    messages: interaction.messages.map((message) => ({
      role: message.role,
      sequence: message.sequence,
      content: decryptJson(message.contentEncrypted, config.LLM_INTERACTION_ENCRYPTION_KEY)
    })),
    request_body: decryptJson(interaction.requestBodyEncrypted, config.LLM_INTERACTION_ENCRYPTION_KEY),
    response: decryptJson(interaction.responseEncrypted, config.LLM_INTERACTION_ENCRYPTION_KEY),
    error: decryptJson(interaction.errorEncrypted, config.LLM_INTERACTION_ENCRYPTION_KEY)
  };
}

function policyMetadataFromEvent(metadata: Record<string, unknown> | undefined) {
  const policyRouter =
    metadata && typeof metadata.policy_router === "object" && metadata.policy_router !== null
      ? (metadata.policy_router as Record<string, unknown>)
      : {};
  const routeTags = Array.isArray(policyRouter.route_tags)
    ? policyRouter.route_tags.filter((tag): tag is string => typeof tag === "string")
    : undefined;

  return {
    executionModel: stringOrUndefined(policyRouter.execution_model),
    routingProfile: stringOrUndefined(policyRouter.routing_profile),
    routeVariant: stringOrUndefined(policyRouter.route_variant),
    routeTags
  };
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function serializeMessage(interactionId: string, message: RouterMessage, sequence: number, config: AppConfig) {
  const text = normalizeContentToText(message.content);
  const content = message.content ?? null;
  return {
    interactionId,
    role: String(message.role),
    sequence,
    contentHash: hashUnknown(content),
    contentLength: JSON.stringify(content).length,
    contentRedactedPreview: text ? sanitizePrompt(text).slice(0, 2000) : null,
    contentEncrypted: encryptJson(content, config.LLM_INTERACTION_ENCRYPTION_KEY) as unknown as Prisma.InputJsonValue
  };
}

function hashUnknown(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex");
}

function extractResponsePreview(response: unknown): string | null {
  const text = collectText(response).join("\n").trim();
  return text ? sanitizePrompt(text).slice(0, 2000) : null;
}

function collectText(value: unknown, depth = 0): string[] {
  if (depth > 6 || value == null) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((item) => collectText(item, depth + 1));
  if (typeof value !== "object") return [];
  const object = value as Record<string, unknown>;
  const direct = ["content", "text", "message"].flatMap((key) => collectText(object[key], depth + 1));
  if (direct.length > 0) return direct;
  return Object.values(object).flatMap((item) => collectText(item, depth + 1));
}
