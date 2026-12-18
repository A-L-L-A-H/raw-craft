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

# The user the services of the stack run as.
#
# They are not root — a service that is root inside the container is a
# service that is root on the host, because the workspace is bind-mounted
# from the host. So the uid is named here, and the compose file reads it.
#
# The default is 1000 — the uid of the `node` user of the image of the
# data plane, and the uid that is free on most machines.
DEPLOY_UID="${CRAFT_DEPLOY_UID:-1000}"
DEPLOY_GID="${CRAFT_DEPLOY_GID:-1000}"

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

  # The file is closed before the secrets are written into it.
  #
  # It used to be written first and closed after — so between the two
  # there was a moment when the file held the secrets of the deployment
  # and was readable by every account of the machine. The mode is set
  # on an empty file, and the secrets are written into a file that is
  # already closed.
  : > "$ENV_FILE"
  chmod 600 "$ENV_FILE"

  cat > "$ENV_FILE" <<ENVEOF
# The secrets of this deployment. Written once, on $(date -u +%Y-%m-%dT%H:%M:%SZ).
CRAFT_RUST_ENGINE_TOKEN=$SECRET_ENGINE
CRAFT_INGEST_TOKEN=$SECRET_INGEST
OIDC_SIGNING_KEY=$SECRET_OIDC
WEBHOOK_SIGNING_SECRET=$SECRET_WEBHOOK
OIDC_ISSUER=http://$ADDRESS:3000/api/control-plane
CRAFT_CORS_ORIGINS=http://$ADDRESS:3001,http://localhost:3001
CRAFT_PUBLIC_API_URL=http://$ADDRESS:3000
# The origin the interface is reached at — the address of the machine.
#
# It was not written here — so the interface fell back to the default,
# which is `http://localhost:3001`. And the framework of the interface
# blocks a request that comes from an origin it does not know — so the
# javascript of the interface was refused with 403 to everybody who came
# to the public address of the machine, and the person was shown a boot
# screen for ever.
CRAFT_PUBLIC_WEB_ORIGIN=http://$ADDRESS:3001
GEMINI_API_KEY=

# The user the services of the stack run as. It is not root.
CRAFT_DEPLOY_UID=$DEPLOY_UID
CRAFT_DEPLOY_GID=$DEPLOY_GID
ENVEOF
  echo "    written to deploy/.env.public"
else
  echo "==> The secrets are already there — they are kept"
fi

# The folders of the workspace are given to the user of the services.
#
# The workspace is bind-mounted from the host — so a file that belongs to
# root cannot be written by a service that is not root. The services
# need to write to four places:
#
#   data/            — the database of the workspace and its journal
#   target/          — the build of the workspace (cargo)
#   apps/web/.next/  — the build of the interface (next)
#   brain/           — the cache of the knowledge graph
#
# The folders were owned by root — so the data plane could not open the
# database it was given, and it stopped with "permission denied". The
# ownership is given to the user of the services, so they can write.
echo "==> Giving the folders of the workspace to the user $DEPLOY_UID:$DEPLOY_GID"
for folder in data target apps/web/.next brain; do
  if [ -e "$ROOT/$folder" ]; then
    chown -R "$DEPLOY_UID:$DEPLOY_GID" "$ROOT/$folder" 2>/dev/null || \
      echo "    WARN: could not give $folder to $DEPLOY_UID:$DEPLOY_GID — the services may not be able to write there"
  fi
done

# The interface writes one file of the workspace beside its build — the
# file of the types of the routes.
#
# It belonged to root — so the interface of the deployment could not
# write it, and it stopped with "permission denied" before it served
# anything. So the deployment was up and the interface was not.
#
# So the files the interface writes are given to the user of it too.
for file in apps/web/next-env.d.ts apps/web/next.config.ts apps/web/tsconfig.json; do
  if [ -e "$ROOT/$file" ]; then
    chown "$DEPLOY_UID:$DEPLOY_GID" "$ROOT/$file" 2>/dev/null || \
      echo "    WARN: could not give $file to $DEPLOY_UID:$DEPLOY_GID — the interface may not be able to write there"
  fi
done

# The address is refreshed, because the machine may have moved.
#
# A key that is not in the file yet is added — so a file that was written
# by an older version of this script, which did not know the origin of
# the interface, is brought up to date instead of being left as it was.
set_env_value() {
  local key="$1"
  local value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    # The `|` is the separator — so an address that holds a `/` is not
    # mistaken for the end of the pattern.
    sed -i "s|^${key}=.*|${key}=${value}|" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
}

# The issuer is the address the clients are told to reach the control
# plane at — and it has to be an address they may REACH.
#
# It was the port of the control plane itself — and that port is not
# published, so the issuer named an address that answered nothing, and
# the token endpoint of the discovery document pointed into a wall. So
# the issuer is the port of the data plane and the prefix the data
# plane hands over to the control plane.
set_env_value "OIDC_ISSUER" "http://$ADDRESS:3000/api/control-plane"
set_env_value "CRAFT_CORS_ORIGINS" "http://$ADDRESS:3001,http://localhost:3001"
set_env_value "CRAFT_PUBLIC_API_URL" "http://$ADDRESS:3000"
set_env_value "CRAFT_PUBLIC_WEB_ORIGIN" "http://$ADDRESS:3001"

echo "==> Building the workspace"
docker compose -f deploy/docker-compose.public.yml --env-file "$ENV_FILE" build 2>&1 | tail -5 || true

echo "==> Bringing the stack up"
# The services are RECREATED — and not only started.
#
# The source of the workspace is bound into the containers, so a change
# of it is on the disk of the container the moment it is made. But the
# processes that were started before the change keep the code they had
# in their memory — so `up -d` left the old stack running, and the
# deployment said it was up while it was serving the code of an hour ago.
#
# So a deployment that changed anything runs the code that was changed.
docker compose -f deploy/docker-compose.public.yml --env-file "$ENV_FILE" up -d --force-recreate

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
