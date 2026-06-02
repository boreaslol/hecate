import hashlib
import logging
import os
import uuid
from typing import Any, Dict, Literal, Optional

import httpx
from fastapi import HTTPException
from litellm.integrations.custom_logger import CustomLogger

try:
    from litellm.proxy.proxy_server import DualCache, UserAPIKeyAuth
except Exception:  # pragma: no cover - LiteLLM import path can move between versions.
    DualCache = Any
    UserAPIKeyAuth = Any


logger = logging.getLogger("policy_router_hook")

POLICY_ROUTER_URL = os.getenv("POLICY_ROUTER_URL", "http://policy-router:4100/v1/llm-router/decision")
POLICY_ROUTER_EVENT_URL = os.getenv("POLICY_ROUTER_EVENT_URL", POLICY_ROUTER_URL.rsplit("/", 1)[0] + "/events")
POLICY_ROUTER_ADMIN_KEY = os.getenv("POLICY_ROUTER_ADMIN_KEY", "")
ROUTER_TIMEOUT_SECONDS = float(os.getenv("POLICY_ROUTER_TIMEOUT_SECONDS", "2.0"))
ROUTED_CALL_TYPES = {
    "completion",
    "acompletion",
    "text_completion",
    "atext_completion",
    "anthropic_messages",
    "responses",
    "aresponses",
}
INTERNAL_MODELS = {
    "cheap-chat",
    "standard-chat",
    "coding-chat",
    "strong-chat",
    "reasoning-chat",
    "private-sensitive-chat",
    "doubao-seed-2-mini",
    "doubao-seed-2-pro",
    "deepseek-v4-flash",
    "kimi-k2-6",
    "glm-5-1",
    "deepseek-v4-pro",
    "minimax-m2-7-fast",
    "minimax-m2-7",
    "minimax-m2-7-volcengine",
    "minimax-m3",
}
HIGH_TIER_MODELS = {
    "strong-chat",
    "reasoning-chat",
    "private-sensitive-chat",
    "doubao-seed-2-pro",
    "glm-5-1",
    "deepseek-v4-pro",
    "minimax-m2-7",
    "minimax-m2-7-volcengine",
    "minimax-m3",
}
# Keep public model names stable while /v1/messages executes against provider-native
# Anthropic-compatible upstreams instead of LiteLLM's OpenAI adapter path.
ANTHROPIC_MODEL_ALIASES = {
    "cheap-chat": "cheap-chat-anthropic",
    "standard-chat": "standard-chat-anthropic",
    "coding-chat": "coding-chat-anthropic",
    "strong-chat": "strong-chat-anthropic",
    "reasoning-chat": "reasoning-chat-anthropic",
    "private-sensitive-chat": "private-sensitive-chat-anthropic",
    "doubao-seed-2-mini": "doubao-seed-2-mini-anthropic",
    "doubao-seed-2-pro": "doubao-seed-2-pro-anthropic",
    "deepseek-v4-flash": "deepseek-v4-flash-anthropic",
    "kimi-k2-6": "kimi-k2-6-anthropic",
    "glm-5-1": "glm-5-1-anthropic",
    "deepseek-v4-pro": "deepseek-v4-pro-anthropic",
    "minimax-m2-7-fast": "minimax-m2-7-fast-anthropic",
    "minimax-m2-7": "minimax-m2-7-anthropic",
    "minimax-m2-7-volcengine": "minimax-m2-7-volcengine-anthropic",
    "minimax-m3": "minimax-m3-anthropic",
}
ANTHROPIC_EXECUTION_ALIASES = {
    "cheap-chat-volcengine-seed2-mini": "cheap-chat-volcengine-seed2-mini-anthropic",
    "standard-chat-volcengine-deepseek-v4-flash": "standard-chat-volcengine-deepseek-v4-flash-anthropic",
    "coding-chat-volcengine-kimi-k2-6": "coding-chat-volcengine-kimi-k2-6-anthropic",
    "coding-chat-volcengine-minimax-m2-7": "coding-chat-volcengine-minimax-m2-7-anthropic",
    "coding-chat-volcengine-glm-5-1": "coding-chat-volcengine-glm-5-1-anthropic",
    "coding-chat-volcengine-deepseek-v4-pro": "coding-chat-volcengine-deepseek-v4-pro-anthropic",
    "strong-chat-volcengine-glm-5-1": "strong-chat-volcengine-glm-5-1-anthropic",
    "strong-chat-volcengine-deepseek-v4-pro": "strong-chat-volcengine-deepseek-v4-pro-anthropic",
    "reasoning-chat-volcengine-glm-5-1": "reasoning-chat-volcengine-glm-5-1-anthropic",
    "reasoning-chat-volcengine-deepseek-v4-pro": "reasoning-chat-volcengine-deepseek-v4-pro-anthropic",
}


class PolicyRouterHook(CustomLogger):
    async def async_pre_call_hook(
        self,
        user_api_key_dict: UserAPIKeyAuth,
        cache: DualCache,
        data: dict,
        call_type: Literal[
            "completion",
            "acompletion",
            "text_completion",
            "atext_completion",
            "embeddings",
            "image_generation",
            "moderation",
            "audio_transcription",
            "pass_through_endpoint",
            "rerank",
            "anthropic_messages",
            "responses",
            "aresponses",
        ],
    ) -> Optional[dict]:
        if call_type not in ROUTED_CALL_TYPES:
            return data

        requested_model = data.get("model")
        if not requested_model or requested_model not in INTERNAL_MODELS:
            return data

        metadata = _ensure_metadata(data)
        key_metadata = _as_dict(_get_value(user_api_key_dict, "metadata")) or {}
        user_id = _get_value(user_api_key_dict, "user_id") or data.get("user")
        team_id = _get_value(user_api_key_dict, "team_id")

        employee_id = (
            key_metadata.get("employee_id")
            or metadata.get("employee_id")
            or user_id
            or "unknown_employee"
        )
        employee_email = key_metadata.get("employee_email") or metadata.get("employee_email")
        resolved_team_id = key_metadata.get("team_id") or metadata.get("team_id") or team_id or "unknown_team"
        api_key_hash = _extract_key_hash(user_api_key_dict)

        body = {
            "request_id": metadata.get("request_id") or str(uuid.uuid4()),
            "litellm_call_id": metadata.get("litellm_call_id") or data.get("litellm_call_id"),
            "employee_id": employee_id,
            "employee_email": employee_email,
            "team_id": resolved_team_id,
            "api_key_hash": api_key_hash,
            "requested_model": requested_model,
            "messages": data.get("messages") or [],
            "monthly_spend_usd": metadata.get("monthly_spend_usd"),
            "remaining_budget_usd": metadata.get("remaining_budget_usd"),
            "metadata": {
                "client_app": key_metadata.get("client_app") or metadata.get("client_app"),
                "channel": metadata.get("channel") or "api",
                "user_agent": metadata.get("user_agent"),
                "original_request_metadata": _json_safe(metadata.copy()),
            },
        }
        body = _drop_none(body)

        try:
            decision = await _call_policy_router(body)
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning("Policy Router unavailable, using local fallback: %s", _safe_error(exc))
            fallback_model = _apply_local_fallback(data, requested_model)
            data["model"] = _execution_model_for_call_type(call_type, fallback_model)
            return data

        decision_type = decision.get("decision")
        if decision_type in {"reject", "needs_approval"}:
            _write_policy_metadata(data, requested_model, decision, body["request_id"])
            raise HTTPException(status_code=403, detail=decision.get("human_message", "Request rejected by policy."))

        routed_model = decision.get("routed_model") or requested_model
        execution_model = decision.get("execution_model") or routed_model
        if decision_type in {"allow", "rewrite_model", "downgrade", "upgrade"}:
            data["model"] = _execution_model_for_call_type(call_type, execution_model)

        _write_policy_metadata(data, requested_model, decision, body["request_id"])
        _apply_controls(data, decision.get("controls") or {})
        return data

    async def async_log_success_event(self, *args: Any, **kwargs: Any) -> None:
        await _send_interaction_event("success", args, kwargs)

    async def async_log_failure_event(self, *args: Any, **kwargs: Any) -> None:
        await _send_interaction_event("failure", args, kwargs)


async def _call_policy_router(body: Dict[str, Any]) -> Dict[str, Any]:
    async with httpx.AsyncClient(timeout=ROUTER_TIMEOUT_SECONDS) as client:
        response = await client.post(
            POLICY_ROUTER_URL,
            headers={"X-Router-Admin-Key": POLICY_ROUTER_ADMIN_KEY, "Content-Type": "application/json"},
            json=body,
        )
    if response.status_code >= 500:
        raise RuntimeError(f"Policy Router returned {response.status_code}")
    if response.status_code >= 400:
        raise RuntimeError(f"Policy Router rejected malformed hook request with {response.status_code}")
    return response.json()


def _apply_controls(data: dict, controls: Dict[str, Any]) -> None:
    max_tokens = controls.get("max_tokens")
    if isinstance(max_tokens, int) and max_tokens > 0:
        original = data.get("max_tokens")
        data["max_tokens"] = min(original, max_tokens) if isinstance(original, int) and original > 0 else max_tokens

    temperature = controls.get("temperature")
    if isinstance(temperature, (int, float)) and data.get("temperature") is None:
        data["temperature"] = temperature


def _apply_local_fallback(data: dict, requested_model: str) -> str:
    metadata = _ensure_metadata(data)
    if requested_model in HIGH_TIER_MODELS:
        fallback_model = "standard-chat"
        decision = "downgrade"
    else:
        fallback_model = requested_model
        decision = "allow"
    data["model"] = fallback_model
    metadata["policy_router"] = {
        "requested_model": requested_model,
        "routed_model": fallback_model,
        "execution_model": fallback_model,
        "routing_profile": "local_fallback",
        "route_variant": fallback_model,
        "route_tags": ["local-fallback"],
        "decision": decision,
        "intent": "unknown",
        "difficulty": "L1",
        "sensitivity": "S0",
        "risk": "R1",
        "confidence": 0.0,
        "reason_codes": ["ROUTER_UNAVAILABLE_LOCAL_FALLBACK"],
    }
    return fallback_model


def _execution_model_for_call_type(call_type: str, routed_model: str) -> str:
    if call_type == "anthropic_messages":
        return ANTHROPIC_EXECUTION_ALIASES.get(routed_model, ANTHROPIC_MODEL_ALIASES.get(routed_model, routed_model))
    return routed_model


def _write_policy_metadata(data: dict, requested_model: str, decision: Dict[str, Any], request_id: str) -> None:
    metadata = _ensure_metadata(data)
    metadata["policy_router"] = {
        "request_id": request_id,
        "requested_model": requested_model,
        "routed_model": decision.get("routed_model"),
        "execution_model": decision.get("execution_model"),
        "routing_profile": decision.get("routing_profile"),
        "route_variant": decision.get("route_variant"),
        "route_tags": decision.get("route_tags") or [],
        "decision": decision.get("decision"),
        "intent": decision.get("intent"),
        "difficulty": decision.get("difficulty"),
        "sensitivity": decision.get("sensitivity"),
        "risk": decision.get("risk"),
        "confidence": decision.get("confidence"),
        "reason_codes": decision.get("reason_codes") or [],
    }


async def _send_interaction_event(status: str, args: Any, kwargs: Dict[str, Any]) -> None:
    event = _build_interaction_event(status, args, kwargs)
    if not event:
        return
    try:
        async with httpx.AsyncClient(timeout=ROUTER_TIMEOUT_SECONDS) as client:
            await client.post(
                POLICY_ROUTER_EVENT_URL,
                headers={"X-Router-Admin-Key": POLICY_ROUTER_ADMIN_KEY, "Content-Type": "application/json"},
                json=event,
            )
    except Exception as exc:
        logger.warning("Policy Router interaction event failed: %s", _safe_error(exc))


def _build_interaction_event(status: str, args: Any, kwargs: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    callback_kwargs = _first_dict(args) or kwargs
    response_obj = _response_from_args(args, kwargs)
    metadata = _find_metadata(callback_kwargs) or _find_metadata(kwargs) or _find_metadata(args) or _find_metadata(response_obj) or {}
    policy_metadata = _as_dict(metadata.get("policy_router"))
    request_id = policy_metadata.get("request_id") or metadata.get("request_id")
    if not isinstance(request_id, str) or not request_id:
        return None

    usage = _extract_usage(response_obj)
    body: Dict[str, Any] = {
        "request_id": request_id,
        "litellm_call_id": _string_or_none(callback_kwargs.get("litellm_call_id") or metadata.get("litellm_call_id")),
        "status": status,
        "model": _string_or_none(policy_metadata.get("routed_model") or callback_kwargs.get("model")),
        "usage": usage,
        "response": _json_safe(response_obj) if status == "success" else None,
        "error": _json_safe(response_obj) if status == "failure" else None,
        "metadata": _json_safe(metadata),
    }
    return _drop_none(body)


def _first_dict(args: Any) -> Dict[str, Any]:
    for item in args:
        if isinstance(item, dict):
            return item
    return {}


def _response_from_args(args: Any, kwargs: Dict[str, Any]) -> Any:
    for key in ("response_obj", "response", "completion_response", "error"):
        if key in kwargs:
            return kwargs.get(key)
    for item in args:
        if not isinstance(item, dict):
            return item
    return None


def _find_metadata(value: Any, depth: int = 0) -> Dict[str, Any]:
    if depth > 5 or value is None:
        return {}
    if isinstance(value, (list, tuple)):
        for item in value:
            found = _find_metadata(item, depth + 1)
            if found:
                return found
    if isinstance(value, dict):
        metadata = value.get("metadata")
        if isinstance(metadata, dict):
            return metadata
        litellm_params = value.get("litellm_params")
        if isinstance(litellm_params, dict) and isinstance(litellm_params.get("metadata"), dict):
            return litellm_params["metadata"]
        for item in value.values():
            found = _find_metadata(item, depth + 1)
            if found:
                return found
    if hasattr(value, "metadata") and isinstance(getattr(value, "metadata"), dict):
        return getattr(value, "metadata")
    if hasattr(value, "model_dump"):
        try:
            return _find_metadata(value.model_dump(), depth + 1)
        except Exception:
            return {}
    return {}


def _extract_usage(value: Any) -> Dict[str, int]:
    if value is None:
        return {}
    if hasattr(value, "usage"):
        return _extract_usage(getattr(value, "usage"))
    if hasattr(value, "model_dump"):
        try:
            return _extract_usage(value.model_dump())
        except Exception:
            return {}
    if isinstance(value, dict):
        usage = value.get("usage") if "usage" in value else value
        if isinstance(usage, dict):
            out: Dict[str, int] = {}
            for source, target in (
                ("prompt_tokens", "prompt_tokens"),
                ("completion_tokens", "completion_tokens"),
                ("total_tokens", "total_tokens"),
                ("input_tokens", "prompt_tokens"),
                ("output_tokens", "completion_tokens"),
            ):
                item = usage.get(source)
                if isinstance(item, int):
                    out[target] = item
            return out
    return {}


def _string_or_none(value: Any) -> Optional[str]:
    return value if isinstance(value, str) and value else None


def _ensure_metadata(data: dict) -> dict:
    metadata = data.get("metadata")
    if not isinstance(metadata, dict):
        metadata = {}
        data["metadata"] = metadata
    return metadata


def _get_value(obj: Any, name: str) -> Any:
    if isinstance(obj, dict):
        return obj.get(name)
    return getattr(obj, name, None)


def _as_dict(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def _extract_key_hash(user_api_key_dict: Any) -> Optional[str]:
    for field in ("api_key_hash", "hashed_token", "token", "key_hash"):
        value = _get_value(user_api_key_dict, field)
        if isinstance(value, str) and value:
            return _hash_if_raw(value)
    return None


def _hash_if_raw(value: str) -> str:
    if value.startswith("sk-") or len(value) < 48:
        return hashlib.sha256(value.encode("utf-8")).hexdigest()
    return value


def _drop_none(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _drop_none(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [_drop_none(v) for v in value]
    return value


def _json_safe(value: Any, depth: int = 0) -> Any:
    if depth > 12:
        return str(type(value).__name__)
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if hasattr(value, "model_dump"):
        try:
            return _json_safe(value.model_dump(), depth + 1)
        except Exception:
            return str(type(value).__name__)
    if isinstance(value, dict):
        safe: Dict[str, Any] = {}
        for key, item in value.items():
            if isinstance(key, str) and not _looks_sensitive_key(key):
                safe[key] = _json_safe(item, depth + 1)
        return safe
    if isinstance(value, (list, tuple)):
        return [_json_safe(item, depth + 1) for item in value[:50]]
    return str(type(value).__name__)


def _looks_sensitive_key(key: str) -> bool:
    lowered = key.lower()
    return any(marker in lowered for marker in ("api_key", "token", "secret", "password", "authorization"))


def _safe_error(exc: Exception) -> str:
    text = str(exc)
    for marker in ("sk-", "api_key", "token", "secret"):
        if marker in text.lower():
            return exc.__class__.__name__
    return text


proxy_handler_instance = PolicyRouterHook()
