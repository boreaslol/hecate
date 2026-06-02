import { decideRoute } from "../core/decideRoute.js";
import { classification, employeePolicy, routerInput, spendContext, teamPolicy } from "./helpers.js";

describe("decideRoute", () => {
  it("downgrades simple writing requests from reasoning-chat to cheap-chat", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "reasoning-chat" }),
      classification: classification({ intent: "writing_polish", difficulty: "L0" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("downgrade");
    expect(result.routed_model).toBe("cheap-chat");
  });

  it("upgrades complex engineering debug requests from standard-chat to strong-chat", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "standard-chat" }),
      classification: classification({ intent: "code_debug", difficulty: "L3", risk: "R1" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("upgrade");
    expect(result.routed_model).toBe("strong-chat");
  });

  it("routes standard chat to the MiniMax fast product variant", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "standard-chat" }),
      classification: classification({ intent: "knowledge_lookup", difficulty: "L1" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.routed_model).toBe("standard-chat");
    expect(result.execution_model).toBe("minimax-m2-7-fast");
    expect(result.routing_profile).toBe("standard_minimax_fast");
    expect(result.route_variant).toBe("minimax-m2.7-highspeed");
  });

  it("routes frontend coding traffic to MiniMax fast", () => {
    const result = decideRoute({
      input: routerInput({
        requested_model: "coding-chat",
        messages: [{ role: "user", content: "帮我重构这个 React 页面组件和 Tailwind 样式" }]
      }),
      classification: classification({ intent: "simple_code", difficulty: "L2" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.routed_model).toBe("coding-chat");
    expect(result.execution_model).toBe("minimax-m2-7-fast");
    expect(result.routing_profile).toBe("coding_frontend_minimax_fast");
  });

  it("routes backend coding traffic to MiniMax fast", () => {
    const result = decideRoute({
      input: routerInput({
        requested_model: "coding-chat",
        messages: [{ role: "user", content: "排查后端 API 服务和 Postgres 查询超时的问题" }]
      }),
      classification: classification({ intent: "code_debug", difficulty: "L2" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.routed_model).toBe("coding-chat");
    expect(result.execution_model).toBe("minimax-m2-7-fast");
    expect(result.routing_profile).toBe("coding_backend_minimax_fast");
  });

  it("routes strong reasoning traffic through MiniMax M2.7", () => {
    const result = decideRoute({
      input: routerInput({
        requested_model: "strong-chat"
      }),
      classification: classification({ intent: "system_design", difficulty: "L3", risk: "R1" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.routed_model).toBe("strong-chat");
    expect(result.execution_model).toBe("minimax-m2-7");
    expect(result.routing_profile).toBe("strong_minimax_m2_7");
  });

  it("routes reasoning traffic through MiniMax M2.7 when allowed", () => {
    const result = decideRoute({
      input: routerInput({
        requested_model: "reasoning-chat"
      }),
      classification: classification({ intent: "system_design", difficulty: "L4", risk: "R1" }),
      employeePolicy: employeePolicy({ canUseReasoning: true, maxTier: "T4" }),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.routed_model).toBe("reasoning-chat");
    expect(result.execution_model).toBe("minimax-m2-7");
    expect(result.routing_profile).toBe("reasoning_minimax_m2_7");
  });

  it("rejects S4 secret data", () => {
    const result = decideRoute({
      input: routerInput(),
      classification: classification({ sensitivity: "S4", risk: "R3" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("reject");
    expect(result.reason_codes).toContain("SECRET_DATA_REJECT");
  });

  it("requires approval for S3 data without sensitive permission", () => {
    const result = decideRoute({
      input: routerInput(),
      classification: classification({ sensitivity: "S3", risk: "R2" }),
      employeePolicy: employeePolicy({ canHandleSensitive: false }),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("needs_approval");
    expect(result.reason_codes).toContain("SENSITIVE_DATA_APPROVAL_REQUIRED");
  });

  it("routes S3 data to private-sensitive-chat when employee can handle sensitive data", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "standard-chat" }),
      classification: classification({ sensitivity: "S3", risk: "R2" }),
      employeePolicy: employeePolicy({ canHandleSensitive: true, maxTier: "T5" }),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("rewrite_model");
    expect(result.routed_model).toBe("private-sensitive-chat");
  });

  it("rejects exhausted budgets", () => {
    const result = decideRoute({
      input: routerInput(),
      classification: classification(),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext({ remainingBudgetUsd: 0 })
    });

    expect(result.decision).toBe("reject");
    expect(result.reason_codes).toContain("BUDGET_EXHAUSTED");
  });

  it("caps employees at maxTier and records EMPLOYEE_MAX_TIER_CAP", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "strong-chat" }),
      classification: classification({ intent: "system_design", difficulty: "L3", risk: "R1" }),
      employeePolicy: employeePolicy({ maxTier: "T1" }),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(["downgrade", "needs_approval"]).toContain(result.decision);
    expect(result.reason_codes).toContain("EMPLOYEE_MAX_TIER_CAP");
  });

  it("rejects blocked intents", () => {
    const result = decideRoute({
      input: routerInput(),
      classification: classification({ intent: "legal_finance_hr" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("reject");
    expect(result.reason_codes).toContain("INTENT_BLOCKED_FOR_EMPLOYEE");
  });

  it("rejects unknown requested model names", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "openai/gpt-4o" }),
      classification: classification(),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy(),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("reject");
    expect(result.reason_codes).toContain("UNKNOWN_MODEL");
  });

  it("does not reject blocked intents in observe mode", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "standard-chat" }),
      classification: classification({ intent: "legal_finance_hr", difficulty: "L2", risk: "R1" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy({ sensitivePolicy: { enforcementMode: "observe" } }),
      spendContext: spendContext()
    });

    expect(["allow", "rewrite_model", "downgrade", "upgrade"]).toContain(result.decision);
    expect(result.reason_codes).toContain("POLICY_OBSERVE_MODE");
    expect(result.reason_codes).toContain("INTENT_BLOCKED_OBSERVE_WARNING");
  });

  it("preserves employee-selected recommended models in observe mode", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "reasoning-chat" }),
      classification: classification({ intent: "writing_polish", difficulty: "L0" }),
      employeePolicy: employeePolicy({ maxTier: "T3", canUseReasoning: false }),
      teamPolicy: teamPolicy({ sensitivePolicy: { enforcementMode: "observe" } }),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("allow");
    expect(result.routed_model).toBe("reasoning-chat");
    expect(result.reason_codes).toContain("USER_SELECTED_MODEL_PRESERVED");
    expect(result.reason_codes).toContain("USER_SELECTED_HIGHER_THAN_RECOMMENDED");
  });

  it("allows direct model aliases in observe mode", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "deepseek-v4-pro" }),
      classification: classification({ intent: "system_design", difficulty: "L3", risk: "R1" }),
      employeePolicy: employeePolicy({ maxTier: "T3", canUseReasoning: false }),
      teamPolicy: teamPolicy({ sensitivePolicy: { enforcementMode: "observe" } }),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("allow");
    expect(result.routed_model).toBe("deepseek-v4-pro");
    expect(result.execution_model).toBe("deepseek-v4-pro");
    expect(result.routing_profile).toBe("direct_deepseek_v4_pro");
  });

  it("allows MiniMax M3 as a direct Token Plan model in observe mode", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "minimax-m3" }),
      classification: classification({ intent: "code_debug", difficulty: "L3", risk: "R1" }),
      employeePolicy: employeePolicy({ maxTier: "T3", canUseReasoning: false }),
      teamPolicy: teamPolicy({ sensitivePolicy: { enforcementMode: "observe" } }),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("allow");
    expect(result.routed_model).toBe("minimax-m3");
    expect(result.execution_model).toBe("minimax-m3");
    expect(result.routing_profile).toBe("direct_minimax_m3");
    expect(result.route_tags).toEqual(["direct-select", "minimax", "token-plan", "m3"]);
  });

  it("does not reject S4 data in observe mode", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "coding-chat" }),
      classification: classification({ sensitivity: "S4", risk: "R3" }),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy({ sensitivePolicy: { enforcementMode: "observe" } }),
      spendContext: spendContext()
    });

    expect(["allow", "rewrite_model", "downgrade", "upgrade"]).toContain(result.decision);
    expect(result.reason_codes).toContain("SECRET_DATA_OBSERVE_WARNING");
    expect(result.reason_codes).toContain("CRITICAL_RISK_OBSERVE_WARNING");
  });

  it("rewrites unknown model names instead of rejecting in observe mode", () => {
    const result = decideRoute({
      input: routerInput({ requested_model: "openai/gpt-4o" }),
      classification: classification(),
      employeePolicy: employeePolicy(),
      teamPolicy: teamPolicy({ sensitivePolicy: { enforcementMode: "observe" } }),
      spendContext: spendContext()
    });

    expect(result.decision).toBe("rewrite_model");
    expect(result.routed_model).toBe("standard-chat");
    expect(result.reason_codes).toContain("UNKNOWN_MODEL_OBSERVE_REWRITE");
  });
});
