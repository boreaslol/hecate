import { estimateDifficulty } from "../core/estimateDifficulty.js";

describe("estimateDifficulty", () => {
  it("classifies simple rewrite as L0", () => {
    expect(estimateDifficulty("帮我简单改写这句话", "writing_polish").value).toBe("L0");
  });

  it("classifies ordinary debug as L2", () => {
    expect(estimateDifficulty("TypeError: Cannot read properties of undefined，帮我 debug", "code_debug").value).toBe("L2");
  });

  it("classifies system design as L3", () => {
    expect(estimateDifficulty("设计一个高并发微服务架构，包含缓存和队列", "system_design").value).toBe("L3");
  });

  it("classifies high-risk legal or HR tasks as L4", () => {
    expect(estimateDifficulty("判断裁员赔偿和绩效处理方案", "legal_finance_hr").value).toBe("L4");
  });
});

