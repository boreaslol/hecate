import type { RouterDecisionResponse, RouterInput } from "./router.js";
import type { SpendContext } from "./policy.js";
import type { MediaDecisionResponse, MediaRequestInput } from "./capability.js";

export interface AuditWriteInput {
  input: RouterInput;
  decision: RouterDecisionResponse;
  spendContext: SpendContext;
  latencyMs: number;
  latestUserText: string;
}

export interface MediaAuditWriteInput {
  input: MediaRequestInput;
  decision: MediaDecisionResponse;
  latencyMs: number;
}
