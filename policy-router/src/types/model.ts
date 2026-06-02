export const tiers = ["T0", "T1", "T2", "T3", "T4", "T5"] as const;
export type Tier = (typeof tiers)[number];

export const recommendedModelNames = [
  "cheap-chat",
  "standard-chat",
  "coding-chat",
  "strong-chat",
  "reasoning-chat",
  "private-sensitive-chat"
] as const;

export const directModelNames = [
  "doubao-seed-2-mini",
  "doubao-seed-2-pro",
  "deepseek-v4-flash",
  "kimi-k2-6",
  "glm-5-1",
  "deepseek-v4-pro",
  "minimax-m2-7-fast",
  "minimax-m2-7",
  "minimax-m2-7-volcengine",
  "minimax-m3"
] as const;

export const modelNames = [...recommendedModelNames, ...directModelNames] as const;
export type ModelName = (typeof modelNames)[number];
export type RecommendedModelName = (typeof recommendedModelNames)[number];
export type DirectModelName = (typeof directModelNames)[number];

export interface ModelCatalogEntry {
  name: ModelName;
  tier: Tier;
  capabilities: string[];
  allowsSensitive: boolean;
}
