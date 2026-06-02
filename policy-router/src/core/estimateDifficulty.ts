import type { ClassificationResult, Difficulty, Intent } from "../types/router.js";

export function estimateDifficulty(text: string, intent: Intent): ClassificationResult<Difficulty> {
  const trimmed = text.trim();
  const length = trimmed.length;
  const hasManyConstraints = /(同时|必须|需要.*并且|多个约束|multi-step|several constraints|tradeoff|权衡)/i.test(trimmed);
  const productionIncident = /(生产事故|线上故障|sev[0-9]|outage|incident|data loss|丢数据|宕机)/i.test(trimmed);
  const complexCode = /(```[\s\S]{800,}```|并发|死锁|内存泄漏|race condition|deadlock|memory leak)/i.test(trimmed);

  if (intent === "legal_finance_hr" || productionIncident || /(客户承诺|安全漏洞决策|高风险)/i.test(trimmed)) {
    return { value: "L4", confidence: 0.9, reason_codes: ["DIFFICULTY_HIGH_RISK_TASK"] };
  }

  if (intent === "system_design" || complexCode || (intent === "code_debug" && (length > 1200 || hasManyConstraints))) {
    return { value: "L3", confidence: 0.85, reason_codes: ["DIFFICULTY_COMPLEX_ENGINEERING"] };
  }

  if (intent === "code_debug" || intent === "data_analysis" || hasManyConstraints || length > 600) {
    return { value: "L2", confidence: 0.78, reason_codes: ["DIFFICULTY_CONTEXTUAL_TASK"] };
  }

  if ((intent === "writing_polish" || intent === "translation") && length < 280) {
    return { value: "L0", confidence: 0.86, reason_codes: ["DIFFICULTY_SIMPLE_EDIT"] };
  }

  if (length < 80 && ["general_qa", "writing_polish", "translation"].includes(intent)) {
    return { value: "L0", confidence: 0.78, reason_codes: ["DIFFICULTY_SHORT_SIMPLE"] };
  }

  return { value: "L1", confidence: 0.72, reason_codes: ["DIFFICULTY_STANDARD_TASK"] };
}

