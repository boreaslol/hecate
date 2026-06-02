import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const commonProviders = ["openai", "anthropic", "azure", "bedrock", "local", "volcengine", "minimax"];
const allMediaCapabilities = [
  "minimax_image_generation",
  "minimax_video_generation",
  "minimax_speech_generation",
  "minimax_music_generation",
  "minimax_lyrics_generation",
  "minimax_mcp_web_search",
  "minimax_mcp_understand_image",
  "volcengine_embedding",
  "volcengine_image_generation",
  "volcengine_video_generation"
];
const creativeMediaCapabilities = [
  "minimax_image_generation",
  "minimax_video_generation",
  "minimax_speech_generation",
  "minimax_music_generation",
  "minimax_lyrics_generation",
  "volcengine_image_generation",
  "volcengine_video_generation"
];
const defaultMediaAuditPolicy = {
  persistMedia: true,
  storage: "local",
  storageDir: "/var/lib/policy-router/media-audit",
  retainDays: 30,
  storePromptExcerpt: false
};
const observeSensitivePolicy = { s3Model: "private-sensitive-chat", s4: "observe", enforcementMode: "observe" };

async function main() {
  await prisma.teamPolicy.upsert({
    where: { teamId: "engineering" },
    update: {},
    create: {
      teamId: "engineering",
      teamName: "Engineering",
      defaultMaxTier: "T3",
      teamBudgetUsd: 5000,
      monthlyTokenBudget: 10_000_000,
      allowedProviders: commonProviders,
      blockedProvidersForSensitiveData: ["openai", "anthropic"],
      auditRequiredFor: ["security_review", "system_design", "S2", "S3"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: allMediaCapabilities,
      blockedCapabilities: [],
      mediaQuota: {
        "*": { monthlyRequests: 1000, monthlyTokens: 5_000_000, maxInputBytes: 52_428_800, maxOutputFiles: 8 },
        minimax_video_generation: { monthlyRequests: 60, maxOutputFiles: 2 },
        volcengine_video_generation: { monthlyRequests: 60, maxOutputFiles: 2 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.upsert({
    where: { teamId: "marketing" },
    update: {},
    create: {
      teamId: "marketing",
      teamName: "Marketing",
      defaultMaxTier: "T2",
      teamBudgetUsd: 2000,
      monthlyTokenBudget: 4_000_000,
      allowedProviders: ["openai", "anthropic", "volcengine", "minimax"],
      blockedProvidersForSensitiveData: ["openai", "anthropic"],
      auditRequiredFor: ["customer_response", "product_strategy", "S2", "S3"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: creativeMediaCapabilities,
      blockedCapabilities: ["minimax_mcp_web_search", "minimax_mcp_understand_image"],
      mediaQuota: {
        "*": { monthlyRequests: 300, monthlyTokens: 1_000_000, maxInputBytes: 52_428_800, maxOutputFiles: 8 },
        minimax_video_generation: { monthlyRequests: 30, maxOutputFiles: 2 },
        volcengine_video_generation: { monthlyRequests: 30, maxOutputFiles: 2 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.upsert({
    where: { teamId: "sales" },
    update: {},
    create: {
      teamId: "sales",
      teamName: "Sales",
      defaultMaxTier: "T2",
      teamBudgetUsd: 1500,
      monthlyTokenBudget: 3_000_000,
      allowedProviders: ["openai", "anthropic", "minimax"],
      blockedProvidersForSensitiveData: ["openai", "anthropic"],
      auditRequiredFor: ["customer_response", "S2", "S3"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: ["minimax_image_generation", "minimax_speech_generation", "minimax_lyrics_generation"],
      blockedCapabilities: ["minimax_video_generation", "volcengine_video_generation"],
      mediaQuota: {
        "*": { monthlyRequests: 120, monthlyTokens: 500_000, maxInputBytes: 20_971_520, maxOutputFiles: 4 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.upsert({
    where: { teamId: "hr" },
    update: {},
    create: {
      teamId: "hr",
      teamName: "HR",
      defaultMaxTier: "T5",
      teamBudgetUsd: 1000,
      monthlyTokenBudget: 2_000_000,
      allowedProviders: ["azure"],
      blockedProvidersForSensitiveData: ["openai", "anthropic", "bedrock"],
      auditRequiredFor: ["legal_finance_hr", "S2", "S3"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: [],
      blockedCapabilities: allMediaCapabilities,
      mediaQuota: {},
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.upsert({
    where: { teamId: "platform" },
    update: {},
    create: {
      teamId: "platform",
      teamName: "Platform",
      defaultMaxTier: "T5",
      teamBudgetUsd: 10000,
      monthlyTokenBudget: 50_000_000,
      allowedProviders: commonProviders,
      blockedProvidersForSensitiveData: ["openai", "anthropic"],
      auditRequiredFor: ["*"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: ["*"],
      blockedCapabilities: [],
      mediaQuota: {
        "*": { monthlyRequests: 10_000, monthlyTokens: 20_000_000, maxInputBytes: 104_857_600, maxOutputFiles: 16 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.employeePolicy.upsert({
    where: { employeeId: "u_admin_001" },
    update: {},
    create: {
      employeeId: "u_admin_001",
      employeeEmail: "admin@example.com",
      teamId: "platform",
      role: "admin",
      permissionLevel: "P4",
      maxTier: "T5",
      monthlyBudgetUsd: 1000,
      monthlyTokenBudget: 10_000_000,
      canHandleSensitive: true,
      canUseReasoning: true,
      allowedIntents: ["*"],
      blockedIntents: [],
      allowedCapabilities: ["*"],
      blockedCapabilities: [],
      modelOverrides: {},
      mediaQuota: {},
      enabled: true
    }
  });

  await prisma.employeePolicy.upsert({
    where: { employeeId: "u_eng_001" },
    update: {},
    create: {
      employeeId: "u_eng_001",
      employeeEmail: "eng@example.com",
      teamId: "engineering",
      role: "software_engineer",
      permissionLevel: "P2",
      maxTier: "T3",
      monthlyBudgetUsd: 100,
      monthlyTokenBudget: 1_000_000,
      canHandleSensitive: false,
      canUseReasoning: false,
      allowedIntents: [
        "general_qa",
        "writing_polish",
        "translation",
        "summarization",
        "knowledge_lookup",
        "simple_code",
        "code_debug",
        "system_design",
        "security_review"
      ],
      blockedIntents: ["legal_finance_hr"],
      allowedCapabilities: [],
      blockedCapabilities: [],
      modelOverrides: {},
      mediaQuota: {},
      enabled: true
    }
  });

  await prisma.employeePolicy.upsert({
    where: { employeeId: "u_mkt_001" },
    update: {},
    create: {
      employeeId: "u_mkt_001",
      employeeEmail: "marketing@example.com",
      teamId: "marketing",
      role: "marketing_specialist",
      permissionLevel: "P1",
      maxTier: "T2",
      monthlyBudgetUsd: 50,
      monthlyTokenBudget: 500_000,
      canHandleSensitive: false,
      canUseReasoning: false,
      allowedIntents: [
        "general_qa",
        "writing_polish",
        "translation",
        "summarization",
        "customer_response",
        "product_strategy"
      ],
      blockedIntents: ["legal_finance_hr", "security_review"],
      allowedCapabilities: [],
      blockedCapabilities: [],
      modelOverrides: {},
      mediaQuota: {},
      enabled: true
    }
  });

  await prisma.employeePolicy.upsert({
    where: { employeeId: "u_sales_001" },
    update: {},
    create: {
      employeeId: "u_sales_001",
      employeeEmail: "sales@example.com",
      teamId: "sales",
      role: "sales",
      permissionLevel: "P1",
      maxTier: "T2",
      monthlyBudgetUsd: 60,
      monthlyTokenBudget: 500_000,
      canHandleSensitive: false,
      canUseReasoning: false,
      allowedIntents: ["general_qa", "writing_polish", "translation", "summarization", "customer_response"],
      blockedIntents: ["legal_finance_hr", "security_review"],
      allowedCapabilities: [],
      blockedCapabilities: [],
      modelOverrides: {},
      mediaQuota: {},
      enabled: true
    }
  });

  await prisma.employeePolicy.upsert({
    where: { employeeId: "u_guest_001" },
    update: {},
    create: {
      employeeId: "u_guest_001",
      employeeEmail: "guest@example.com",
      teamId: "marketing",
      role: "guest",
      permissionLevel: "P0",
      maxTier: "T1",
      monthlyBudgetUsd: 10,
      monthlyTokenBudget: 100_000,
      canHandleSensitive: false,
      canUseReasoning: false,
      allowedIntents: ["general_qa", "writing_polish", "translation", "summarization"],
      blockedIntents: ["legal_finance_hr", "security_review", "system_design", "agent_planning"],
      allowedCapabilities: [],
      blockedCapabilities: allMediaCapabilities,
      modelOverrides: {},
      mediaQuota: {},
      enabled: true
    }
  });

  await prisma.teamPolicy.update({
    where: { teamId: "engineering" },
    data: {
      monthlyTokenBudget: 10_000_000,
      allowedProviders: commonProviders,
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: allMediaCapabilities,
      blockedCapabilities: [],
      mediaQuota: {
        "*": { monthlyRequests: 1000, monthlyTokens: 5_000_000, maxInputBytes: 52_428_800, maxOutputFiles: 8 },
        minimax_video_generation: { monthlyRequests: 60, maxOutputFiles: 2 },
        volcengine_video_generation: { monthlyRequests: 60, maxOutputFiles: 2 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.update({
    where: { teamId: "marketing" },
    data: {
      monthlyTokenBudget: 4_000_000,
      allowedProviders: ["openai", "anthropic", "volcengine", "minimax"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: creativeMediaCapabilities,
      blockedCapabilities: ["minimax_mcp_web_search", "minimax_mcp_understand_image"],
      mediaQuota: {
        "*": { monthlyRequests: 300, monthlyTokens: 1_000_000, maxInputBytes: 52_428_800, maxOutputFiles: 8 },
        minimax_video_generation: { monthlyRequests: 30, maxOutputFiles: 2 },
        volcengine_video_generation: { monthlyRequests: 30, maxOutputFiles: 2 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.update({
    where: { teamId: "sales" },
    data: {
      monthlyTokenBudget: 3_000_000,
      allowedProviders: ["openai", "anthropic", "minimax"],
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: ["minimax_image_generation", "minimax_speech_generation", "minimax_lyrics_generation"],
      blockedCapabilities: ["minimax_video_generation", "volcengine_video_generation"],
      mediaQuota: {
        "*": { monthlyRequests: 120, monthlyTokens: 500_000, maxInputBytes: 20_971_520, maxOutputFiles: 4 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.update({
    where: { teamId: "hr" },
    data: {
      monthlyTokenBudget: 2_000_000,
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: [],
      blockedCapabilities: allMediaCapabilities,
      mediaQuota: {},
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.teamPolicy.update({
    where: { teamId: "platform" },
    data: {
      monthlyTokenBudget: 50_000_000,
      allowedProviders: commonProviders,
      sensitivePolicy: observeSensitivePolicy,
      allowedCapabilities: ["*"],
      blockedCapabilities: [],
      mediaQuota: {
        "*": { monthlyRequests: 10_000, monthlyTokens: 20_000_000, maxInputBytes: 104_857_600, maxOutputFiles: 16 }
      },
      mediaAuditPolicy: defaultMediaAuditPolicy
    }
  });

  await prisma.employeePolicy.update({
    where: { employeeId: "u_admin_001" },
    data: {
      monthlyTokenBudget: 10_000_000,
      allowedCapabilities: ["*"],
      blockedCapabilities: [],
      mediaQuota: {}
    }
  });

  await prisma.employeePolicy.update({
    where: { employeeId: "u_eng_001" },
    data: {
      monthlyTokenBudget: 1_000_000,
      allowedCapabilities: [],
      blockedCapabilities: [],
      mediaQuota: {}
    }
  });

  await prisma.employeePolicy.update({
    where: { employeeId: "u_mkt_001" },
    data: {
      monthlyTokenBudget: 500_000,
      allowedCapabilities: [],
      blockedCapabilities: [],
      mediaQuota: {}
    }
  });

  await prisma.employeePolicy.update({
    where: { employeeId: "u_sales_001" },
    data: {
      monthlyTokenBudget: 500_000,
      allowedCapabilities: [],
      blockedCapabilities: [],
      mediaQuota: {}
    }
  });

  await prisma.employeePolicy.update({
    where: { employeeId: "u_guest_001" },
    data: {
      monthlyTokenBudget: 100_000,
      allowedCapabilities: [],
      blockedCapabilities: allMediaCapabilities,
      mediaQuota: {}
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
