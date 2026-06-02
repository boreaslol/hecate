import type { AppConfig } from "../config.js";
import type { EmployeePolicyRecord, TeamPolicyRecord } from "../types/policy.js";
import type {
  MediaCapability,
  MediaDecisionControls,
  MediaDecisionResponse,
  MediaQuotaRule,
  MediaRequestInput
} from "../types/capability.js";
import type { Risk, Sensitivity } from "../types/router.js";

interface DecideMediaParams {
  input: MediaRequestInput;
  employeePolicy: EmployeePolicyRecord | null;
  teamPolicy: TeamPolicyRecord | null;
  sensitivity: Sensitivity;
  config: AppConfig;
}

const endpointByCapability: Partial<Record<MediaCapability, string>> = {
  minimax_image_generation: "https://api.minimax.io/v1/image_generation",
  minimax_video_generation: "https://api.minimax.io/v1/video_generation",
  minimax_speech_generation: "https://api.minimax.io/v1/t2a_v2",
  minimax_music_generation: "https://api.minimax.io/v1/music_generation",
  minimax_lyrics_generation: "https://api.minimax.io/v1/lyrics_generation",
  volcengine_image_generation: "https://ark.cn-beijing.volces.com/api/plan/v3/images/generations",
  volcengine_video_generation: "https://ark.cn-beijing.volces.com/api/plan/v3/contents/generations/tasks",
  volcengine_embedding: "https://ark.cn-beijing.volces.com/api/plan/v3"
};

export function decideMediaRoute(params: DecideMediaParams): MediaDecisionResponse {
  const { input, employeePolicy, teamPolicy, sensitivity, config } = params;
  const reasonCodes: string[] = [];
  const risk = riskForMedia(input.capability, sensitivity);
  const quota = mergeQuota(teamPolicy?.mediaQuota, employeePolicy?.mediaQuota, input.capability);
  const controls = mediaControls(config, teamPolicy, quota);

  const reject = (code: string, message: string): MediaDecisionResponse => {
    reasonCodes.push(code);
    return buildMediaResponse("reject", input, sensitivity, risk, reasonCodes, message, controls);
  };

  if (!employeePolicy || !employeePolicy.enabled) {
    return reject("EMPLOYEE_DISABLED", "Employee policy is missing or disabled.");
  }

  if (!teamPolicy || !teamPolicy.enabled) {
    return reject("TEAM_DISABLED", "Team policy is missing or disabled.");
  }

  if (input.provider === "minimax" && !input.capability.startsWith("minimax_")) {
    return reject("MEDIA_PROVIDER_CAPABILITY_MISMATCH", "Capability does not match the requested provider.");
  }

  if (input.provider === "volcengine" && !input.capability.startsWith("volcengine_")) {
    return reject("MEDIA_PROVIDER_CAPABILITY_MISMATCH", "Capability does not match the requested provider.");
  }

  if (employeePolicy.blockedCapabilities.includes(input.capability) || teamPolicy.blockedCapabilities.includes(input.capability)) {
    return reject("MEDIA_CAPABILITY_BLOCKED", "This media capability is blocked by policy.");
  }

  if (!capabilityAllowed(teamPolicy.allowedCapabilities, input.capability)) {
    reasonCodes.push("MEDIA_CAPABILITY_NOT_ALLOWED_FOR_TEAM");
    return buildMediaResponse(
      "needs_approval",
      input,
      sensitivity,
      risk,
      reasonCodes,
      "This media capability needs approval for the team.",
      controls
    );
  }

  if (
    employeePolicy.allowedCapabilities.length > 0 &&
    !capabilityAllowed(employeePolicy.allowedCapabilities, input.capability)
  ) {
    reasonCodes.push("MEDIA_CAPABILITY_NOT_ALLOWED_FOR_EMPLOYEE");
    return buildMediaResponse(
      "needs_approval",
      input,
      sensitivity,
      risk,
      reasonCodes,
      "This media capability needs approval for the employee.",
      controls
    );
  }

  if (sensitivity === "S4") {
    return reject("SECRET_DATA_REJECT", "Secret-like data is not allowed in media prompts.");
  }

  if (sensitivity === "S3" && !employeePolicy.canHandleSensitive) {
    reasonCodes.push("SENSITIVE_DATA_APPROVAL_REQUIRED");
    return buildMediaResponse(
      "needs_approval",
      input,
      sensitivity,
      risk,
      reasonCodes,
      "Regulated or HR-sensitive data needs approval for this employee.",
      controls
    );
  }

  if (
    typeof quota.monthlyRequests === "number" &&
    typeof input.monthly_request_count === "number" &&
    input.monthly_request_count >= quota.monthlyRequests
  ) {
    return reject("MEDIA_QUOTA_EXHAUSTED", "Monthly media request quota is exhausted.");
  }

  if (
    typeof quota.monthlyTokens === "number" &&
    typeof input.monthly_token_usage === "number" &&
    input.monthly_token_usage >= quota.monthlyTokens
  ) {
    return reject("TOKEN_BUDGET_EXHAUSTED", "Monthly media token budget is exhausted.");
  }

  if (input.monthly_request_count === undefined && quota.monthlyRequests !== undefined) {
    reasonCodes.push("MEDIA_QUOTA_USAGE_NOT_PROVIDED");
  }

  reasonCodes.push("MEDIA_AUDIT_PERSIST_REQUIRED");
  return buildMediaResponse(
    "allow",
    input,
    sensitivity,
    risk,
    reasonCodes,
    "Media request is allowed by policy. Media inputs and outputs must be persisted for audit.",
    controls
  );
}

function buildMediaResponse(
  decision: MediaDecisionResponse["decision"],
  input: MediaRequestInput,
  sensitivity: Sensitivity,
  risk: Risk,
  reasonCodes: string[],
  humanMessage: string,
  controls: MediaDecisionControls
): MediaDecisionResponse {
  return {
    decision,
    capability: input.capability,
    provider: input.provider,
    requested_model: input.requested_model,
    routed_model: input.requested_model,
    endpoint: endpointByCapability[input.capability] ?? null,
    sensitivity,
    risk,
    reason_codes: [...new Set(reasonCodes)],
    human_message: humanMessage,
    controls
  };
}

function capabilityAllowed(allowed: (MediaCapability | "*")[], capability: MediaCapability): boolean {
  return allowed.includes("*") || allowed.includes(capability);
}

function mergeQuota(
  teamQuota: TeamPolicyRecord["mediaQuota"] | undefined,
  employeeQuota: EmployeePolicyRecord["mediaQuota"] | undefined,
  capability: MediaCapability
): MediaQuotaRule {
  return {
    ...quotaFor(teamQuota, capability),
    ...quotaFor(employeeQuota, capability)
  };
}

function quotaFor(quota: unknown, capability: MediaCapability): MediaQuotaRule {
  if (!quota || typeof quota !== "object" || Array.isArray(quota)) return {};
  const quotaMap = quota as Record<string, unknown>;
  const wildcard = normalizeQuotaRule(quotaMap["*"]);
  const specific = normalizeQuotaRule(quotaMap[capability]);
  return { ...wildcard, ...specific };
}

function normalizeQuotaRule(value: unknown): MediaQuotaRule {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const object = value as Record<string, unknown>;
  return {
    monthlyRequests: optionalPositiveInt(object.monthlyRequests),
    monthlyTokens: optionalPositiveInt(object.monthlyTokens),
    maxInputBytes: optionalPositiveInt(object.maxInputBytes),
    maxOutputFiles: optionalPositiveInt(object.maxOutputFiles)
  };
}

function optionalPositiveInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
}

function mediaControls(config: AppConfig, teamPolicy: TeamPolicyRecord | null, quota: MediaQuotaRule): MediaDecisionControls {
  const auditPolicy = teamPolicy?.mediaAuditPolicy;
  const storageDir = auditPolicy?.storageDir ?? config.MEDIA_AUDIT_STORAGE_DIR;
  return {
    audit_required: true,
    persist_media: auditPolicy?.persistMedia !== false,
    media_storage: {
      storage: auditPolicy?.storage ?? "local",
      storage_dir: storageDir,
      retain_days: auditPolicy?.retainDays
    },
    monthly_request_limit: quota.monthlyRequests,
    monthly_token_budget: quota.monthlyTokens,
    max_input_bytes: quota.maxInputBytes,
    max_output_files: quota.maxOutputFiles
  };
}

function riskForMedia(capability: MediaCapability, sensitivity: Sensitivity): Risk {
  if (sensitivity === "S4") return "R3";
  if (sensitivity === "S3") return "R2";
  if (capability.includes("video") || capability.includes("music") || capability.includes("speech")) return "R1";
  return "R0";
}
