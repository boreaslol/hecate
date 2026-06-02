UPDATE policy_router."TeamPolicy"
SET "sensitivePolicy" =
  coalesce("sensitivePolicy", '{}'::jsonb)
  || '{"enforcementMode":"observe","s4":"observe","s3Model":"private-sensitive-chat"}'::jsonb,
  "updatedAt" = CURRENT_TIMESTAMP;
