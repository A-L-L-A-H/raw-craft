# The deployment of CRAFT

The workspace is brought up for the people who are **not** on the machine.
Two ports are published for them:

| Port | What answers there |
| --- | --- |
| `3001` | the interface |
| `3000` | the data plane, for the client of the SDK |

The other three planes — the compute sidecar (`4000`), the Rust core
server (`5150`) and the Go control plane (`8080`) — are **inside** the
network of the containers. They are services of the workspace, and not
doors into it. They are never published in `docker-compose.public.yml`.

```bash
./scripts/deploy-public.sh <public-address>
```

The script writes the secrets (once), gives the folders of the workspace
to the user the services run as, and brings the stack up.

---

## The files of this folder

| File | What it is |
| --- | --- |
| `docker-compose.public.yml` | the deployment that is exposed to the internet |
| `docker-compose.yml` | the development — every plane is published there, on purpose |
| `.env.public.example` | the shape of the file of the secrets, with placeholders |
| `.env.public` | the real secrets — **never committed**, mode `600` |

---

## What every service of the deployment is held to

These four rules are not a wish — they are checked by the gate
`tests/contracts/deploy-hardening.test.ts`, which fails when a service
misses one of them.

1. **It is not root.** Every service has `user:`, so a service that is
   root inside the container is not root on the host (the workspace is
   bind-mounted from the host).
2. **It has a ceiling.** Every service has a memory limit and a CPU
   limit, so one service cannot starve the machine and take the others
   down with it.
3. **It says when it is ready.** Every service has a healthcheck, so
   something knows whether it is up.
4. **It comes back.** Every service has `restart: unless-stopped`, so the
   stack survives a restart of the machine.

### The uid of the services

The services run as `CRAFT_DEPLOY_UID` (default `1000`).

The workspace is bind-mounted from the host, so a file that belongs to
root cannot be written by a service that is not root. The script
`scripts/deploy-public.sh` therefore gives these folders to the uid of
the services before the stack comes up:

```
data/            the database of the workspace and its journal
target/          the build of the workspace (cargo)
apps/web/.next/  the build of the interface (next)
brain/           the cache of the knowledge graph
```

**If the deployment is brought up by hand** — not by the script — those
folders have to be given to the uid by hand too, or the data plane will
stop with `permission denied` when it opens the database:

```bash
sudo chown -R 1000:1000 data target apps/web/.next brain
```

A uid that is free on the machine is the one to use. `1000` is the uid of
the `node` user of the image of the data plane, and it is free on most
machines. It can be changed with `CRAFT_DEPLOY_UID` / `CRAFT_DEPLOY_GID`
— the compose file reads them, and the script uses them for the `chown`.

### The healthchecks

The images have neither `curl` nor `wget`, so the healthcheck asks the
address itself:

- the Rust services — `/bin/bash -c` with `/dev/tcp`
- the data plane and the interface — `/bin/bash -c` with `/dev/tcp`
- the Go control plane — `sh -c` with the busybox `nc` (the image of Go
  is alpine, and it has **no bash**)

---

## The secrets

The secrets are given to the containers in the environment, so they are
visible in `docker inspect`. That is the accepted trade-off of this
design — the containers need them, and there is no other way to give a
secret to a container that is started with `docker compose up`.

What is **not** accepted is that the file which holds them is readable
by everybody, or that it is committed. So:

- the file is written with mode `600` (`scripts/deploy-public.sh`)
- the file is in `.gitignore` (`deploy/.env.public`, `deploy/.env`)
- the gate `tests/contracts/deploy-secrets-not-committed.test.ts` fails
  when the file of the secrets is ever tracked by git

The four secrets are: `CRAFT_RUST_ENGINE_TOKEN`, `CRAFT_INGEST_TOKEN`,
`OIDC_SIGNING_KEY`, `WEBHOOK_SIGNING_SECRET`.

---

## The runbook of a release

### 1. Take a backup — before anything else

The database of the workspace lives inside the bind-mounted repository
(`data/craft.sqlite`), so it is **not** in the image and **not** in a
volume of docker. A release that changes the shape of the database
leaves the database ahead of the image that is rolled back.

```bash
npm run backup          # writes data/backups/craft-<stamp>.sqlite
npm run backup -- --out /a/place/outside/the/machine   # and keep it outside
```

The copy is made with `VACUUM INTO`, so it is safe while the stack is
running, and the digest of it is written beside it
(`craft-<stamp>.sqlite.sha256`) — so a copy that was damaged is known
before it is needed, and not after.

**A release without a backup is not a release.**

### 2. Bring the new version up

```bash
./scripts/deploy-public.sh <public-address>
```

### 3. Check that the workspace answers

```bash
curl -s http://127.0.0.1:3000/api/health        # 200
curl -s http://127.0.0.1:3000/api/health/deep   # every plane "ok"
```

`/api/health/deep` asks **every** plane — the database, the compute
sidecar, the control plane, the core server and the edge. The answer is
the worst of them, not the best. A plane that says `down` means the
workspace is not whole, even when `/api/health` says `ok`.

---

## The rollback of a release

The image of a release is a tag, so the previous version is brought back
by naming it:

```bash
docker compose -f deploy/docker-compose.public.yml --env-file deploy/.env.public up -d
```

**But the database does not go back with it.** The schema of the
workspace is migrated by **numbered migrations that never go backwards**
(`apps/api/src/dbMigrations.ts`):

- the migrations are numbered `1` … `6` today, and a migration is
  **never renumbered and never removed** — a database that has run a
  migration keeps the record of it
- the version of the schema is written into `PRAGMA user_version`, so a
  tool that has only the file still knows which version it is holding
- every migration runs in its own transaction — so a migration that
  fails halfway leaves the database as it was
- a database whose schema is **newer** than the code is **not opened at
  all** — the workspace refuses it with `SchemaTooNewError`, rather than
  writing to a shape it does not know

So a rollback is **two** things, and the order matters:

1. **Take the image back** to the previous release.
2. **Take the database back** to the copy that was taken before the
   release — because the migrations do not run backwards:

   ```bash
   npx tsx scripts/restore.ts --from data/backups/craft-<stamp>.sqlite
   ```

The restore checks the digest of the copy first, and it keeps the copy
that was there — so a restore that was a mistake can be undone.

> **The rule:** the image and the database are taken back **together**.
> An image that is older than the database it opens is refused by the
> workspace itself — that is the guard, and it is the reason the backup
> is taken *before* the release and not after.

---

## The finding that was in this deployment, and what was done about it

The issuer of the tokens (`OIDC_ISSUER`) was written as
`http://<address>:8080` — the address of the Go control plane. **That
port is not published in `docker-compose.public.yml`**, so a client that
reads the discovery document of the control plane was told to reach an
address that nobody outside the machine could reach. And the issuer was
missing the prefix `/api/control-plane` — so even the port of it was
wrong.

The document of the discovery is built by the Go control plane
(`apps/control-plane/internal/oidc/oidc.go`) by appending the paths of
the endpoints to the issuer — and the issuer is stamped into every
token and compared when a token is checked. So the issuer has to name an
address that is really published.

The routes of the control plane are handed over by the data plane under
the prefix `/api/control-plane` (`apps/api/src/routes/controlPlaneProxy.ts`),
so the address that is published is the data plane (`3000`) — and the
issuer names it:

```
OIDC_ISSUER=http://<address>:3000/api/control-plane
```

The gate of it holds the issuer to the ports that the compose file
publishes — so an issuer that names a port of the inside cannot come
back (`tests/contracts/oidc-issuer-is-reachable.test.ts`).

---

## The check from outside the machine

A deployment that is exposed to the internet is checked **from outside
it** — because the failure it has to catch is a failure of the boundary,
and the boundary is only real from the other side of it.

```bash
# The public surface answers.
curl -s -o /dev/null -w '%{http_code}\n' http://<address>:3000/api/health      # 200
curl -s -o /dev/null -w '%{http_code}\n' http://<address>:3001/                 # 200

# The javascript of the interface is served too — a page without it is a boot screen.
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "Origin: http://<address>:3001" \
  http://<address>:3001/_next/static/chunks/webpack.js                          # 200

# The three planes of the inside are refused — they are services of the
# workspace, and not doors into it.
for port in 4000 5150 8080; do
  curl -s -m 5 -o /dev/null -w "$port: %{http_code}\n" http://<address>:$port/   # 000 = refused
done
```

A port that answers at all — even with an error of its own — is a port
that is published when it should not be.

The gate of it runs the stack and asks exactly these questions:
`tests/contracts/deploy-public-surface-live.test.ts`.

---

## The deployment runs the code that was deployed

The source of the workspace is bound into the containers, so a change of
it is on the disk of the container the moment it is made. **But the
process that was started before the change keeps the code it had in its
memory.** So bringing the stack up left the old stack running — and the
deployment said it was up while it was serving the code of an hour ago.

So the services are **recreated**, and not only started:

```bash
docker compose -f deploy/docker-compose.public.yml --env-file deploy/.env.public up -d --force-recreate
```

> Gate: `tests/contracts/deploy-public-surface-live.test.ts`
> — "The deployment runs the code that was deployed".
