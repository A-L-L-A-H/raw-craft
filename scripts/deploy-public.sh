#!/usr/bin/env bash
#
# The workspace, brought up for the people who are not on the machine.
#
#   ./scripts/deploy-public.sh <public-address>
#
# It writes the secrets that were never written, builds the workspace,
# and brings the stack up — and then it says where it can be reached.
#
# The secrets are written once, and kept — so a restart of the machine
# does not make every token of every client invalid.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

ADDRESS="${1:-}"
ENV_FILE="$ROOT/deploy/.env.public"

if [ -z "$ADDRESS" ]; then
  ADDRESS="$(curl -s -m 5 https://api.ipify.org 2>/dev/null || true)"
  if [ -z "$ADDRESS" ]; then
    ADDRESS="$(curl -s -m 5 ifconfig.me 2>/dev/null || true)"
  fi
fi

if [ -z "$ADDRESS" ]; then
  echo "The public address of this machine could not be found." >&2
  echo "Give it as the first argument: ./scripts/deploy-public.sh <public-address>" >&2
  exit 1
fi

echo "==> The public address of this machine is $ADDRESS"

# The secrets are written once — and kept.
#
# They are written again only when they are gone, so a token that was
# issued yesterday is still good today.
if [ ! -f "$ENV_FILE" ]; then
  echo "==> Writing the secrets that were never written"
  SECRET_ENGINE="$(openssl rand -hex 32)"
  SECRET_INGEST="$(openssl rand -hex 32)"
  SECRET_OIDC="$(openssl rand -hex 32)"
  SECRET_WEBHOOK="$(openssl rand -hex 32)"

  cat > "$ENV_FILE" <<ENVEOF
# The secrets of this deployment. Written once, on $(date -u +%Y-%m-%dT%H:%M:%SZ).
CRAFT_RUST_ENGINE_TOKEN=$SECRET_ENGINE
CRAFT_INGEST_TOKEN=$SECRET_INGEST
OIDC_SIGNING_KEY=$SECRET_OIDC
WEBHOOK_SIGNING_SECRET=$SECRET_WEBHOOK
OIDC_ISSUER=http://$ADDRESS:8080
CRAFT_CORS_ORIGINS=http://$ADDRESS:3001,http://localhost:3001
CRAFT_PUBLIC_API_URL=http://$ADDRESS:3000
GEMINI_API_KEY=
ENVEOF
  chmod 600 "$ENV_FILE"
  echo "    written to deploy/.env.public"
else
  echo "==> The secrets are already there — they are kept"
fi

# The address is refreshed, because the machine may have moved.
if grep -q '^OIDC_ISSUER=' "$ENV_FILE"; then
  sed -i "s|^OIDC_ISSUER=.*|OIDC_ISSUER=http://$ADDRESS:8080|" "$ENV_FILE"
  sed -i "s|^CRAFT_CORS_ORIGINS=.*|CRAFT_CORS_ORIGINS=http://$ADDRESS:3001,http://localhost:3001|" "$ENV_FILE"
  sed -i "s|^CRAFT_PUBLIC_API_URL=.*|CRAFT_PUBLIC_API_URL=http://$ADDRESS:3000|" "$ENV_FILE"
fi

echo "==> Building the workspace"
docker compose -f deploy/docker-compose.public.yml --env-file "$ENV_FILE" build 2>&1 | tail -5 || true

echo "==> Bringing the stack up"
docker compose -f deploy/docker-compose.public.yml --env-file "$ENV_FILE" up -d

echo "==> Waiting for the planes to answer"
for attempt in $(seq 1 60); do
  if curl -s -m 3 "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
    break
  fi
  sleep 5
done

echo ""
echo "==> The state of the stack"
docker compose -f deploy/docker-compose.public.yml --env-file "$ENV_FILE" ps

echo ""
echo "==> Where it can be reached"
echo "    the interface : http://$ADDRESS:3001"
echo "    the data plane: http://$ADDRESS:3000"
echo ""
echo "    The first time, the workspace has no operator. Claim it at:"
echo "        curl -X POST http://$ADDRESS:3000/api/auth/claim-admin \\"
echo "          -H 'Content-Type: application/json' \\"
echo "          -d '{\"email\":\"owner@craft.dev\",\"name\":\"Owner\",\"password\":\"<a-password>\"}'"
