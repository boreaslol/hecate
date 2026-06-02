import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../config.js";
import { buildApp } from "../app.js";
import { employeePolicy, teamPolicy } from "./helpers.js";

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

function fakePrisma(overrides: { employee?: ReturnType<typeof employeePolicy>; team?: ReturnType<typeof teamPolicy> } = {}) {
  const employee = overrides.employee ?? employeePolicy();
  const team = overrides.team ?? teamPolicy();
  return {
    routerAuditLog: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([])
    },
    mediaAuditLog: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([])
    },
    employeePolicy: {
      findUnique: vi.fn().mockResolvedValue(employee),
      update: vi.fn()
    },
    teamPolicy: {
      findUnique: vi.fn().mockResolvedValue(team)
    }
  } as unknown as PrismaClient;
}

describe("media decision route", () => {
  it("allows team-enabled MiniMax image generation and requires media persistence", async () => {
    const prisma = fakePrisma();
    const app = await buildApp({ config, prisma });

    const response = await app.inject({
      method: "POST",
      url: "/v1/media-router/decision",
      headers: { "x-router-admin-key": "hecate-local-router-admin-placeholder" },
      payload: {
        request_id: "req_media_001",
        employee_id: "u_eng_001",
        team_id: "engineering",
        capability: "minimax_image_generation",
        provider: "minimax",
        requested_model: "image-01",
        prompt_text: "Create a clean product illustration",
        monthly_request_count: 0
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().decision).toBe("allow");
    expect(response.json().controls.persist_media).toBe(true);
    expect(response.json().endpoint).toBe("https://api.minimax.io/v1/image_generation");
    expect((prisma.mediaAuditLog.create as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledOnce();
    await app.close();
  });

  it("rejects media generation for a blocked guest", async () => {
    const prisma = fakePrisma({
      employee: employeePolicy({
        employeeId: "u_guest_001",
        blockedCapabilities: ["minimax_image_generation"]
      })
    });
    const app = await buildApp({ config, prisma });

    const response = await app.inject({
      method: "POST",
      url: "/v1/media-router/decision",
      headers: { "x-router-admin-key": "hecate-local-router-admin-placeholder" },
      payload: {
        request_id: "req_media_002",
        employee_id: "u_guest_001",
        team_id: "engineering",
        capability: "minimax_image_generation",
        provider: "minimax",
        requested_model: "image-01"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().decision).toBe("reject");
    expect(response.json().reason_codes).toContain("MEDIA_CAPABILITY_BLOCKED");
    await app.close();
  });
});
