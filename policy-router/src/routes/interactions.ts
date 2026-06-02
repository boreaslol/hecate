import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import { readInteractionDetail, updateInteractionEvent } from "../core/interactionLog.js";

const interactionQuerySchema = z.object({
  employee_id: z.string().optional(),
  team_id: z.string().optional(),
  status: z.string().optional(),
  include_content: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => value === true || (typeof value === "string" && ["true", "1", "yes"].includes(value.toLowerCase()))),
  limit: z.coerce.number().int().positive().max(100).default(50)
});

const eventSchema = z.object({
  request_id: z.string().min(1),
  litellm_call_id: z.string().optional(),
  status: z.enum(["success", "failure"]),
  model: z.string().optional(),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
      total_tokens: z.number().int().nonnegative().optional()
    })
    .optional(),
  latency_ms: z.number().int().nonnegative().optional(),
  response: z.unknown().optional(),
  error: z.unknown().optional(),
  metadata: z.record(z.unknown()).optional()
});

export function registerInteractionRoutes(app: FastifyInstance, config: AppConfig, prisma: PrismaClient): void {
  app.get("/v1/interactions", async (request) => {
    const query = interactionQuerySchema.parse(request.query);
    const rows = await prisma.llmInteraction.findMany({
      where: {
        employeeId: query.employee_id,
        teamId: query.team_id,
        status: query.status
      },
      orderBy: { createdAt: "desc" },
      take: query.limit
    });

    return rows.map((row) => ({
      request_id: row.requestId,
      employee_id: row.employeeId,
      team_id: row.teamId,
      client_app: row.clientApp,
      requested_model: row.requestedModel,
      routed_model: row.routedModel,
      decision: row.decision,
      status: row.status,
      intent: row.intent,
      sensitivity: row.sensitivity,
      risk: row.risk,
      prompt_length: row.promptLength,
      request_preview: row.requestRedactedPreview,
      response_preview: row.responseRedactedPreview,
      input_tokens: row.inputTokens,
      output_tokens: row.outputTokens,
      total_tokens: row.totalTokens,
      created_at: row.createdAt,
      updated_at: row.updatedAt
    }));
  });

  app.get("/v1/interactions/:requestId", async (request, reply) => {
    const params = z.object({ requestId: z.string().min(1) }).parse(request.params);
    const query = interactionQuerySchema.pick({ include_content: true }).parse(request.query);
    const detail = await readInteractionDetail(prisma, request, params.requestId, query.include_content, config);
    if (!detail) return reply.status(404).send({ error: "interaction_not_found" });
    return detail;
  });

  app.post("/v1/llm-router/events", async (request, reply) => {
    const event = eventSchema.parse(request.body);
    await updateInteractionEvent(prisma, event, config);
    return reply.send({ ok: true });
  });
}
