import { createClient } from "redis";

export async function createRedisClient(url: string): Promise<ReturnType<typeof createClient> | null> {
  const client = createClient({ url });
  client.on("error", () => {
    // Connection errors are handled by callers through cache misses.
  });

  try {
    await client.connect();
    return client;
  } catch {
    return null;
  }
}
