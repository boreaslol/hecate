import type { Difficulty, Intent, Risk, Sensitivity } from "../types/router.js";

export function estimateRisk(intent: Intent, sensitivity: Sensitivity, difficulty: Difficulty): Risk {
  if (intent === "unsafe_or_disallowed") return "R3";
  if (sensitivity === "S4") return "R3";
  if (intent === "legal_finance_hr" && sensitivity === "S3") return "R3";
  if (intent === "security_review" && difficulty === "L4") return "R3";
  if (intent === "security_review" && difficulty === "L3") return "R2";
  if (intent === "customer_response" && (difficulty === "L3" || difficulty === "L4")) return "R2";
  if (sensitivity === "S3" || difficulty === "L4") return "R2";
  if (sensitivity === "S2" || difficulty === "L3") return "R1";
  return "R0";
}
