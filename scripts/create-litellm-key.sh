#!/usr/bin/env bash
set -euo pipefail

LITELLM_BASE_URL="${LITELLM_BASE_URL:-http://localhost:4000}"
LITELLM_MASTER_KEY="${LITELLM_MASTER_KEY:-hecate-local-litellm-master-placeholder}"

curl -sS -X POST "${LITELLM_BASE_URL}/key/generate" \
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
      "client_app": "manual-test"
    }
  }'
