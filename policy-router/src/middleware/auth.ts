import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";

interface RouterAuthOptions {
  adminKey: string;
  webUsername: string;
  webPassword: string;
}

export function registerAuth(app: FastifyInstance, options: RouterAuthOptions): void {
  app.addHook("preHandler", async (request, reply) => {
    const path = new URL(request.url, "http://policy-router.local").pathname;
    if (path === "/healthz") return;
    if (path === "/admin" || path.startsWith("/admin/")) {
      if (isValidBasicAuth(request.headers.authorization, options.webUsername, options.webPassword)) return;
      reply.header("WWW-Authenticate", 'Basic realm="LLM Gateway Admin", charset="UTF-8"');
      await reply.status(401).send({ error: "admin_login_required" });
      return;
    }

    const header = request.headers["x-router-admin-key"];
    const provided = Array.isArray(header) ? header[0] : header;
    if (!provided || !safeEqual(provided, options.adminKey)) {
      await reply.status(401).send({ error: "unauthorized" });
    }
  });
}

function isValidBasicAuth(header: string | undefined, username: string, password: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  const encoded = header.slice("Basic ".length).trim();
  let decoded = "";
  try {
    decoded = Buffer.from(encoded, "base64").toString("utf8");
  } catch {
    return false;
  }
  const separator = decoded.indexOf(":");
  if (separator < 0) return false;
  const providedUsername = decoded.slice(0, separator);
  const providedPassword = decoded.slice(separator + 1);
  return safeEqual(providedUsername, username) && safeEqual(providedPassword, password);
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}
