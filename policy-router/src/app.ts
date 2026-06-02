import cors from "@fastify/cors";
import fastify, { type FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "./config.js";
import { LiteLLMClient } from "./core/litellmClient.js";
import { registerAuth } from "./middleware/auth.js";
import { registerErrorHandler } from "./middleware/errorHandler.js";
import { registerRequestId } from "./middleware/requestId.js";
import { registerAuditRoutes } from "./routes/audit.js";
import { registerAdminInteractionRoutes } from "./routes/adminInteractions.js";
import { registerDecisionRoutes, type DecisionRouteDeps } from "./routes/decision.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerInteractionRoutes } from "./routes/interactions.js";
import { registerMediaDecisionRoutes } from "./routes/mediaDecision.js";
import { registerMetricsRoutes } from "./routes/metrics.js";
import { registerPolicyRoutes } from "./routes/policies.js";

export interface BuildAppOptions {
  config: AppConfig;
  prisma: PrismaClient;
  litellmClient?: LiteLLMClient;
  decisionDeps?: Partial<Omit<DecisionRouteDeps, "config" | "prisma" | "litellmClient">>;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = fastify({
    logger: {
      level: options.config.LOG_LEVEL,
      redact: ["req.headers.authorization", "req.headers.x-router-admin-key", "*.api_key", "*.master_key"]
    }
  });

  await app.register(cors, { origin: false });
  registerErrorHandler(app);
  registerRequestId(app);
  registerAuth(app, {
    adminKey: options.config.ROUTER_ADMIN_KEY,
    webUsername: options.config.ROUTER_WEB_USERNAME,
    webPassword: options.config.ROUTER_WEB_PASSWORD ?? options.config.ROUTER_ADMIN_KEY
  });
  registerHealthRoutes(app);
  registerMetricsRoutes(app);

  const litellmClient =
    options.litellmClient ??
    new LiteLLMClient({
      baseUrl: options.config.LITELLM_BASE_URL,
      masterKey: options.config.LITELLM_MASTER_KEY
    });

  registerDecisionRoutes(app, {
    config: options.config,
    prisma: options.prisma,
    litellmClient,
    ...options.decisionDeps
  });
  registerAdminInteractionRoutes(app, options.config, options.prisma);
  registerMediaDecisionRoutes(app, options.config, options.prisma);
  registerInteractionRoutes(app, options.config, options.prisma);
  registerPolicyRoutes(app, options.prisma);
  registerAuditRoutes(app, options.prisma);

  return app;
}
