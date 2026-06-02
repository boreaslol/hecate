import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

const auditQuerySchema = z.object({
  employee_id: z.string().optional(),
  team_id: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).default(50)
});

export function registerAuditRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get("/v1/audit", async (request) => {
    const query = auditQuerySchema.parse(request.query);
    return prisma.routerAuditLog.findMany({
      where: {
        employeeId: query.employee_id,
        teamId: query.team_id
      },
      orderBy: { createdAt: "desc" },
      take: query.limit
    });
  });
}

