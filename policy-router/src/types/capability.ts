export const mediaCapabilities = [
  "minimax_image_generation",
  "minimax_video_generation",
  "minimax_speech_generation",
  "minimax_music_generation",
  "minimax_lyrics_generation",
  "minimax_mcp_web_search",
  "minimax_mcp_understand_image",
  "volcengine_embedding",
  "volcengine_image_generation",
  "volcengine_video_generation"
] as const;

export type MediaCapability = (typeof mediaCapabilities)[number];

export const mediaProviders = ["minimax", "volcengine"] as const;
export type MediaProvider = (typeof mediaProviders)[number];

export interface MediaQuotaRule {
  monthlyRequests?: number;
  monthlyTokens?: number;
  maxInputBytes?: number;
  maxOutputFiles?: number;
}

export type MediaQuotaMap = Partial<Record<MediaCapability | "*", MediaQuotaRule>>;

export interface MediaAuditPolicy {
  persistMedia: boolean;
  storage: "local" | "object_storage" | string;
  storageDir?: string;
  retainDays?: number;
  storePromptExcerpt?: boolean;
}

export interface MediaRequestInput {
  request_id: string;
  employee_id: string;
  employee_email?: string;
  team_id: string;
  api_key_hash?: string;
  capability: MediaCapability;
  provider: MediaProvider;
  requested_model: string;
  prompt_text?: string;
  input_media_refs?: unknown[];
  output_media_refs?: unknown[];
  monthly_request_count?: number;
  monthly_token_usage?: number;
  metadata?: Record<string, unknown>;
}

export interface MediaDecisionControls {
  audit_required: boolean;
  persist_media: boolean;
  media_storage: {
    storage: string;
    storage_dir?: string;
    retain_days?: number;
  };
  monthly_request_limit?: number;
  monthly_token_budget?: number;
  max_input_bytes?: number;
  max_output_files?: number;
}

export interface MediaDecisionResponse {
  decision: "allow" | "reject" | "needs_approval";
  capability: MediaCapability;
  provider: MediaProvider;
  requested_model: string;
  routed_model: string | null;
  endpoint: string | null;
  sensitivity: "S0" | "S1" | "S2" | "S3" | "S4";
  risk: "R0" | "R1" | "R2" | "R3";
  reason_codes: string[];
  human_message: string;
  controls: MediaDecisionControls;
}
