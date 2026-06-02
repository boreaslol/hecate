ALTER TABLE "RouterAuditLog"
  ADD COLUMN "executionModel" TEXT,
  ADD COLUMN "routingProfile" TEXT,
  ADD COLUMN "routeVariant" TEXT,
  ADD COLUMN "routeTags" JSONB NOT NULL DEFAULT '[]';

ALTER TABLE "LlmInteraction"
  ADD COLUMN "executionModel" TEXT,
  ADD COLUMN "routingProfile" TEXT,
  ADD COLUMN "routeVariant" TEXT,
  ADD COLUMN "routeTags" JSONB NOT NULL DEFAULT '[]';

CREATE INDEX "RouterAuditLog_executionModel_createdAt_idx" ON "RouterAuditLog"("executionModel", "createdAt");
CREATE INDEX "LlmInteraction_executionModel_createdAt_idx" ON "LlmInteraction"("executionModel", "createdAt");
