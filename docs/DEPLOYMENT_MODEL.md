# Deployment Model — FourCast EMS

This document describes infrastructure evidenced by `render.yaml`, `docker-compose.yaml`, Dockerfiles, GitHub Actions workflows, environment examples, application configuration, and the SRS. Provider-managed details not defined in the repository are identified as unknown.

## 1. Deployment Architecture Overview

Production is configured for Render in Frankfurt: Docker web services for the Next.js frontend and NestJS backend, a managed PostgreSQL 17 database, and a Redis Key Value service using `allkeys-lru`. The Blueprint marks all services `free` and disables automatic web-service deployment (`autoDeployTrigger: off`). The SRS states that TLS is terminated by Render, but custom domains, DNS records, edge routing, and exact ingress settings are not defined here.

Local development uses Docker Compose: PostgreSQL 17, Redis 7 Alpine, a one-shot Prisma migrator, backend API, and frontend on a bridge network. GitHub Actions uses hosted Ubuntu runners for CI and invokes Render deploy hooks.

The browser talks to the frontend and the JSON REST API under `/api/v1`. The backend connects to PostgreSQL with Prisma using `DATABASE_URL` and to Redis using `REDIS_HOST`/`REDIS_PORT`. The browser loads Google Maps JavaScript API directly. GitHub Actions connects to production PostgreSQL with `RENDER_DATABASE_URL` for migrations, then POSTs Render deploy hooks.

No AWS resources, object store, message queue, background worker, CDN, explicitly configured load balancer, or monitoring service appears in the repository. Render may provide managed ingress, DNS or TLS, but the project files do not configure those resources directly.

## 2. Infrastructure Diagram

The view separates deployed Render resources, local Compose resources, browser-facing integrations, and the CI release path. Grouping inside the Render boundary means “hosted by”; arrows represent network or control-plane flows.

```mermaid
flowchart TB
    User[User] --> Browser[Browser]
    Maps[Google Maps JavaScript API]
    Repo[GitHub Repository] --> CI[GitHub Actions: Ubuntu runners]
    Secrets[GitHub Secrets: DB URL and deploy hooks] -.-> CI
    subgraph Cloud[Render - Frankfurt]
        FE[fourcast-frontend: Docker / Node 22 / Next.js]
        BE[fourcast-backend: Docker / Node 22 / NestJS]
        PG[(fourcast-db: Managed PostgreSQL 17)]
        RD[(fourcast-redis: Key Value / Redis, allkeys-lru)]
    end
    Browser -->|HTTPS| FE
    Browser -->|HTTPS REST / JSON| BE
    Browser -->|HTTPS Maps API| Maps
    BE -->|Prisma / PostgreSQL| PG
    BE -->|Cache manager / Redis| RD
    CI -->|Prisma migrate deploy| PG
    CI -->|HTTPS deploy-hook POST| FE
    CI -->|HTTPS deploy-hook POST| BE
    subgraph Local[Local Docker Compose]
        Net[app-network bridge]
        LFE[frontend :3000]
        LBE[backend :3000 container / :4000 host]
        M[Migrator job]
        LPG[(PostgreSQL 17 / pg_data)]
        LRD[(Redis 7 / redis_data)]
        LFE --- Net
        LBE --- Net
        M --- Net
        LPG --- Net
        LRD --- Net
    end
    LFE -->|API URL| LBE
    LBE -->|pg_db:5432| LPG
    LBE -->|redis:6379| LRD
    M -->|Migration after DB health| LPG
```

DNS, CDN, load balancer, object storage, queue, worker, and monitoring are intentionally absent: they are not declared as project resources. Render-managed edge routing is outside the repository's explicit configuration.

## 3. Infrastructure Resource Inventory

| Resource | Type / purpose | Environment and configuration | Dependencies / network | Security considerations | Scaling characteristics |
|---|---|---|---|---|---|
| `fourcast-frontend` | Render Docker web service hosting Next.js. | Frankfurt, `free`; `frontend/Dockerfile`, Node 22 Alpine; port 3000; auto deploy off; `NEXT_PUBLIC_API_URL` and Maps key configured externally. | Public web endpoint; calls backend and Google Maps. | `NEXT_PUBLIC_*` values are browser-visible; Maps key needs origin/API restrictions; production API URL should use HTTPS. | Replica count, CPU/memory and autoscaling are unspecified. |
| `fourcast-backend` | Render Docker web service hosting NestJS REST API. | Frankfurt, `free`; `backend/Dockerfile`, Node 22 Alpine; `PORT=3000`; production env; DB/Redis bindings, generated JWT secret; auto deploy off. | PostgreSQL, Redis, configuration and Render ingress. | High-impact DB/JWT/Swagger credentials; CORS is currently wildcard with credentials enabled; HTTPS relies on Render TLS per SRS. | No replica or autoscaling policy declared. |
| `fourcast-db` | Managed PostgreSQL 17, source of truth for user/event/category/attendance data. | Render Frankfurt, `free`; backend receives connection string from service binding. | Backend Prisma and CI migration job; CI uses external URL secret. | Backup, encryption-at-rest, network allow list and HA settings are provider-level and absent from Blueprint. | Replicas, storage/connection limits and HA are unspecified. |
| `fourcast-redis` | Render Key Value/Redis cache for recommendation results. | Frankfurt, `free`; `allkeys-lru`; backend receives host/port. | Backend CacheModule. | Blueprint allow list is `0.0.0.0/0`; verify auth/TLS and restrict ingress to backend/private network. | Evicts by LRU under memory pressure; capacity/replicas unspecified. |
| Local `db` | Developer PostgreSQL service. | Compose `postgres:17`; host port default 5432; `pg_data`; `pg_isready` healthcheck. | `.env`, bridge network. | Example credentials are development-only; host port is published. | Single local container; no HA. |
| Local `redis` | Developer Redis cache. | Compose `redis:7-alpine`; host port default 6379; `redis_data`; `redis-cli ping` healthcheck. | Bridge network. | No auth/TLS configured in Compose; avoid untrusted network exposure. | Single local container. |
| Local migrator | One-shot Prisma migration container. | Backend builder image; `npx prisma migrate deploy`; waits for healthy DB. | Local PostgreSQL and DB credentials. | Uses environment credentials; should not bake secrets into image. | One-shot job. |
| Local backend/frontend | Application containers for local development. | Backend host 4000→container 3000; frontend host/container 3000; `restart: unless-stopped`; frontend public settings passed at build. | DB, Redis, each other, local env files. | `.env` files must remain private; `NEXT_PUBLIC_*` values are public. | Single containers; restart is not host failover or horizontal scaling. |
| `app-network` and volumes | Local bridge network and persistent local DB/cache volumes. | Docker host; named volumes `pg_data`, `redis_data`. | Docker Engine. | Published ports and host disk are the boundary; volumes are not backups. | Single-host only. |
| GitHub Actions | CI/CD runners and workflow orchestration. | GitHub-hosted `ubuntu-latest`; Node 22, npm ci; workflow path filters. | GitHub, npm, test services/Testcontainers, secrets, Render hooks and production DB. | Protect secrets/main branch; workflow action references use major tags rather than immutable SHAs. | Ephemeral runners; migration jobs serialized; no app scaling. |
| Google Maps JS API | External location/map integration. | Google Maps Platform called from browser; key supplied through frontend build config. | Browser network and provider account/quota. | Public key should be restricted by referrer and enabled APIs; quota/billing alerts not declared. | Provider-managed, external quota/availability. |

There is no AWS infrastructure in the repository, so AWS-specific architecture conventions do not apply.

## 4. Deployment Environments

| Environment | Purpose and infrastructure | Configuration and data isolation | Access / deployment |
|---|---|---|---|
| Development | Local Compose stack with frontend/backend/PostgreSQL/Redis/migrator. | Root and service `.env` files; `.env.example` values include local defaults. Local volumes isolate data per Docker host. | Developer machine, published ports. Started with `docker-compose up --build`; no shared dev cloud environment defined. |
| Testing / CI | GitHub Actions Ubuntu runners; integration/e2e use Testcontainers PostgreSQL and Redis service; migration check uses clean PostgreSQL 17. | Ephemeral test data and static non-production credentials in workflow. | Triggered on PR and `main` for matching paths. No production secrets are needed in normal tests; review GitHub fork-PR secret policy. |
| Staging | No staging Render service, database, environment group, or workflow is present. | Not defined; no staging data boundary. | Not implemented. |
| Production | Render Frankfurt web services, PostgreSQL 17 and Redis; free plans in Blueprint. | Production environment values from Render service config/resource bindings; CI secrets for DB migration and deploy hooks. Separate resources from local/CI. | Public frontend/API endpoints; exact DNS, provider access controls and DB network rules require account-level confirmation. Workflow deploys from `main` through hooks. |

## 5. Deployment Pipeline

### Source and triggers

GitHub is the source repository. Backend workflow triggers on PR/push to `main` when `backend/**` or its workflow changes; frontend workflow similarly watches `frontend/**`. Docs-only changes do not trigger these path-filtered pipelines. Render `autoDeployTrigger` is off.

### Build, tests and artifacts

GitHub-hosted Ubuntu runners use Node 22 and `npm ci`. Backend pipeline generates Prisma client, runs lint/build/unit/integration/end-to-end tests and verifies migrations against a clean database. Frontend pipeline runs lint and production build. Dockerfiles use multi-stage Node 22 Alpine builds.

The workflows do not publish a versioned image to a container registry. Deploy hooks trigger Render service deployment from configured source/Docker context; exact image building and retention are provider-managed. There is no immutable artifact promotion from staging to production.

### Migration and deployment ordering

Backend production migration depends on lint, build, tests and migration checks. On `main`, it runs `prisma migrate deploy` with `RENDER_DATABASE_URL`; backend deploy depends on migration success and POSTs `RENDER_BACKEND_DEPLOY_HOOK`. A concurrency group serializes production migrations and avoids cancelling them mid-run. Frontend deploy follows lint/build and POSTs `RENDER_FRONTEND_DEPLOY_HOOK`.

There is no checked-in post-deploy smoke test, canary/blue-green rollout, automatic rollback, or database rollback process. If a release fails, inspect GitHub Actions and Render status/logs, stop subsequent deployments, then use Render's available prior-deploy rollback/redeploy mechanism if supported. A code rollback does not undo a schema migration; prefer a reviewed forward fix or verified database restore. Provider-specific rollback capabilities must be confirmed.

## 6. Configuration and Secrets Management

- **Local:** `.env` and service `.env` files supply DB credentials, URLs, ports and frontend configuration; example files contain placeholders/development defaults.
- **Render:** Blueprint sets non-secret values and service references for DB/Redis. `JWT_SECRET_KEY` uses `generateValue`. Swagger credentials, `BASE_URL`, frontend API URL and Maps key use `sync: false` and must be configured in Render.
- **GitHub:** `RENDER_DATABASE_URL`, `RENDER_BACKEND_DEPLOY_HOOK`, and `RENDER_FRONTEND_DEPLOY_HOOK` are consumed as GitHub Secrets.
- **Frontend:** `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` are passed to the Docker build and become browser-visible; they must not contain private credentials.

No secret rotation cadence, managed vault, secret scanning, access review or approval policy is defined in the repository. Backend `.env.example` contains `admin` Swagger defaults; these are development examples only and must not be reused in production. Keep real `.env` files out of source control and avoid logging secret values.

## 7. Scaling and Availability

The Blueprint declares one frontend service, one backend service, one PostgreSQL database, and one Redis service; it does not define replica count, autoscaling thresholds, CPU/memory limits, read replicas, multi-region setup or HA policy. Local Compose is single-host; restart policies do not protect against host loss. The SRS notes that the Render free tier may sleep while idle, affecting cold-start latency.

PostgreSQL is a single configured authoritative dependency. Backend availability gates all API operations. Redis is derived cache data, but Redis errors currently propagate from `getOrSet`, so recommendation requests may fail when the cache is unavailable. Maps is an external optional feature dependency. GitHub Actions/secrets are deployment dependencies, not runtime request dependencies.

Performance scenarios exist in backend tests but are not part of the shown CI workflows. No production traffic baseline, load-test result, resource sizing, or availability SLO is declared.

## 8. Recommendations and Operational Risks

| Priority | Recommendation | Reason |
|---|---|---|
| P0 | Restrict Redis allow list from `0.0.0.0/0`; verify provider authentication/TLS and backend-only access. | Current Blueprint permits broad ingress. |
| P0 | Confirm PostgreSQL backups/PITR, encryption, network controls and restore capability for the chosen plan; document and test restoration. | These controls are not configured in the checked-in Blueprint. |
| P1 | Add post-deploy health/smoke checks and a rollback/forward-migration runbook. | A successful hook request does not prove the service is healthy; migrations are not automatically reversible. |
| P1 | Define service sizing, replicas/autoscaling and availability objectives from measured load and plan capabilities. | Current free-plan services have no project-defined scaling settings. |
| P1 | Make Redis optional for recommendations and add timeouts/metrics. | Cache outage currently can fail a feature; there is no graceful bypass. |
| P1 | Add staging with isolated DB/cache and production-like validation if release process needs preproduction testing. | No staging or artifact promotion exists. |
| P1 | Protect production secrets with access review, rotation process, secret scanning, and non-default credentials. | DB URL, JWT secret and deploy hooks are privileged; example Swagger defaults are weak. |
| P2 | Document custom DNS, TLS/edge routing, API CORS origins, and provider network access policies. | These are provider-level details not defined in repository configuration. |
| P2 | Establish monitoring, alert destinations, and operational owners. | No dedicated monitoring resource or alert routing is configured. |
| P2 | Add dependency vulnerability scanning/SBOM and pin GitHub Actions to immutable SHAs. | Workflows use major tags and no security gate is evident. |

## 9. Infrastructure References

- [`render.yaml`](../render.yaml), [`docker-compose.yaml`](../docker-compose.yaml)
- [`backend/Dockerfile`](../backend/Dockerfile), [`frontend/Dockerfile`](../frontend/Dockerfile)
- [Backend workflow](../.github/workflows/backend.yml), [Frontend workflow](../.github/workflows/frontend.yml)
- [`backend/.env.example`](../backend/.env.example), [`frontend/.env.example`](../frontend/.env.example)
- [SRS deployment and infrastructure requirements](SRS.md)
