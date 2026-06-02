import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { classifyIntent } from "../core/classifyIntent.js";
import { computeSpendContext } from "../core/budget.js";
import { decideRoute } from "../core/decideRoute.js";
import { detectSensitivity } from "../core/detectSensitivity.js";
import { estimateDifficulty } from "../core/estimateDifficulty.js";
import { estimateRisk } from "../core/estimateRisk.js";
import { extractLatestUserText } from "../core/extractMessages.js";
import { writeInteractionRequest } from "../core/interactionLog.js";
import type { LiteLLMClient } from "../core/litellmClient.js";
import { loadEmployeePolicy, loadTeamPolicy } from "../core/policyEngine.js";
import { writeAuditLog } from "../core/auditLog.js";
import type { AppConfig } from "../config.js";
import type { AuditWriteInput } from "../types/audit.js";
import type { EmployeePolicyRecord, SpendContext, TeamPolicyRecord } from "../types/policy.js";
import type { CombinedClassification, RouterInput } from "../types/router.js";

const messageSchema = z.object({
  role: z.union([z.literal("system"), z.literal("user"), z.literal("assistant"), z.literal("tool"), z.string()]),
  content: z.union([z.string(), z.array(z.unknown()), z.record(z.unknown()), z.null()])
});

const decisionRequestSchema = z.object({
  request_id: z.string().min(1),
  litellm_call_id: z.string().optional(),
  employee_id: z.string().min(1),
  employee_email: z.string().email().optional(),
  team_id: z.string().min(1),
  api_key_hash: z.string().optional(),
  requested_model: z.string().min(1),
  messages: z.array(messageSchema).default([]),
  monthly_spend_usd: z.number().optional(),
  remaining_budget_usd: z.number().optional(),
  monthly_tokens_used: z.number().int().nonnegative().optional(),
  remaining_tokens: z.number().int().optional(),
  metadata: z
    .object({
      client_app: z.string().optional(),
      channel: z.string().optional(),
      user_agent: z.string().optional(),
      original_request_metadata: z.record(z.unknown()).optional()
    })
    .catchall(z.unknown())
    .optional()
});

export interface DecisionRouteDeps {
  config: AppConfig;
  prisma: PrismaClient;
  litellmClient: LiteLLMClient;
  loadEmployee?: (prisma: PrismaClient, employeeId: string) => Promise<EmployeePolicyRecord | null>;
  loadTeam?: (prisma: PrismaClient, teamId: string) => Promise<TeamPolicyRecord | null>;
  computeSpend?: (args: {
    input: RouterInput;
    employeePolicy: EmployeePolicyRecord | null;
    litellmClient: LiteLLMClient;
    timeZone: string;
  }) => Promise<SpendContext>;
  writeAudit?: (prisma: PrismaClient, audit: AuditWriteInput, enablePromptAudit: boolean) => Promise<void>;
}

export function registerDecisionRoutes(app: FastifyInstance, deps: DecisionRouteDeps): void {
  app.post("/v1/llm-router/decision", async (request, reply) => {
    const started = Date.now();
    const input = decisionRequestSchema.parse(request.body) as RouterInput;
    const latestUserText = extractLatestUserText(input.messages);

    const intent = classifyIntent(latestUserText);
    const sensitivity = detectSensitivity(latestUserText);
    const difficulty = estimateDifficulty(latestUserText, intent.value);
    const risk = estimateRisk(intent.value, sensitivity.value, difficulty.value);
    const classification: CombinedClassification = {
      intent: intent.value,
      sensitivity: sensitivity.value,
      difficulty: difficulty.value,
      risk,
      confidence: Math.min(intent.confidence, sensitivity.confidence, difficulty.confidence),
      reason_codes: [...intent.reason_codes, ...sensitivity.reason_codes, ...difficulty.reason_codes]
    };

    const employeePolicy = await (deps.loadEmployee ?? loadEmployeePolicy)(deps.prisma, input.employee_id);
    const teamId = employeePolicy?.teamId ?? input.team_id;
    const teamPolicy = await (deps.loadTeam ?? loadTeamPolicy)(deps.prisma, teamId);
    const spendContext = await (deps.computeSpend ?? computeSpendContext)({
      input,
      employeePolicy,
      litellmClient: deps.litellmClient,
      timeZone: deps.config.TZ
    });

    const decision = decideRoute({ input, classification, employeePolicy, teamPolicy, spendContext });
    const latencyMs = Date.now() - started;

    await (deps.writeAudit ?? writeAuditLog)(deps.prisma, {
      input,
      decision,
      spendContext,
      latencyMs,
      latestUserText
    }, deps.config.ENABLE_PROMPT_AUDIT).catch((error) => {
      request.log.error({ err: error, request_id: input.request_id }, "audit write failed");
    });

    await writeInteractionRequest(deps.prisma, {
      input,
      decision,
      latestUserText,
      latencyMs
    }, deps.config).catch((error) => {
      request.log.error({ err: error, request_id: input.request_id }, "interaction write failed");
    });

    request.log.info(
      {
        request_id: input.request_id,
        employee_id: input.employee_id,
        team_id: input.team_id,
        requested_model: decision.requested_model,
        routed_model: decision.routed_model,
        execution_model: decision.execution_model,
        routing_profile: decision.routing_profile,
        route_variant: decision.route_variant,
        decision: decision.decision,
        intent: decision.intent,
        difficulty: decision.difficulty,
        sensitivity: decision.sensitivity,
        risk: decision.risk,
        reason_codes: decision.reason_codes,
        latency_ms: latencyMs,
        spend_source: spendContext.source
      },
      "router decision"
    );

    return reply.send(decision);
  });
}
