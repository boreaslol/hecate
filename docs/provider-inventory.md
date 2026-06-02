# Provider Inventory Template

This file is a sanitized template for documenting provider routes. Keep account-specific quotas, private contract terms, console screenshots, virtual keys, and deployment hostnames out of the repository.

## Gateway Surfaces

Hecate exposes two text-generation surfaces through LiteLLM:

| Surface | Path | Notes |
| --- | --- | --- |
| OpenAI-compatible chat/completions | `/v1/chat/completions` | Uses LiteLLM model aliases and the Policy Router pre-call hook. |
| Anthropic Messages-compatible requests | `/v1/messages` | The hook can rewrite public aliases to provider-native Anthropic-compatible deployments. |

## Example Model Mapping

These mappings are examples. Replace provider families, model IDs, and endpoints with values from your own provider contracts.

| Public alias | Example upstream family | Purpose |
| --- | --- | --- |
| `cheap-chat` | Low-cost OpenAI-compatible deployment | Simple writing, translation, and short Q&A |
| `standard-chat` | General OpenAI-compatible deployment | Default general work |
| `coding-chat` | Fast coding-capable deployment | Code generation and debugging |
| `strong-chat` | Stronger reasoning/coding deployment | Complex code, design, and strategy |
| `reasoning-chat` | Reasoning-capable deployment | Deep analysis for approved users |
| `private-sensitive-chat` | Private/compliant deployment | Regulated or sensitive prompts for approved users |

Direct model aliases are optional. If you expose them, keep the public alias stable and let `policy-router/src/core/productRouting.ts` select the provider-specific execution deployment.

## Product Routing Strategy

The Policy Router response includes product routing metadata:

- `routed_model`: public model alias returned by policy, such as `coding-chat`.
- `execution_model`: hidden LiteLLM deployment used for provider execution.
- `routing_profile`: route family, such as `coding_frontend_default`.
- `route_variant`: selected provider/model variant.
- `route_tags`: provider and experiment tags for reporting.

This lets you compare latency, errors, token usage, and user feedback by downstream provider without changing caller-facing model names.

## Provider Notes To Fill In

For each provider route, document:

- OpenAI-compatible base URL.
- Anthropic-compatible base URL, if available.
- Model IDs used by LiteLLM.
- Whether the route supports text, image, video, audio, embeddings, tools, or web/search features.
- Whether provider data handling is acceptable for regulated prompts.
- Quota model, such as monthly token budget, request budget, or prepaid package.
- Retry/fallback behavior.
- Any provider-specific request parameters that LiteLLM should drop or preserve.

## Media Policy Inputs

For non-text capabilities, decide:

- Capability name, such as `minimax_image_generation`.
- Provider and model.
- Allowed teams/users.
- Monthly request or token quota.
- Max input size and max output files.
- Whether input/output media must be persisted.
- Audit retention policy.
- Whether human approval is required.

The current code implements `POST /v1/media-router/decision`. The actual media proxy/downloader is intentionally separate from the chat gateway.

## Sensitive Data Route

`private-sensitive-chat` is a placeholder route for regulated or sensitive data. Before enabling automatic S3 routing in production, point it at a provider/deployment whose data handling, retention, and compliance posture you have reviewed. Until then, keep `canHandleSensitive=false` for ordinary users and let the router return `needs_approval`.
