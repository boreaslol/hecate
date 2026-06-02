import { computeSpendContext } from "../core/budget.js";
import { LiteLLMClient } from "../core/litellmClient.js";
import { employeePolicy, routerInput } from "./helpers.js";

describe("LiteLLM client and budget fallback", () => {
  it("returns fallback spend context when LiteLLM API fails", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("nope", { status: 500 }));
    const client = new LiteLLMClient({
      baseUrl: "http://litellm.test",
      masterKey: "test-master-key",
      fetchImpl
    });

    const context = await computeSpendContext({
      input: routerInput(),
      employeePolicy: employeePolicy(),
      litellmClient: client,
      now: new Date("2026-05-22T00:00:00Z")
    });

    expect(context.source).toBe("fallback");
    expect(context.lookupFailed).toBe(true);
  });

  it("uses Redis cache and avoids repeated LiteLLM fetches", async () => {
    const memory = new Map<string, string>();
    const redis = {
      get: vi.fn(async (key: string) => memory.get(key) ?? null),
      setEx: vi.fn(async (key: string, _seconds: number, value: string) => {
        memory.set(key, value);
      })
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ user_info: { spend: 12 } }), { status: 200 }));
    const client = new LiteLLMClient({
      baseUrl: "http://litellm.test",
      masterKey: "test-master-key",
      fetchImpl,
      redis
    });

    const first = await client.getUserInfo("u_eng_001");
    const second = await client.getUserInfo("u_eng_001");

    expect(first.ok).toBe(true);
    expect(second.source).toBe("cache");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
