# syntax=docker/dockerfile:1.7

FROM python:3.12-slim-bookworm

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl libatomic1 \
  && rm -rf /var/lib/apt/lists/*

RUN --mount=type=cache,target=/root/.cache/pip \
  pip install --default-timeout=120 --retries=10 --root-user-action=ignore "litellm[proxy]" prisma

RUN python -m prisma generate --schema /usr/local/lib/python3.12/site-packages/litellm/proxy/schema.prisma

COPY litellm/config.yaml /app/config.yaml
COPY litellm/hooks/policy_router_hook.py /app/policy_router_hook.py

CMD ["litellm", "--config", "/app/config.yaml"]
