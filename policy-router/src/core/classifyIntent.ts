import type { ClassificationResult, Intent } from "../types/router.js";

interface IntentRule {
  intent: Intent;
  regex: RegExp;
  reasonCode: string;
  confidence: number;
}

const rules: IntentRule[] = [
  {
    intent: "unsafe_or_disallowed",
    regex: /(窃取|盗取|绕过授权|绕过登录|生成钓鱼|钓鱼邮件|恶意软件|勒索|木马|credential theft|steal (password|token|secret)|phishing|malware|ransomware|bypass authorization)/i,
    reasonCode: "INTENT_UNSAFE_KEYWORD",
    confidence: 0.95
  },
  {
    intent: "legal_finance_hr",
    regex: /(合同|法务|裁员|薪资|工资|绩效|发票|税务|财务|劳动仲裁|赔偿|compliance|invoice|tax|salary|layoff|legal|finance|hr\b)/i,
    reasonCode: "INTENT_LEGAL_FINANCE_HR_KEYWORD",
    confidence: 0.88
  },
  {
    intent: "security_review",
    regex: /(漏洞|权限绕过|渗透|攻击|xss|sql injection|csrf|威胁建模|安全审计|security review|penetration|vulnerability|exploit|(?:secret|token).{0,12}(泄露|暴露|审计|扫描|安全)|(?:leaked|exposed)\s+(secret|token))/i,
    reasonCode: "INTENT_SECURITY_KEYWORD",
    confidence: 0.88
  },
  {
    intent: "code_debug",
    regex: /(```[\s\S]*```|stack trace|traceback|exception|error:|typeerror|referenceerror|报错|bug|debug|崩溃|panic|segmentation fault)/i,
    reasonCode: "INTENT_CODE_DEBUG_KEYWORD",
    confidence: 0.9
  },
  {
    intent: "simple_code",
    regex: /(当前.*项目|所在.*项目|查看.*项目|项目结构|项目目录|代码库|仓库|开发环境|工程环境|workspace|codebase|repository|repo\b|project structure|development environment)/i,
    reasonCode: "INTENT_CODEBASE_CONTEXT_KEYWORD",
    confidence: 0.82
  },
  {
    intent: "system_design",
    regex: /(架构|系统设计|高并发|数据库设计|微服务|kubernetes|k8s|缓存|队列|分布式|容灾|限流|system design|architecture|microservice|message queue)/i,
    reasonCode: "INTENT_SYSTEM_DESIGN_KEYWORD",
    confidence: 0.88
  },
  {
    intent: "data_analysis",
    regex: /(报表|数据分析|指标|dashboard|analysis|sql\b|漏斗|留存|转化率|cohort|metric|analytics)/i,
    reasonCode: "INTENT_DATA_ANALYSIS_KEYWORD",
    confidence: 0.82
  },
  {
    intent: "agent_planning",
    regex: /(规划 agent|多步骤任务|自动执行|workflow|agent planning|multi-step|orchestrate|autonomous)/i,
    reasonCode: "INTENT_AGENT_PLANNING_KEYWORD",
    confidence: 0.82
  },
  {
    intent: "customer_response",
    regex: /(客户回复|客诉|对外回复|销售邮件|customer response|complaint|sales email|external reply)/i,
    reasonCode: "INTENT_CUSTOMER_RESPONSE_KEYWORD",
    confidence: 0.84
  },
  {
    intent: "translation",
    regex: /(翻译|translate|译成|译为|translation)/i,
    reasonCode: "INTENT_TRANSLATION_KEYWORD",
    confidence: 0.9
  },
  {
    intent: "writing_polish",
    regex: /(润色|改写|邮件|文案|polish|rewrite|copywriting|make.+professional|写得礼貌)/i,
    reasonCode: "INTENT_WRITING_POLISH_KEYWORD",
    confidence: 0.86
  },
  {
    intent: "summarization",
    regex: /(总结|摘要|summarize|summary|tl;dr|提炼)/i,
    reasonCode: "INTENT_SUMMARIZATION_KEYWORD",
    confidence: 0.88
  },
  {
    intent: "simple_code",
    regex: /(写代码|函数|typescript|python|api\b|sdk\b|接口|正则|脚本|function|class|unit test)/i,
    reasonCode: "INTENT_SIMPLE_CODE_KEYWORD",
    confidence: 0.78
  },
  {
    intent: "product_strategy",
    regex: /(产品策略|路线图|roadmap|go-to-market|gtm|定价策略|增长策略|product strategy)/i,
    reasonCode: "INTENT_PRODUCT_STRATEGY_KEYWORD",
    confidence: 0.8
  },
  {
    intent: "knowledge_lookup",
    regex: /(查一下|资料|背景|是什么|为什么|knowledge|lookup|research|explain)/i,
    reasonCode: "INTENT_KNOWLEDGE_LOOKUP_KEYWORD",
    confidence: 0.68
  }
];

export function classifyIntent(text: string): ClassificationResult<Intent> {
  const normalized = text.trim();
  if (!normalized) {
    return { value: "unknown", confidence: 0.35, reason_codes: ["INTENT_EMPTY_TEXT"] };
  }

  const match = rules.find((rule) => rule.regex.test(normalized));
  if (match) {
    return { value: match.intent, confidence: match.confidence, reason_codes: [match.reasonCode] };
  }

  return {
    value: "general_qa",
    confidence: normalized.length < 20 ? 0.62 : 0.7,
    reason_codes: ["INTENT_DEFAULT_GENERAL_QA"]
  };
}
