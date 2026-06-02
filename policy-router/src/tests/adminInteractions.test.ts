import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config.js";
import { buildApp } from "../app.js";

const config: AppConfig = {
  NODE_ENV: "test",
  PORT: 4100,
  HOST: "127.0.0.1",
  DATABASE_URL: "postgresql://test",
  REDIS_URL: "redis://localhost:6379",
  ROUTER_ADMIN_KEY: "hecate-local-router-admin-placeholder",
  ROUTER_WEB_USERNAME: "admin",
  ROUTER_WEB_PASSWORD: "hecate-local-web-password-placeholder",
  LITELLM_BASE_URL: "http://litellm.test",
  LITELLM_MASTER_KEY: "test-master-key",
  TZ: "UTC",
  LOG_LEVEL: "silent",
  ENABLE_PROMPT_AUDIT: false,
  STORE_FULL_INTERACTIONS: true,
  INTERACTION_RETENTION_DAYS: 30,
  LLM_INTERACTION_ENCRYPTION_KEY: "test-interaction-encryption-key",
  MEDIA_AUDIT_STORAGE_DIR: "/tmp/policy-router-media-audit"
};

const interactionRow = {
  id: "interaction_1",
  requestId: "req_admin_001",
  litellmCallId: "call_1",
  employeeId: "zephyr",
  teamId: "engineering",
  apiKeyHash: "hash_1",
  clientApp: "cline",
  channel: "api",
  userAgent: "test",
  requestedModel: "coding-chat",
  routedModel: "coding-chat",
  executionModel: "coding-chat-minimax-m2-7-fast",
  routingProfile: "observe",
  routeVariant: "minimax-fast",
  routeTags: ["observe"],
  decision: "allow",
  status: "success",
  intent: "general_qa",
  difficulty: "L1",
  sensitivity: "S0",
  risk: "R0",
  reasonCodes: ["POLICY_OBSERVE_MODE"],
  promptHash: "abc",
  promptLength: 34,
  requestRedactedPreview: "你好，介绍一下你自己",
  responseRedactedPreview: "你好，我是一个 AI 助手。",
  requestBodyEncrypted: null,
  responseEncrypted: null,
  errorEncrypted: null,
  inputTokens: 12,
  outputTokens: 18,
  totalTokens: 30,
  latencyMs: 1200,
  retentionUntil: new Date("2026-06-30T00:00:00Z"),
  createdAt: new Date("2026-05-30T04:00:00Z"),
  updatedAt: new Date("2026-05-30T04:00:03Z")
};

function fakePrisma() {
  return {
    routerAuditLog: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([])
    },
    llmInteraction: {
      findMany: vi.fn().mockResolvedValue([interactionRow]),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue(interactionRow)
    },
    llmInteractionMessage: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 })
    },
    llmInteractionReadAudit: {
      create: vi.fn().mockResolvedValue({})
    },
    employeePolicy: {
      findUnique: vi.fn(),
      update: vi.fn()
    },
    teamPolicy: {
      findUnique: vi.fn()
    },
    mediaAuditLog: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([])
    }
  } as unknown as PrismaClient;
}

function basicAuth() {
  return "Basic " + Buffer.from("admin:hecate-local-web-password-placeholder").toString("base64");
}

describe("admin interaction index", () => {
  it("requires browser admin login", async () => {
    const app = await buildApp({ config, prisma: fakePrisma() });

    const response = await app.inject({ method: "GET", url: "/admin/interactions" });

    expect(response.statusCode).toBe(401);
    expect(response.headers["www-authenticate"]).toContain("LLM Gateway Admin");
    await app.close();
  });

  it("serves the interaction index page with basic auth", async () => {
    const app = await buildApp({ config, prisma: fakePrisma() });

    const response = await app.inject({
      method: "GET",
      url: "/admin/interactions",
      headers: { authorization: basicAuth() }
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain("LLM Gateway 交互索引");
    await app.close();
  });

  it("returns interaction rows and employee summary for the admin page", async () => {
    const app = await buildApp({ config, prisma: fakePrisma() });

    const response = await app.inject({
      method: "GET",
      url: "/admin/api/interactions?employee_id=zephyr&limit=50",
      headers: { authorization: basicAuth() }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().rows[0].employee_id).toBe("zephyr");
    expect(response.json().summary.employees[0].total_tokens).toBe(30);
    await app.close();
  });
});
