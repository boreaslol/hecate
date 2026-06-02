import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { decideMediaRoute } from "../core/mediaPolicy.js";
import { detectSensitivity } from "../core/detectSensitivity.js";
import { writeMediaAuditLog } from "../core/mediaAudit.js";
import { loadEmployeePolicy, loadTeamPolicy } from "../core/policyEngine.js";
import type { AppConfig } from "../config.js";
import { mediaCapabilities, mediaProviders, type MediaRequestInput } from "../types/capability.js";

const mediaDecisionRequestSchema = z.object({
  request_id: z.string().min(1),
  employee_id: z.string().min(1),
  employee_email: z.string().email().optional(),
  team_id: z.string().min(1),
  api_key_hash: z.string().optional(),
  capability: z.enum(mediaCapabilities),
  provider: z.enum(mediaProviders),
  requested_model: z.string().min(1),
  prompt_text: z.string().max(20_000).optional(),
  input_media_refs: z.array(z.unknown()).default([]),
  output_media_refs: z.array(z.unknown()).default([]),
  monthly_request_count: z.number().int().nonnegative().optional(),
  monthly_token_usage: z.number().int().nonnegative().optional(),
  metadata: z.record(z.unknown()).optional()
});

export function registerMediaDecisionRoutes(app: FastifyInstance, config: AppConfig, prisma: PrismaClient): void {
  app.post("/v1/media-router/decision", async (request, reply) => {
    const started = Date.now();
    const input = mediaDecisionRequestSchema.parse(request.body) as MediaRequestInput;
    const employeePolicy = await loadEmployeePolicy(prisma, input.employee_id);
    const teamId = employeePolicy?.teamId ?? input.team_id;
    const teamPolicy = await loadTeamPolicy(prisma, teamId);
    const sensitivity = detectSensitivity(input.prompt_text ?? "").value;

    const decision = decideMediaRoute({
      input,
      employeePolicy,
      teamPolicy,
      sensitivity,
      config
    });
    const latencyMs = Date.now() - started;

    await writeMediaAuditLog(
      prisma,
      {
        input,
        decision,
        latencyMs
      },
      config.ENABLE_PROMPT_AUDIT
    ).catch((error) => {
      request.log.error({ err: error, request_id: input.request_id }, "media audit write failed");
    });

    request.log.info(
      {
        request_id: input.request_id,
        employee_id: input.employee_id,
        team_id: input.team_id,
        capability: input.capability,
        provider: input.provider,
        requested_model: input.requested_model,
        decision: decision.decision,
        sensitivity: decision.sensitivity,
        risk: decision.risk,
        reason_codes: decision.reason_codes,
        latency_ms: latencyMs
      },
      "media router decision"
    );

    return reply.send(decision);
  });

  app.get("/v1/media-audit", async (request) => {
    const query = z
      .object({
        employee_id: z.string().optional(),
        team_id: z.string().optional(),
        capability: z.enum(mediaCapabilities).optional(),
        limit: z.coerce.number().int().positive().max(100).default(50)
      })
      .parse(request.query);

    return prisma.mediaAuditLog.findMany({
      where: {
        employeeId: query.employee_id,
        teamId: query.team_id,
        capability: query.capability
      },
      orderBy: { createdAt: "desc" },
      take: query.limit
    });
  });
}
