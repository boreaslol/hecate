#!/usr/bin/env bash
set -euo pipefail

ROUTER_ADMIN_KEY="${ROUTER_ADMIN_KEY:-hecate-local-router-admin-placeholder}"
LITELLM_BASE_URL="${LITELLM_BASE_URL:-http://localhost:4000}"
POLICY_ROUTER_BASE_URL="${POLICY_ROUTER_BASE_URL:-http://localhost:4100}"
LITELLM_KEY="${LITELLM_KEY:-replace-with-generated-virtual-key}"

curl -sS -X POST "${POLICY_ROUTER_BASE_URL}/v1/llm-router/decision" \
  -H "X-Router-Admin-Key: ${ROUTER_ADMIN_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req_manual_001",
    "employee_id": "u_eng_001",
    "employee_email": "eng@example.com",
    "team_id": "engineering",
    "requested_model": "reasoning-chat",
    "messages": [
      {"role": "user", "content": "Rewrite this note in a polite tone."}
    ],
    "remaining_budget_usd": 80,
    "metadata": {"client_app": "curl"}
  }'

printf "\n\n"

curl -sS -X POST "${LITELLM_BASE_URL}/v1/chat/completions" \
  -H "Authorization: Bearer ${LITELLM_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "reasoning-chat",
    "messages": [
      {"role": "user", "content": "Rewrite this note in a polite tone."}
    ],
    "metadata": {"client_app": "curl"}
  }'
