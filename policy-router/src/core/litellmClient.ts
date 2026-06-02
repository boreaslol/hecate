export interface RedisLike {
  get(key: string): Promise<string | null>;
  setEx(key: string, seconds: number, value: string): Promise<unknown>;
}

export interface LiteLLMClientOptions {
  baseUrl: string;
  masterKey: string;
  redis?: RedisLike | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  cacheTtlSeconds?: number;
}

export interface LiteLLMResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  source: "network" | "cache";
}

export class LiteLLMClient {
  private readonly baseUrl: string;
  private readonly masterKey: string;
  private readonly redis: RedisLike | null;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly cacheTtlSeconds: number;

  constructor(options: LiteLLMClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.masterKey = options.masterKey;
    this.redis = options.redis ?? null;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 800;
    this.cacheTtlSeconds = options.cacheTtlSeconds ?? 60;
  }

  getKeyInfo(keyHashOrRawKey: string): Promise<LiteLLMResult<unknown>> {
    return this.getCached(`/key/info?key=${encodeURIComponent(keyHashOrRawKey)}`, `key:${keyHashOrRawKey}`);
  }

  getUserInfo(userId: string): Promise<LiteLLMResult<unknown>> {
    return this.getCached(`/user/info?user_id=${encodeURIComponent(userId)}`, `user:${userId}`);
  }

  getTeamInfo(teamId: string): Promise<LiteLLMResult<unknown>> {
    return this.getCached(`/team/info?team_id=${encodeURIComponent(teamId)}`, `team:${teamId}`);
  }

  getUserDailyActivity(userId: string, startDate: string, endDate: string): Promise<LiteLLMResult<unknown>> {
    const qs = new URLSearchParams({ user_id: userId, start_date: startDate, end_date: endDate });
    return this.getCached(`/user/daily/activity?${qs.toString()}`, `userDaily:${userId}:${startDate}:${endDate}`);
  }

  private async getCached<T>(path: string, cacheKeySuffix: string): Promise<LiteLLMResult<T>> {
    const cacheKey = `litellm:${cacheKeySuffix}`;
    if (this.redis) {
      const cached = await this.redis.get(cacheKey).catch(() => null);
      if (cached) {
        try {
          return { ok: true, data: JSON.parse(cached) as T, source: "cache" };
        } catch {
          // Ignore malformed cache entries.
        }
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.masterKey}`,
          "Content-Type": "application/json"
        },
        signal: controller.signal
      });

      if (!response.ok) {
        return { ok: false, error: `LiteLLM returned ${response.status}`, source: "network" };
      }
      const data = (await response.json()) as T;
      if (this.redis) {
        await this.redis.setEx(cacheKey, this.cacheTtlSeconds, JSON.stringify(data)).catch(() => undefined);
      }
      return { ok: true, data, source: "network" };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "LiteLLM request failed",
        source: "network"
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

