import { classifyIntent } from "../core/classifyIntent.js";

describe("classifyIntent", () => {
  it("classifies translation requests", () => {
    expect(classifyIntent("请翻译成英文").value).toBe("translation");
  });

  it("classifies polished email requests", () => {
    expect(classifyIntent("帮我润色这封邮件，让语气更礼貌").value).toBe("writing_polish");
  });

  it("classifies stack trace errors as code_debug", () => {
    expect(classifyIntent("Here is a stack trace: TypeError: cannot read property").value).toBe("code_debug");
  });

  it("classifies architecture design requests", () => {
    expect(classifyIntent("帮我做一个高并发系统设计，包含缓存和队列").value).toBe("system_design");
  });

  it("classifies contract and salary requests as legal_finance_hr", () => {
    expect(classifyIntent("请分析合同条款和员工薪资风险").value).toBe("legal_finance_hr");
  });

  it("classifies security vulnerability requests", () => {
    expect(classifyIntent("帮我做 XSS 漏洞和权限绕过的安全审计").value).toBe("security_review");
  });

  it("does not classify generic context token wording as security review", () => {
    const result = classifyIntent("当前上下文 token 预算 128k，请先介绍自己并查看当前所在项目和开发环境");
    expect(result.value).toBe("simple_code");
    expect(result.reason_codes).toContain("INTENT_CODEBASE_CONTEXT_KEYWORD");
  });

  it("classifies explicit token leakage checks as security review", () => {
    expect(classifyIntent("帮我检查这段代码是否存在 token 泄露风险").value).toBe("security_review");
  });
});
