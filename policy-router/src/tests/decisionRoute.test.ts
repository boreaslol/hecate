import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config.js";
import { buildApp } from "../app.js";
import { LiteLLMClient } from "../core/litellmClient.js";
import { employeePolicy, spendContext, teamPolicy } from "./helpers.js";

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

function fakePrisma() {
  const interaction = { id: "interaction_1", requestId: "req_route_001" };
  return {
    routerAuditLog: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([])
    },
    llmInteraction: {
      upsert: vi.fn().mockResolvedValue(interaction),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null)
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

describe("decision route", () => {
  it("returns a normal decision", async () => {
    const prisma = fakePrisma();
    const app = await buildApp({
      config,
      prisma,
      litellmClient: new LiteLLMClient({ baseUrl: "http://litellm.test", masterKey: "test-master-key" }),
      decisionDeps: {
        loadEmployee: async () => employeePolicy(),
        loadTeam: async () => teamPolicy(),
        computeSpend: async () => spendContext()
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/llm-router/decision",
      headers: { "x-router-admin-key": "hecate-local-router-admin-placeholder" },
      payload: {
        request_id: "req_route_001",
        employee_id: "u_eng_001",
        employee_email: "eng@example.com",
        team_id: "engineering",
        requested_model: "reasoning-chat",
        messages: [{ role: "user", content: "帮我把这封请假邮件写得礼貌一点" }]
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().decision).toBe("downgrade");
    expect(response.json().execution_model).toBe("minimax-m2-7-fast");
    await app.close();
  });

  it("returns 401 without X-Router-Admin-Key", async () => {
    const app = await buildApp({
      config,
      prisma: fakePrisma(),
      litellmClient: new LiteLLMClient({ baseUrl: "http://litellm.test", masterKey: "test-master-key" })
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/llm-router/decision",
      payload: {
        request_id: "req_route_002",
        employee_id: "u_eng_001",
        team_id: "engineering",
        requested_model: "standard-chat",
        messages: [{ role: "user", content: "hello" }]
      }
    });

    expect(response.statusCode).toBe(401);
    await app.close();
  });

  it("writes an audit log", async () => {
    const prisma = fakePrisma();
    const app = await buildApp({
      config,
      prisma,
      litellmClient: new LiteLLMClient({ baseUrl: "http://litellm.test", masterKey: "test-master-key" }),
      decisionDeps: {
        loadEmployee: async () => employeePolicy(),
        loadTeam: async () => teamPolicy(),
        computeSpend: async () => spendContext()
      }
    });

    await app.inject({
      method: "POST",
      url: "/v1/llm-router/decision",
      headers: { "x-router-admin-key": "hecate-local-router-admin-placeholder" },
      payload: {
        request_id: "req_route_003",
        employee_id: "u_eng_001",
        team_id: "engineering",
        requested_model: "standard-chat",
        messages: [{ role: "user", content: "hello" }]
      }
    });

    expect((prisma.routerAuditLog.create as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledOnce();
    await app.close();
  });

  it("stores a full encrypted interaction record", async () => {
    const prisma = fakePrisma();
    const app = await buildApp({
      config,
      prisma,
      litellmClient: new LiteLLMClient({ baseUrl: "http://litellm.test", masterKey: "test-master-key" }),
      decisionDeps: {
        loadEmployee: async () => employeePolicy(),
        loadTeam: async () => teamPolicy(),
        computeSpend: async () => spendContext()
      }
    });

    await app.inject({
      method: "POST",
      url: "/v1/llm-router/decision",
      headers: { "x-router-admin-key": "hecate-local-router-admin-placeholder" },
      payload: {
        request_id: "req_route_004",
        employee_id: "u_eng_001",
        team_id: "engineering",
        requested_model: "standard-chat",
        messages: [{ role: "user", content: "请解释这个项目的结构" }]
      }
    });

    expect((prisma.llmInteraction.upsert as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledOnce();
    expect((prisma.llmInteractionMessage.createMany as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledOnce();
    await app.close();
  });
});
