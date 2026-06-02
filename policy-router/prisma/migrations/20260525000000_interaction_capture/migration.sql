CREATE TABLE "LlmInteraction" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "litellmCallId" TEXT,
  "employeeId" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "apiKeyHash" TEXT,
  "clientApp" TEXT,
  "channel" TEXT,
  "userAgent" TEXT,
  "requestedModel" TEXT NOT NULL,
  "routedModel" TEXT,
  "decision" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "intent" TEXT,
  "difficulty" TEXT,
  "sensitivity" TEXT,
  "risk" TEXT,
  "reasonCodes" JSONB NOT NULL DEFAULT '[]',
  "promptHash" TEXT,
  "promptLength" INTEGER,
  "requestRedactedPreview" TEXT,
  "responseRedactedPreview" TEXT,
  "requestBodyEncrypted" JSONB,
  "responseEncrypted" JSONB,
  "errorEncrypted" JSONB,
  "inputTokens" INTEGER,
  "outputTokens" INTEGER,
  "totalTokens" INTEGER,
  "latencyMs" INTEGER,
  "retentionUntil" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LlmInteraction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LlmInteractionMessage" (
  "id" TEXT NOT NULL,
  "interactionId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "contentHash" TEXT,
  "contentLength" INTEGER,
  "contentRedactedPreview" TEXT,
  "contentEncrypted" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LlmInteractionMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LlmInteractionReadAudit" (
  "id" TEXT NOT NULL,
  "interactionId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "requesterIp" TEXT,
  "includeContent" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LlmInteractionReadAudit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LlmInteraction_requestId_key" ON "LlmInteraction"("requestId");
CREATE INDEX "LlmInteraction_employeeId_createdAt_idx" ON "LlmInteraction"("employeeId", "createdAt");
CREATE INDEX "LlmInteraction_teamId_createdAt_idx" ON "LlmInteraction"("teamId", "createdAt");
CREATE INDEX "LlmInteraction_status_createdAt_idx" ON "LlmInteraction"("status", "createdAt");
CREATE INDEX "LlmInteraction_retentionUntil_idx" ON "LlmInteraction"("retentionUntil");
CREATE INDEX "LlmInteractionMessage_interactionId_sequence_idx" ON "LlmInteractionMessage"("interactionId", "sequence");
CREATE INDEX "LlmInteractionReadAudit_interactionId_createdAt_idx" ON "LlmInteractionReadAudit"("interactionId", "createdAt");
CREATE INDEX "LlmInteractionReadAudit_requestId_createdAt_idx" ON "LlmInteractionReadAudit"("requestId", "createdAt");

ALTER TABLE "LlmInteractionMessage" ADD CONSTRAINT "LlmInteractionMessage_interactionId_fkey" FOREIGN KEY ("interactionId") REFERENCES "LlmInteraction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LlmInteractionReadAudit" ADD CONSTRAINT "LlmInteractionReadAudit_interactionId_fkey" FOREIGN KEY ("interactionId") REFERENCES "LlmInteraction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
