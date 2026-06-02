import { createHash } from "node:crypto";
import { extractLatestUserText } from "./extractMessages.js";
import type { ModelName } from "../types/model.js";
import type { CombinedClassification, RouterInput } from "../types/router.js";

export interface ProductRouteSelection {
  executionModel: string;
  routingProfile: string;
  routeVariant: string;
  routeTags: string[];
  reasonCodes: string[];
}

interface ProductRouteVariant {
  name: string;
  executionModel: string;
  weight: number;
  tags: string[];
}

type ProductRouteProfile = {
  profile: string;
  variants: ProductRouteVariant[];
};

const productRoutes = {
  cheap: {
    profile: "cheap_minimax_fast",
    variants: [
      {
        name: "minimax-m2.7-highspeed",
        executionModel: "minimax-m2-7-fast",
        weight: 100,
        tags: ["minimax", "default", "cheap", "fast"]
      }
    ]
  },
  standard: {
    profile: "standard_minimax_fast",
    variants: [
      {
        name: "minimax-m2.7-highspeed",
        executionModel: "minimax-m2-7-fast",
        weight: 100,
        tags: ["minimax", "default", "standard", "fast"]
      }
    ]
  },
  codingFrontend: {
    profile: "coding_frontend_minimax_fast",
    variants: [
      {
        name: "minimax-m2.7-highspeed",
        executionModel: "minimax-m2-7-fast",
        weight: 100,
        tags: ["minimax", "default", "coding", "frontend", "fast"]
      }
    ]
  },
  codingBackend: {
    profile: "coding_backend_minimax_fast",
    variants: [
      {
        name: "minimax-m2.7-highspeed",
        executionModel: "minimax-m2-7-fast",
        weight: 100,
        tags: ["minimax", "default", "coding", "backend", "fast"]
      }
    ]
  },
  codingGeneral: {
    profile: "coding_general_minimax_fast",
    variants: [
      {
        name: "minimax-m2.7-highspeed",
        executionModel: "minimax-m2-7-fast",
        weight: 100,
        tags: ["minimax", "default", "coding", "general", "fast"]
      }
    ]
  },
  strongReasoning: {
    profile: "strong_minimax_m2_7",
    variants: [
      {
        name: "minimax-m2.7",
        executionModel: "minimax-m2-7",
        weight: 100,
        tags: ["minimax", "default", "strong", "reasoning"]
      }
    ]
  },
  reasoning: {
    profile: "reasoning_minimax_m2_7",
    variants: [
      {
        name: "minimax-m2.7",
        executionModel: "minimax-m2-7",
        weight: 100,
        tags: ["minimax", "default", "reasoning"]
      }
    ]
  },
  privateSensitive: {
    profile: "private_sensitive_default",
    variants: [
      {
        name: "private-sensitive",
        executionModel: "private-sensitive-chat",
        weight: 100,
        tags: ["private", "sensitive"]
      }
    ]
  }
} satisfies Record<string, ProductRouteProfile>;

const frontendSignals =
  /(前端|网页|浏览器|页面|组件|样式|交互|react|vue|svelte|next\.?js|nuxt|css|html|tailwind|webpack|vite|dom|frontend|front-end|ui\b)/i;
const backendSignals =
  /(后端|服务端|数据库|接口|网关|队列|缓存|鉴权|权限|部署|kubernetes|k8s|docker|postgres|mysql|redis|java|go\b|golang|python|fastapi|django|nestjs|node server|backend|back-end|api server)/i;

export function selectProductRoute(
  input: RouterInput,
  routedModel: ModelName,
  classification: CombinedClassification
): ProductRouteSelection {
  const profile = routeProfileFor(input, routedModel, classification);
  const variant = selectVariant(profile, input);
  const reasonCodes = [
    `PRODUCT_ROUTE_${profile.profile.toUpperCase()}`,
    `PRODUCT_ROUTE_VARIANT_${variant.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`
  ];

  if (wasVariantForced(input, profile)) {
    reasonCodes.push("PRODUCT_ROUTE_VARIANT_OVERRIDE");
  }

  return {
    executionModel: variant.executionModel,
    routingProfile: profile.profile,
    routeVariant: variant.name,
    routeTags: variant.tags,
    reasonCodes
  };
}

function routeProfileFor(
  input: RouterInput,
  routedModel: ModelName,
  classification: CombinedClassification
): ProductRouteProfile {
  switch (routedModel) {
    case "cheap-chat":
      return productRoutes.cheap;
    case "standard-chat":
      return productRoutes.standard;
    case "coding-chat":
      return codingRouteProfile(input, classification);
    case "strong-chat":
      return productRoutes.strongReasoning;
    case "reasoning-chat":
      return productRoutes.reasoning;
    case "private-sensitive-chat":
      return productRoutes.privateSensitive;
    default:
      return directRouteProfile(routedModel);
  }
}

function directRouteProfile(routedModel: ModelName): ProductRouteProfile {
  return {
    profile: `direct_${routedModel.replace(/[^a-z0-9]+/gi, "_")}`,
    variants: [
      {
        name: routedModel,
        executionModel: routedModel,
        weight: 100,
        tags: ["direct-select", ...directModelTags(routedModel)]
      }
    ]
  };
}

function directModelTags(routedModel: ModelName): string[] {
  if (routedModel.includes("volcengine")) return ["volcengine", "agent-plan"];
  if (routedModel === "minimax-m3") return ["minimax", "token-plan", "m3"];
  if (routedModel.startsWith("minimax-")) return ["minimax"];
  if (routedModel.startsWith("doubao-")) return ["volcengine", "agent-plan", "doubao"];
  if (routedModel.startsWith("deepseek-")) return ["volcengine", "agent-plan", "deepseek"];
  if (routedModel.startsWith("kimi-")) return ["volcengine", "agent-plan", "kimi"];
  if (routedModel.startsWith("glm-")) return ["volcengine", "agent-plan", "glm"];
  return ["direct"];
}

function codingRouteProfile(input: RouterInput, classification: CombinedClassification): ProductRouteProfile {
  const domain = codingDomain(input, classification);
  if (domain === "frontend") return productRoutes.codingFrontend;
  if (domain === "backend") return productRoutes.codingBackend;
  return productRoutes.codingGeneral;
}

function codingDomain(input: RouterInput, classification: CombinedClassification): "frontend" | "backend" | "general" {
  const metadataDomain = firstString(
    input.metadata?.coding_domain,
    input.metadata?.code_domain,
    input.metadata?.product_route,
    input.metadata?.routing_profile
  )?.toLowerCase();

  if (metadataDomain?.includes("frontend")) return "frontend";
  if (metadataDomain?.includes("backend")) return "backend";

  const latestUserText = extractLatestUserText(input.messages);
  const frontend = frontendSignals.test(latestUserText);
  const backend = backendSignals.test(latestUserText);

  if (frontend && !backend) return "frontend";
  if (backend && !frontend) return "backend";

  if (["system_design", "security_review"].includes(classification.intent)) return "backend";
  return "general";
}

function selectVariant(profile: ProductRouteProfile, input: RouterInput): ProductRouteVariant {
  const forcedVariant = firstString(input.metadata?.route_variant, input.metadata?.product_route_variant);
  if (forcedVariant) {
    const match = profile.variants.find((variant) => variant.name === forcedVariant);
    if (match) return match;
  }

  const totalWeight = profile.variants.reduce((sum, variant) => sum + variant.weight, 0);
  const bucket = hashToBucket(routeSeed(input, profile.profile), totalWeight);
  let cursor = 0;
  for (const variant of profile.variants) {
    cursor += variant.weight;
    if (bucket < cursor) return variant;
  }
  return profile.variants[profile.variants.length - 1];
}

function wasVariantForced(input: RouterInput, profile: ProductRouteProfile): boolean {
  const forcedVariant = firstString(input.metadata?.route_variant, input.metadata?.product_route_variant);
  return Boolean(forcedVariant && profile.variants.some((variant) => variant.name === forcedVariant));
}

function routeSeed(input: RouterInput, profile: string): string {
  return [
    firstString(input.metadata?.route_seed, input.metadata?.routing_seed),
    input.request_id,
    input.employee_id,
    input.team_id,
    profile
  ]
    .filter(Boolean)
    .join(":");
}

function hashToBucket(seed: string, totalWeight: number): number {
  const hash = createHash("sha256").update(seed).digest("hex").slice(0, 12);
  return Number.parseInt(hash, 16) % totalWeight;
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim();
}
