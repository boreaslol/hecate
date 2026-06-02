import "dotenv/config";
import { readFileSync } from "node:fs";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().positive().default(4100),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  ROUTER_ADMIN_KEY: z.string().min(12),
  ROUTER_WEB_USERNAME: z.string().min(1).default("admin"),
  ROUTER_WEB_PASSWORD: z.string().min(12).optional(),
  LITELLM_BASE_URL: z.string().url().default("http://localhost:4000"),
  LITELLM_MASTER_KEY: z.string().min(1),
  TZ: z.string().default("UTC"),
  LOG_LEVEL: z.string().default("info"),
  ENABLE_PROMPT_AUDIT: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  STORE_FULL_INTERACTIONS: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
  INTERACTION_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  LLM_INTERACTION_ENCRYPTION_KEY: z.string().min(16).default("hecate-local-interaction-encryption-placeholder"),
  MEDIA_AUDIT_STORAGE_DIR: z.string().default("/var/lib/policy-router/media-audit")
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const resolved = resolveFileBackedSecrets(env);
  if (!resolved.ROUTER_WEB_PASSWORD && resolved.ROUTER_ADMIN_KEY) {
    resolved.ROUTER_WEB_PASSWORD = resolved.ROUTER_ADMIN_KEY;
  }
  return envSchema.parse(resolved);
}

function resolveFileBackedSecrets(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const resolved = { ...env };
  for (const key of [
    "DATABASE_URL",
    "ROUTER_ADMIN_KEY",
    "ROUTER_WEB_PASSWORD",
    "LITELLM_MASTER_KEY",
    "LLM_INTERACTION_ENCRYPTION_KEY"
  ]) {
    const filePath = resolved[`${key}_FILE`];
    if (!resolved[key] && filePath) {
      resolved[key] = readFileSync(filePath, "utf8").trim();
    }
  }
  return resolved;
}
