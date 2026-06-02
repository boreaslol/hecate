ALTER TABLE "EmployeePolicy"
  ADD COLUMN "monthlyTokenBudget" INTEGER NOT NULL DEFAULT 1000000,
  ADD COLUMN "allowedCapabilities" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "blockedCapabilities" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "mediaQuota" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "TeamPolicy"
  ADD COLUMN "monthlyTokenBudget" INTEGER NOT NULL DEFAULT 10000000,
  ADD COLUMN "allowedCapabilities" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "blockedCapabilities" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "mediaQuota" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "mediaAuditPolicy" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "RouterAuditLog"
  ADD COLUMN "monthlyTokensUsed" INTEGER,
  ADD COLUMN "remainingTokens" INTEGER;

CREATE TABLE "MediaAuditLog" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "apiKeyHash" TEXT,
  "capability" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "requestedModel" TEXT NOT NULL,
  "routedModel" TEXT,
  "decision" TEXT NOT NULL,
  "sensitivity" TEXT NOT NULL,
  "risk" TEXT NOT NULL,
  "reasonCodes" JSONB NOT NULL,
  "humanMessage" TEXT NOT NULL,
  "controls" JSONB NOT NULL,
  "monthlyRequestCount" INTEGER,
  "monthlyRequestLimit" INTEGER,
  "promptHash" TEXT,
  "promptLength" INTEGER,
  "promptExcerpt" TEXT,
  "inputMediaRefs" JSONB NOT NULL,
  "outputMediaRefs" JSONB NOT NULL,
  "mediaStorage" JSONB NOT NULL,
  "latencyMs" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MediaAuditLog_employeeId_createdAt_idx" ON "MediaAuditLog"("employeeId", "createdAt");
CREATE INDEX "MediaAuditLog_teamId_createdAt_idx" ON "MediaAuditLog"("teamId", "createdAt");
CREATE INDEX "MediaAuditLog_requestId_idx" ON "MediaAuditLog"("requestId");
CREATE INDEX "MediaAuditLog_capability_createdAt_idx" ON "MediaAuditLog"("capability", "createdAt");
