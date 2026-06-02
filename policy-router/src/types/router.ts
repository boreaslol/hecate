import type { ModelName, Tier } from "./model.js";

export const intents = [
  "general_qa",
  "writing_polish",
  "translation",
  "summarization",
  "knowledge_lookup",
  "data_analysis",
  "simple_code",
  "code_debug",
  "system_design",
  "product_strategy",
  "customer_response",
  "legal_finance_hr",
  "security_review",
  "agent_planning",
  "unsafe_or_disallowed",
  "unknown"
] as const;
export type Intent = (typeof intents)[number];

export const difficulties = ["L0", "L1", "L2", "L3", "L4"] as const;
export type Difficulty = (typeof difficulties)[number];

export const sensitivities = ["S0", "S1", "S2", "S3", "S4"] as const;
export type Sensitivity = (typeof sensitivities)[number];

export const risks = ["R0", "R1", "R2", "R3"] as const;
export type Risk = (typeof risks)[number];

export const decisions = [
  "allow",
  "rewrite_model",
  "downgrade",
  "upgrade",
  "reject",
  "needs_approval"
] as const;
export type Decision = (typeof decisions)[number];

export interface ClassificationResult<T> {
  value: T;
  confidence: number;
  reason_codes: string[];
}

export interface RouterMessage {
  role: "system" | "user" | "assistant" | "tool" | string;
  content: string | unknown[] | Record<string, unknown> | null;
}

export interface RouterInput {
  request_id: string;
  litellm_call_id?: string;
  employee_id: string;
  employee_email?: string;
  team_id: string;
  api_key_hash?: string;
  requested_model: string;
  messages: RouterMessage[];
  monthly_spend_usd?: number;
  remaining_budget_usd?: number;
  monthly_tokens_used?: number;
  remaining_tokens?: number;
  metadata?: {
    client_app?: string;
    channel?: string;
    user_agent?: string;
    original_request_metadata?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

export interface CombinedClassification {
  intent: Intent;
  difficulty: Difficulty;
  sensitivity: Sensitivity;
  risk: Risk;
  confidence: number;
  reason_codes: string[];
}

export interface RouterControls {
  max_tokens: number;
  temperature: number;
  audit_required: boolean;
}

export interface RouterDecisionResponse {
  decision: Decision;
  requested_model: string;
  routed_model: ModelName | null;
  routed_tier: Tier | null;
  execution_model: string | null;
  routing_profile: string | null;
  route_variant: string | null;
  route_tags: string[];
  intent: Intent;
  difficulty: Difficulty;
  sensitivity: Sensitivity;
  risk: Risk;
  confidence: number;
  reason_codes: string[];
  human_message: string;
  controls: RouterControls;
}
