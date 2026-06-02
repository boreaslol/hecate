CREATE TABLE "EmployeePolicy" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "employeeEmail" TEXT,
  "teamId" TEXT NOT NULL,
  "role" TEXT,
  "permissionLevel" TEXT NOT NULL,
  "maxTier" TEXT NOT NULL,
  "monthlyBudgetUsd" DECIMAL(12,2) NOT NULL,
  "canHandleSensitive" BOOLEAN NOT NULL DEFAULT false,
  "canUseReasoning" BOOLEAN NOT NULL DEFAULT false,
  "allowedIntents" JSONB NOT NULL,
  "blockedIntents" JSONB NOT NULL,
  "modelOverrides" JSONB NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeePolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeamPolicy" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "teamName" TEXT NOT NULL,
  "defaultMaxTier" TEXT NOT NULL,
  "teamBudgetUsd" DECIMAL(12,2) NOT NULL,
  "allowedProviders" JSONB NOT NULL,
  "blockedProvidersForSensitiveData" JSONB NOT NULL,
  "auditRequiredFor" JSONB NOT NULL,
  "sensitivePolicy" JSONB NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TeamPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RouterAuditLog" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "litellmCallId" TEXT,
  "employeeId" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "apiKeyHash" TEXT,
  "requestedModel" TEXT NOT NULL,
  "routedModel" TEXT,
  "decision" TEXT NOT NULL,
  "intent" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL,
  "sensitivity" TEXT NOT NULL,
  "risk" TEXT NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL,
  "reasonCodes" JSONB NOT NULL,
  "humanMessage" TEXT NOT NULL,
  "controls" JSONB NOT NULL,
  "monthlySpendUsd" DECIMAL(12,4),
  "remainingBudgetUsd" DECIMAL(12,4),
  "latestUserTextHash" TEXT,
  "latestUserTextLength" INTEGER,
  "promptExcerpt" TEXT,
  "latencyMs" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RouterAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RouterDecisionCache" (
  "id" TEXT NOT NULL,
  "cacheKey" TEXT NOT NULL,
  "decisionJson" JSONB NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RouterDecisionCache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployeePolicy_employeeId_key" ON "EmployeePolicy"("employeeId");
CREATE INDEX "EmployeePolicy_teamId_idx" ON "EmployeePolicy"("teamId");
CREATE UNIQUE INDEX "TeamPolicy_teamId_key" ON "TeamPolicy"("teamId");
CREATE INDEX "RouterAuditLog_employeeId_createdAt_idx" ON "RouterAuditLog"("employeeId", "createdAt");
CREATE INDEX "RouterAuditLog_teamId_createdAt_idx" ON "RouterAuditLog"("teamId", "createdAt");
CREATE INDEX "RouterAuditLog_requestId_idx" ON "RouterAuditLog"("requestId");
CREATE UNIQUE INDEX "RouterDecisionCache_cacheKey_key" ON "RouterDecisionCache"("cacheKey");
CREATE INDEX "RouterDecisionCache_expiresAt_idx" ON "RouterDecisionCache"("expiresAt");

