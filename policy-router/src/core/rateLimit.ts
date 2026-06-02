export interface RateLimitResult {
  allowed: boolean;
  reason?: string;
}

export async function checkRateLimit(): Promise<RateLimitResult> {
  return { allowed: true };
}

