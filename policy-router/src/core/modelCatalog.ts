import { modelNames, type ModelCatalogEntry, type ModelName, type Tier, tiers } from "../types/model.js";
import type { Intent } from "../types/router.js";

export const modelCatalog: Record<ModelName, ModelCatalogEntry> = {
  "cheap-chat": {
    name: "cheap-chat",
    tier: "T0",
    capabilities: ["general", "writing", "translation", "short_summary"],
    allowsSensitive: false
  },
  "standard-chat": {
    name: "standard-chat",
    tier: "T1",
    capabilities: ["general", "knowledge", "summarization", "light_data"],
    allowsSensitive: false
  },
  "coding-chat": {
    name: "coding-chat",
    tier: "T2",
    capabilities: ["code", "debug", "sdk", "api"],
    allowsSensitive: false
  },
  "strong-chat": {
    name: "strong-chat",
    tier: "T3",
    capabilities: ["system_design", "complex_debug", "security", "strategy"],
    allowsSensitive: false
  },
  "reasoning-chat": {
    name: "reasoning-chat",
    tier: "T4",
    capabilities: ["reasoning", "planning", "complex_analysis"],
    allowsSensitive: false
  },
  "private-sensitive-chat": {
    name: "private-sensitive-chat",
    tier: "T5",
    capabilities: ["regulated", "private", "confidential"],
    allowsSensitive: true
  },
  "doubao-seed-2-mini": {
    name: "doubao-seed-2-mini",
    tier: "T0",
    capabilities: ["general", "writing", "translation", "short_summary"],
    allowsSensitive: false
  },
  "doubao-seed-2-pro": {
    name: "doubao-seed-2-pro",
    tier: "T3",
    capabilities: ["general", "knowledge", "summarization", "strategy"],
    allowsSensitive: false
  },
  "deepseek-v4-flash": {
    name: "deepseek-v4-flash",
    tier: "T1",
    capabilities: ["general", "knowledge", "summarization", "light_data"],
    allowsSensitive: false
  },
  "kimi-k2-6": {
    name: "kimi-k2-6",
    tier: "T2",
    capabilities: ["code", "debug", "agent", "planning"],
    allowsSensitive: false
  },
  "glm-5-1": {
    name: "glm-5-1",
    tier: "T3",
    capabilities: ["reasoning", "system_design", "complex_analysis"],
    allowsSensitive: false
  },
  "deepseek-v4-pro": {
    name: "deepseek-v4-pro",
    tier: "T4",
    capabilities: ["reasoning", "complex_debug", "system_design", "security"],
    allowsSensitive: false
  },
  "minimax-m2-7-fast": {
    name: "minimax-m2-7-fast",
    tier: "T2",
    capabilities: ["code", "agent", "fast_response"],
    allowsSensitive: false
  },
  "minimax-m2-7": {
    name: "minimax-m2-7",
    tier: "T3",
    capabilities: ["code", "agent", "tool_use", "complex_tasks"],
    allowsSensitive: false
  },
  "minimax-m2-7-volcengine": {
    name: "minimax-m2-7-volcengine",
    tier: "T3",
    capabilities: ["code", "agent", "tool_use", "complex_tasks"],
    allowsSensitive: false
  },
  "minimax-m3": {
    name: "minimax-m3",
    tier: "T4",
    capabilities: ["code", "agent", "tool_use", "long_context", "multimodal"],
    allowsSensitive: false
  }
};

export const tierDefaultModel: Record<Tier, ModelName> = {
  T0: "cheap-chat",
  T1: "standard-chat",
  T2: "coding-chat",
  T3: "strong-chat",
  T4: "reasoning-chat",
  T5: "private-sensitive-chat"
};

export const tierRank: Record<Tier, number> = {
  T0: 0,
  T1: 1,
  T2: 2,
  T3: 3,
  T4: 4,
  T5: 5
};

export function isModelName(value: string): value is ModelName {
  return (modelNames as readonly string[]).includes(value);
}

export function isTier(value: string): value is Tier {
  return (tiers as readonly string[]).includes(value);
}

export function getModelTier(model: ModelName): Tier {
  return modelCatalog[model].tier;
}

export function defaultModelForTier(tier: Tier): ModelName {
  return tierDefaultModel[tier];
}

export function compareTier(a: Tier, b: Tier): number {
  return tierRank[a] - tierRank[b];
}

export function minTier(a: Tier, b: Tier): Tier {
  return compareTier(a, b) <= 0 ? a : b;
}

export function maxTier(a: Tier, b: Tier): Tier {
  return compareTier(a, b) >= 0 ? a : b;
}

export function tierAtOrBelow(tier: Tier, cap: Tier): Tier {
  return compareTier(tier, cap) <= 0 ? tier : cap;
}

export function recommendedTierFor(intent: Intent, difficulty: string, sensitivity: string): Tier {
  if (sensitivity === "S3") return "T5";

  switch (intent) {
    case "general_qa":
    case "writing_polish":
    case "translation":
      return difficulty === "L0" || difficulty === "L1" ? "T0" : "T1";
    case "summarization":
      return difficulty === "L0" || difficulty === "L1" ? "T1" : "T2";
    case "knowledge_lookup":
      return "T1";
    case "data_analysis":
      return difficulty === "L3" || difficulty === "L4" ? "T3" : "T1";
    case "simple_code":
      return difficulty === "L0" || difficulty === "L1" ? "T1" : "T2";
    case "code_debug":
      return difficulty === "L3" || difficulty === "L4" ? "T3" : "T2";
    case "system_design":
      return difficulty === "L4" ? "T4" : "T3";
    case "product_strategy":
      return difficulty === "L3" || difficulty === "L4" ? "T4" : "T1";
    case "customer_response":
      return difficulty === "L3" || difficulty === "L4" ? "T3" : "T1";
    case "legal_finance_hr":
      return difficulty === "L4" ? "T4" : "T3";
    case "security_review":
    case "agent_planning":
      return difficulty === "L4" ? "T4" : "T3";
    case "unsafe_or_disallowed":
    case "unknown":
      return "T1";
    default:
      return "T1";
  }
}
