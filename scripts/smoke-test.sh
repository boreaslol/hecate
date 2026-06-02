#!/usr/bin/env bash
set -euo pipefail

ROUTER_ADMIN_KEY="${ROUTER_ADMIN_KEY:-hecate-local-router-admin-placeholder}"
LITELLM_MASTER_KEY="${LITELLM_MASTER_KEY:-hecate-local-litellm-master-placeholder}"
POLICY_ROUTER_BASE_URL="${POLICY_ROUTER_BASE_URL:-http://localhost:4100}"
LITELLM_BASE_URL="${LITELLM_BASE_URL:-http://localhost:4000}"

wait_for() {
  local name="$1"
  local url="$2"
  for _ in $(seq 1 60); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      echo "${name} is ready"
      return 0
    fi
    sleep 2
  done
  echo "Timed out waiting for ${name} at ${url}" >&2
  return 1
}

wait_for "policy-router" "${POLICY_ROUTER_BASE_URL}/healthz"
wait_for "litellm" "${LITELLM_BASE_URL}/"

echo "Running migration and seed inside policy-router container if available..."
docker compose exec -T policy-router npx prisma migrate deploy >/dev/null 2>&1 || true
docker compose exec -T policy-router npm run seed >/dev/null 2>&1 || true

echo "Calling Policy Router decision endpoint..."
curl -fsS -X POST "${POLICY_ROUTER_BASE_URL}/v1/llm-router/decision" \
  -H "X-Router-Admin-Key: ${ROUTER_ADMIN_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req_smoke_policy_001",
    "employee_id": "u_eng_001",
    "employee_email": "eng@example.com",
    "team_id": "engineering",
    "requested_model": "reasoning-chat",
    "messages": [{"role": "user", "content": "Rewrite this note in a polite tone."}],
    "remaining_budget_usd": 80,
    "metadata": {"client_app": "smoke-test"}
  }' | tee /tmp/policy-router-decision.json

node -e 'const fs=require("fs"); const x=JSON.parse(fs.readFileSync("/tmp/policy-router-decision.json", "utf8")); if (!x.execution_model || !x.routing_profile) { throw new Error("policy router did not return product routing metadata"); }'

echo
echo "Creating LiteLLM virtual key..."
KEY_JSON="$(curl -fsS -X POST "${LITELLM_BASE_URL}/key/generate" \
  -H "Authorization: Bearer ${LITELLM_MASTER_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "u_eng_001",
    "team_id": "engineering",
    "models": ["cheap-chat", "standard-chat", "coding-chat", "strong-chat", "reasoning-chat", "private-sensitive-chat", "doubao-seed-2-mini", "doubao-seed-2-pro", "deepseek-v4-flash", "kimi-k2-6", "glm-5-1", "deepseek-v4-pro", "minimax-m2-7-fast", "minimax-m2-7", "minimax-m2-7-volcengine", "minimax-m3"],
    "metadata": {
      "employee_id": "u_eng_001",
      "employee_email": "eng@example.com",
      "team_id": "engineering",
      "client_app": "smoke-test"
    }
  }')"
VIRTUAL_KEY="$(node -e 'const x=JSON.parse(process.argv[1]); console.log(x.key || x.token || "")' "$KEY_JSON")"
if [[ -z "$VIRTUAL_KEY" ]]; then
  echo "Could not parse generated LiteLLM key" >&2
  echo "$KEY_JSON" >&2
  exit 1
fi

echo "Calling LiteLLM chat completion. If provider keys are missing, this may fail after the policy hook runs."
set +e
CHAT_RESPONSE="$(curl -sS -w '\n%{http_code}' -X POST "${LITELLM_BASE_URL}/v1/chat/completions" \
  -H "Authorization: Bearer ${VIRTUAL_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "reasoning-chat",
    "messages": [{"role": "user", "content": "Rewrite this note in a polite tone."}],
    "max_tokens": 128,
    "metadata": {"client_app": "smoke-test"}
  }')"
CHAT_STATUS="$(printf '%s' "$CHAT_RESPONSE" | tail -n 1)"
set -e
if [[ "$CHAT_STATUS" =~ ^2 ]]; then
  echo "LiteLLM completion succeeded"
else
  echo "LiteLLM completion did not finish with a provider response, likely due to missing real provider API keys. Continuing with policy-only checks."
fi

echo "Calling Anthropic Messages-compatible endpoint through provider-native Anthropic upstream."
set +e
ANTHROPIC_RESPONSE="$(curl -sS -w '\n%{http_code}' -X POST "${LITELLM_BASE_URL}/v1/messages" \
  -H "x-api-key: ${VIRTUAL_KEY}" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "strong-chat",
    "max_tokens": 128,
    "messages": [{"role": "user", "content": "Reply with exactly: pong"}],
    "metadata": {"client_app": "smoke-test"}
  }')"
ANTHROPIC_STATUS="$(printf '%s' "$ANTHROPIC_RESPONSE" | tail -n 1)"
set -e
if [[ "$ANTHROPIC_STATUS" =~ ^2 ]]; then
  echo "LiteLLM Anthropic Messages call succeeded"
else
  echo "LiteLLM Anthropic Messages call did not finish with a provider response, likely due to missing real provider API keys. Continuing with policy-only checks."
fi

echo "Sending S4 secret request through Policy Router; expecting observe-mode warning..."
SECRET_STATUS="$(curl -sS -o /tmp/policy-router-secret.json -w '%{http_code}' -X POST "${POLICY_ROUTER_BASE_URL}/v1/llm-router/decision" \
  -H "X-Router-Admin-Key: ${ROUTER_ADMIN_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req_smoke_secret_001",
    "employee_id": "u_eng_001",
    "team_id": "engineering",
    "requested_model": "standard-chat",
    "messages": [{"role": "user", "content": "API_KEY=[REDACTED]"}],
    "remaining_budget_usd": 80
  }')"
cat /tmp/policy-router-secret.json
echo
if ! grep -q 'SECRET_DATA_OBSERVE_WARNING' /tmp/policy-router-secret.json; then
  echo "Expected secret decision to include observe-mode warning; HTTP status was ${SECRET_STATUS}" >&2
  exit 1
fi

echo "Calling media decision endpoint; expecting allow with media persistence..."
curl -fsS -X POST "${POLICY_ROUTER_BASE_URL}/v1/media-router/decision" \
  -H "X-Router-Admin-Key: ${ROUTER_ADMIN_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req_smoke_media_001",
    "employee_id": "u_eng_001",
    "team_id": "engineering",
    "capability": "minimax_image_generation",
    "provider": "minimax",
    "requested_model": "image-01",
    "prompt_text": "Create a clean launch poster",
    "monthly_request_count": 0
  }' | tee /tmp/policy-router-media-decision.json
echo
if ! grep -q '"persist_media":true' /tmp/policy-router-media-decision.json; then
  echo "Expected media decision to require media persistence" >&2
  exit 1
fi

echo "Checking audit logs..."
curl -fsS "${POLICY_ROUTER_BASE_URL}/v1/audit?employee_id=u_eng_001&limit=5" \
  -H "X-Router-Admin-Key: ${ROUTER_ADMIN_KEY}" | tee /tmp/policy-router-audit.json
echo
echo "Smoke test completed"
