import { Prisma, type PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { normalizeEmployeePolicy } from "../core/policyEngine.js";
import { intents } from "../types/router.js";
import { tiers } from "../types/model.js";
import { mediaCapabilities } from "../types/capability.js";

const employeeUpdateSchema = z
  .object({
    employeeEmail: z.string().email().nullable().optional(),
    teamId: z.string().optional(),
    role: z.string().nullable().optional(),
    permissionLevel: z.string().optional(),
    maxTier: z.enum(tiers).optional(),
    monthlyBudgetUsd: z.number().nonnegative().optional(),
    monthlyTokenBudget: z.number().int().nonnegative().optional(),
    canHandleSensitive: z.boolean().optional(),
    canUseReasoning: z.boolean().optional(),
    allowedIntents: z.array(z.union([z.enum(intents), z.literal("*")])).optional(),
    blockedIntents: z.array(z.enum(intents)).optional(),
    allowedCapabilities: z.array(z.union([z.enum(mediaCapabilities), z.literal("*")])).optional(),
    blockedCapabilities: z.array(z.enum(mediaCapabilities)).optional(),
    modelOverrides: z.record(z.unknown()).optional(),
    mediaQuota: z.record(z.unknown()).optional(),
    enabled: z.boolean().optional()
  })
  .strict();

export function registerPolicyRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get("/v1/policies/employees/:employeeId", async (request, reply) => {
    const { employeeId } = z.object({ employeeId: z.string().min(1) }).parse(request.params);
    const policy = await prisma.employeePolicy.findUnique({ where: { employeeId } });
    if (!policy) return reply.status(404).send({ error: "employee_policy_not_found" });
    return normalizeEmployeePolicy(policy);
  });

  app.put("/v1/policies/employees/:employeeId", async (request, reply) => {
    const { employeeId } = z.object({ employeeId: z.string().min(1) }).parse(request.params);
    const body = employeeUpdateSchema.parse(request.body);
    const existing = await prisma.employeePolicy.findUnique({ where: { employeeId } });
    if (!existing) return reply.status(404).send({ error: "employee_policy_not_found" });
    const data: Prisma.EmployeePolicyUpdateInput = {};
    if (body.employeeEmail !== undefined) data.employeeEmail = body.employeeEmail;
    if (body.teamId !== undefined) data.teamId = body.teamId;
    if (body.role !== undefined) data.role = body.role;
    if (body.permissionLevel !== undefined) data.permissionLevel = body.permissionLevel;
    if (body.maxTier !== undefined) data.maxTier = body.maxTier;
    if (body.monthlyBudgetUsd !== undefined) data.monthlyBudgetUsd = body.monthlyBudgetUsd;
    if (body.monthlyTokenBudget !== undefined) data.monthlyTokenBudget = body.monthlyTokenBudget;
    if (body.canHandleSensitive !== undefined) data.canHandleSensitive = body.canHandleSensitive;
    if (body.canUseReasoning !== undefined) data.canUseReasoning = body.canUseReasoning;
    if (body.allowedIntents !== undefined) data.allowedIntents = body.allowedIntents as Prisma.InputJsonValue;
    if (body.blockedIntents !== undefined) data.blockedIntents = body.blockedIntents as Prisma.InputJsonValue;
    if (body.allowedCapabilities !== undefined) data.allowedCapabilities = body.allowedCapabilities as Prisma.InputJsonValue;
    if (body.blockedCapabilities !== undefined) data.blockedCapabilities = body.blockedCapabilities as Prisma.InputJsonValue;
    if (body.modelOverrides !== undefined) data.modelOverrides = body.modelOverrides as Prisma.InputJsonValue;
    if (body.mediaQuota !== undefined) data.mediaQuota = body.mediaQuota as Prisma.InputJsonValue;
    if (body.enabled !== undefined) data.enabled = body.enabled;
    const updated = await prisma.employeePolicy.update({
      where: { employeeId },
      data
    });
    return normalizeEmployeePolicy(updated);
  });
}
