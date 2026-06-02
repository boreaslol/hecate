import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { prisma } from "./db/prisma.js";
import { LiteLLMClient } from "./core/litellmClient.js";
import { createRedisClient } from "./redis/client.js";

const config = loadConfig();
const redis = await createRedisClient(config.REDIS_URL);
const litellmClient = new LiteLLMClient({
  baseUrl: config.LITELLM_BASE_URL,
  masterKey: config.LITELLM_MASTER_KEY,
  redis
});

const app = await buildApp({ config, prisma, litellmClient });

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  await redis?.quit();
};

process.on("SIGINT", () => void shutdown().then(() => process.exit(0)));
process.on("SIGTERM", () => void shutdown().then(() => process.exit(0)));

await app.listen({ host: config.HOST, port: config.PORT });

