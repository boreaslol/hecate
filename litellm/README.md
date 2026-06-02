# LiteLLM Proxy Setup

This directory contains the LiteLLM proxy config and the Python pre-call hook that calls the TypeScript Policy Router.

The hook uses the current LiteLLM Proxy custom plugin signature:

```python
async_pre_call_hook(self, user_api_key_dict, cache, data, call_type)
```

The callback is loaded from `litellm_settings.callbacks: policy_router_hook.proxy_handler_instance`. In Docker Compose the hook file is mounted to `/app/policy_router_hook.py`, alongside `/app/config.yaml`, which is the import style shown in the LiteLLM Proxy custom callback docs.

The hook never forwards a raw virtual key to the Policy Router. If it sees a raw-looking key value, it hashes it before sending `api_key_hash`.

