# Hecate

Hecate is a LiteLLM-backed LLM gateway with a TypeScript Policy Router. It keeps one OpenAI-compatible and Anthropic Messages-compatible API surface in front of multiple provider deployments, while policy decisions stay deterministic and testable.

```mermaid
flowchart TD
  A["Apps / SDKs / agents"] -->|Bearer LiteLLM virtual key + model alias| B["LiteLLM Proxy :4000"]
  B -->|pre-call hook| C["Policy Router :4100"]
  C --> D["Postgres policies + audit"]
  C --> E["Redis spend cache"]
  C --> F["LiteLLM Admin API usage lookup"]
  C -->|allow / rewrite / downgrade / upgrade / reject / needs_approval| B
  B -->|provider model + provider key from environment| G["OpenAI-compatible / Anthropic-compatible providers"]
```

## What It Does

- Presents stable model aliases such as `cheap-chat`, `standard-chat`, `coding-chat`, `strong-chat`, and `reasoning-chat`.
- Classifies requests by intent, difficulty, sensitivity, risk, budget, and team/user policy.
- Returns a deterministic routing decision instead of calling providers directly.
- Lets LiteLLM remain the source of truth for provider credentials, virtual keys, retries, spend, and token accounting.
- Stores audit metadata and optional encrypted interaction records.
- Includes a media policy decision endpoint for image/video/speech-style workflows before a future media proxy calls providers.

## Repository Shape

- `policy-router/`: Fastify + Prisma service for routing policy, audit, interaction capture, and media decisions.
- `litellm/`: LiteLLM proxy config and the Python pre-call hook that invokes the router.
- `scripts/`: local helper scripts for key creation, smoke tests, and curl examples.
- `docs/provider-inventory.md`: sanitized provider-mapping template and open questions.

The open-source repository intentionally excludes production deployment assets, private environment files, network topology, and real secrets.

## Quick Start

```bash
cp .env.example .env
docker compose up --build
```

Services:

- LiteLLM Proxy: `http://localhost:4000`
- Policy Router: `http://localhost:4100`
- Postgres: `localhost:5432`
- Redis: `localhost:6379`
- Adminer: `http://localhost:8080`

Run Policy Router migrations and seed data manually if needed:

```bash
cd policy-router
npm install
npm run prisma:generate
npm run migrate
npm run seed
```

## Configuration

Provider API keys are read from environment variables only. Do not put real provider keys in code, README examples, LiteLLM virtual-key metadata, or committed `.env` files.

For local development, `.env.example` includes harmless placeholders and public provider base URLs. Replace the empty provider key values only in your local `.env`:

```bash
VOLCENGINE_API_KEY=
MINIMAX_API_KEY=
MINIMAX_TOKEN_PLAN_API_KEY=
```

Local development keys such as `hecate-local-router-admin-placeholder` are placeholders. Generate long random values before exposing any service outside your laptop or lab network.

## Create A LiteLLM Virtual Key

```bash
./scripts/create-litellm-key.sh
```

Or directly:

```bash
curl -X POST http://localhost:4000/key/generate \
  -H "Authorization: Bearer hecate-local-litellm-master-placeholder" \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "u_eng_001",
    "team_id": "engineering",
    "models": ["cheap-chat", "standard-chat", "coding-chat", "strong-chat", "reasoning-chat", "private-sensitive-chat", "doubao-seed-2-mini", "doubao-seed-2-pro", "deepseek-v4-flash", "kimi-k2-6", "glm-5-1", "deepseek-v4-pro", "minimax-m2-7-fast", "minimax-m2-7", "minimax-m2-7-volcengine", "minimax-m3"],
    "metadata": {
      "employee_id": "u_eng_001",
      "employee_email": "eng@example.com",
      "team_id": "engineering",
      "client_app": "manual-test"
    }
  }'
```

## Call LiteLLM

Use any OpenAI-compatible SDK or Anthropic Messages-compatible SDK. Only change `base_url` and `api_key`; callers choose from the public aliases.

```text
OpenAI SDK base_url: http://localhost:4000/v1
Anthropic SDK base_url: http://localhost:4000
```

```bash
curl -X POST http://localhost:4000/v1/chat/completions \
  -H "Authorization: Bearer $LITELLM_VIRTUAL_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "reasoning-chat",
    "messages": [{"role": "user", "content": "Rewrite this note in a polite tone."}],
    "metadata": {"client_app": "curl"}
  }'
```

Anthropic Messages-compatible clients use the same LiteLLM virtual key and model aliases:

```bash
curl -X POST http://localhost:4000/v1/messages \
  -H "x-api-key: $LITELLM_VIRTUAL_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "standard-chat",
    "max_tokens": 512,
    "messages": [{"role": "user", "content": "Summarize these meeting notes."}]
  }'
```

The LiteLLM hook calls the Policy Router before provider execution. In observe mode, the router preserves the selected model and records warnings/recommendation deltas instead of forcing upgrades or downgrades. Strict auto-routing remains available in code.

## Call The Policy Router Directly

```bash
curl -X POST http://localhost:4100/v1/llm-router/decision \
  -H "X-Router-Admin-Key: hecate-local-router-admin-placeholder" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req_manual_001",
    "employee_id": "u_eng_001",
    "employee_email": "eng@example.com",
    "team_id": "engineering",
    "requested_model": "reasoning-chat",
    "messages": [{"role": "user", "content": "Rewrite this note in a polite tone."}],
    "remaining_budget_usd": 80,
    "metadata": {"client_app": "curl"}
  }'
```

## Audit And Policy APIs

```bash
curl "http://localhost:4100/v1/audit?employee_id=u_eng_001&limit=20" \
  -H "X-Router-Admin-Key: hecate-local-router-admin-placeholder"

curl http://localhost:4100/v1/policies/employees/u_eng_001 \
  -H "X-Router-Admin-Key: hecate-local-router-admin-placeholder"

curl -X PUT http://localhost:4100/v1/policies/employees/u_eng_001 \
  -H "X-Router-Admin-Key: hecate-local-router-admin-placeholder" \
  -H "Content-Type: application/json" \
  -d '{"maxTier":"T2","monthlyBudgetUsd":75}'
```

Full interaction capture is controlled by `STORE_FULL_INTERACTIONS`. When enabled, request/response content is encrypted with `LLM_INTERACTION_ENCRYPTION_KEY`, retained according to `INTERACTION_RETENTION_DAYS`, and every full-content read writes an audit record.

The optional admin interaction page is available locally at:

```text
http://localhost:4100/admin/interactions
```

## Routing Rules

Recommended model aliases:

- `cheap-chat` = T0
- `standard-chat` = T1
- `coding-chat` = T2
- `strong-chat` = T3
- `reasoning-chat` = T4
- `private-sensitive-chat` = T5

Direct model aliases for caller self-selection:

- `doubao-seed-2-mini` = T0
- `deepseek-v4-flash` = T1
- `kimi-k2-6` = T2
- `minimax-m2-7-fast` = T2
- `doubao-seed-2-pro` = T3
- `glm-5-1` = T3
- `minimax-m2-7` = T3
- `minimax-m2-7-volcengine` = T3
- `minimax-m3` = T4
- `deepseek-v4-pro` = T4

Useful files:

- `policy-router/src/core/modelCatalog.ts`: model tier mappings.
- `policy-router/src/core/classifyIntent.ts`: deterministic intent rules.
- `policy-router/src/core/detectSensitivity.ts`: sensitivity rules.
- `policy-router/src/core/decideRoute.ts`: decision order.
- `policy-router/src/core/productRouting.ts`: product route variants and weighted selection.

## Media Policy

```bash
curl -X POST http://localhost:4100/v1/media-router/decision \
  -H "X-Router-Admin-Key: hecate-local-router-admin-placeholder" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "media-demo-1",
    "employee_id": "u_eng_001",
    "team_id": "engineering",
    "capability": "minimax_image_generation",
    "provider": "minimax",
    "requested_model": "image-01",
    "prompt_text": "Create a clean launch poster",
    "monthly_request_count": 0
  }'
```

Media decisions enforce team/user capability policy, optional monthly request/token quota, secret detection, and audit requirements. Provider media proxying/downloading is intentionally separate from the chat gateway.

## Security Notes

- Provider API keys live in environment variables or an external secret manager, never in code.
- LiteLLM virtual keys are not forwarded raw to the Policy Router; the hook sends `api_key_hash`.
- Router Admin Key and LiteLLM master key are redacted from logs.
- Prompt previews are redacted for API keys, passwords, tokens, private keys, emails, and phone numbers.
- For production, put LiteLLM and the Policy Router behind HTTPS, keep the router off the public internet, rotate all local placeholder keys, and use managed Redis/Postgres backups.

## Tests

```bash
cd policy-router
npm run typecheck
npm test
```

## Smoke Test

```bash
docker compose up --build
./scripts/smoke-test.sh
```

If real provider keys are missing, the script still validates the Policy Router decision endpoint, observe-mode warning capture, media policy decision, and audit logs. The final LiteLLM provider calls may fail after the policy hook runs.

## License

MIT
