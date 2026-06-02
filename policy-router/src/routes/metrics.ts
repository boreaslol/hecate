import type { FastifyInstance } from "fastify";

export function registerMetricsRoutes(app: FastifyInstance): void {
  app.get("/metrics", async (_request, reply) => {
    reply.type("text/plain; version=0.0.4");
    return [
      "# HELP router_decision_total Total router decisions.",
      "# TYPE router_decision_total counter",
      "router_decision_total 0",
      "# HELP router_latency_ms Router latency in milliseconds.",
      "# TYPE router_latency_ms summary",
      "router_latency_ms_count 0",
      "router_latency_ms_sum 0"
    ].join("\n");
  });
}

