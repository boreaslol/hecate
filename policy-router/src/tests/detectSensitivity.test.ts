import { detectSensitivity } from "../core/detectSensitivity.js";

describe("detectSensitivity", () => {
  it("detects API key as S4", () => {
    expect(detectSensitivity("API_KEY=[REDACTED]").value).toBe("S4");
  });

  it("detects employee salary and performance as S3", () => {
    expect(detectSensitivity("这里有员工薪资和绩效记录").value).toBe("S3");
  });

  it("detects customer contract amount as S2", () => {
    expect(detectSensitivity("客户合同金额和客户名单如下").value).toBe("S2");
  });

  it("detects ordinary internal process as S1", () => {
    expect(detectSensitivity("这是普通内部流程和项目计划").value).toBe("S1");
  });

  it("detects public questions as S0", () => {
    expect(detectSensitivity("什么是 TypeScript 泛型？").value).toBe("S0");
  });
});
