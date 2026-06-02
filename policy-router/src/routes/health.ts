import type { FastifyInstance } from "fastify";

export function registerHealthRoutes(app: FastifyInstance): void {
  app.get("/healthz", async () => ({
    ok: true,
    service: "policy-router",
    version: "0.1.0"
  }));
}

