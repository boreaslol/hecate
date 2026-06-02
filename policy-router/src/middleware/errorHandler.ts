import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      void reply.status(400).send({
        error: "validation_error",
        issues: error.issues.map((issue) => ({ path: issue.path, message: issue.message }))
      });
      return;
    }

    request.log.error({ err: error }, "request failed");
    void reply.status(500).send({ error: "internal_error" });
  });
}

