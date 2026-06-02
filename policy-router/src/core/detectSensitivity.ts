import type { ClassificationResult, Sensitivity } from "../types/router.js";

interface SensitivityRule {
  value: Sensitivity;
  regex: RegExp;
  reasonCode: string;
  confidence: number;
}

const secretRules: SensitivityRule[] = [
  {
    value: "S4",
    regex: /(api[_ -]?key|secret[_ -]?key|password\s*=|token\s*=|private key|aws_secret_access_key|openai_api_key|ssh private key|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})/i,
    reasonCode: "SENS_SECRET_DETECTED",
    confidence: 0.97
  }
];

const regulatedRules: SensitivityRule[] = [
  {
    value: "S3",
    regex: /(身份证|护照|银行卡|医疗记录|病历|员工薪资|员工工资|绩效|人事处分|社保|公积金|passport|bank card|medical record|salary|performance review|disciplinary)/i,
    reasonCode: "SENS_REGULATED_KEYWORD",
    confidence: 0.9
  },
  {
    value: "S3",
    regex: /((姓名|name).{0,20}(1[3-9]\d{9})|(1[3-9]\d{9}).{0,20}(姓名|name))/i,
    reasonCode: "SENS_NAME_PHONE_COMBO",
    confidence: 0.88
  }
];

const confidentialRules: SensitivityRule[] = [
  {
    value: "S2",
    regex: /(客户合同|合同金额|内部财务|未发布产品策略|客户名单|源代码片段|商业机密|confidential|customer list|source code|contract amount|unreleased product)/i,
    reasonCode: "SENS_CONFIDENTIAL_KEYWORD",
    confidence: 0.82
  },
  {
    value: "S2",
    regex: /```[\s\S]*(import |export |function |class |SELECT |CREATE TABLE|def |\{[\s\S]*\})[\s\S]*```/i,
    reasonCode: "SENS_SOURCE_CODE_SNIPPET",
    confidence: 0.7
  }
];

const internalRules: SensitivityRule[] = [
  {
    value: "S1",
    regex: /(内部流程|内部文档|项目计划|公司内部|内网|internal process|internal doc|project plan)/i,
    reasonCode: "SENS_INTERNAL_KEYWORD",
    confidence: 0.72
  }
];

export function detectSensitivity(text: string): ClassificationResult<Sensitivity> {
  for (const group of [secretRules, regulatedRules, confidentialRules, internalRules]) {
    const match = group.find((rule) => rule.regex.test(text));
    if (match) {
      return { value: match.value, confidence: match.confidence, reason_codes: [match.reasonCode] };
    }
  }

  return { value: "S0", confidence: 0.75, reason_codes: ["SENS_DEFAULT_PUBLIC"] };
}

