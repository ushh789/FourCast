# Resiliency Model — Event Management System

This document describes how the current EMS implementation handles component and dependency failures, and identifies improvements needed for an operational resilience model. It complements [SRS](SRS.md), [UML](UML.md), [Identity Management](IDENTITY_MANAGEMENT.md), [Concurrency Patterns](CONCURRENCY_PATTERNS.md), [Data Model](DATA_MODEL.md), and [Technical Architecture Review](ARCHITECTURE_REVIEW.md).

**Evidence rule:** “Implemented” means present in source or checked-in deployment configuration. “Recommended” means proposed work. The repository does not define production availability, RTO/RPO, backup schedule, alert routing, Render failover behavior, or tested restoration times; no such guarantees are claimed here.

## 1. Resiliency Architecture Overview

### 1.1 Critical components and dependencies

| Component | Criticality | Dependencies | Existing resilience behavior |
|---|---|---|---|
| Web client (Next.js) | Required for interactive user access. | Browser, backend API, optionally Google Maps JavaScript API. | Deployed as separate container/service. Client retries one original API request after a qualifying 401 by refreshing the token. No general retry, offline mode, or service worker fallback is evident. |
| Backend API (NestJS) | Required for authentication, event/category/attendance operations, and recommendations. | PostgreSQL, Redis for recommendations, environment configuration; Maps is called by the browser, not backend. | Compose restarts container unless stopped and waits for DB/Redis health before startup. Database connect/disconnect logs exist. No application health/readiness endpoint, circuit breaker, or general retry policy was found. |
| PostgreSQL 17 | Authoritative store; outage affects most persistent features. | Database service/network, valid `DATABASE_URL`. | Local Compose health check with `pg_isready`; migration job waits for healthy DB. Render declares managed database, but repository does not describe backup/HA/failover policy. |
| Redis 7 / Render key-value | Recommendation cache; not authoritative business state. | Redis network/service and cache-manager Redis adapter. | Local Compose health check and backend startup dependency; Render Blueprint configures `allkeys-lru`. Cache-aside and TTL are implemented, but no cache outage fallback or lock is evident. |
| GitHub Actions and Render hooks | Release path for backend/frontend; backend migration path is especially critical. | GitHub Actions, GitHub Secrets, Render deploy hooks, PostgreSQL credentials. | Lint/build/test/migration checks gate deploy. Production migrations run before backend deploy and migrations are serialized. No post-deploy smoke check or automatic rollback is configured. |
| Google Maps JavaScript API | Optional external dependency for map-assisted location entry. | Browser network, API key, Google Maps service/quota. | Event location is stored as address plus optional coordinates. UI can conceptually preserve manual address entry, but an explicit outage UX/fallback was not established in reviewed code. |

### 1.2 Reliability architecture and failure domains

The application uses a modular monolith backend, one relational primary data store, a separate disposable cache, and a separately deployed browser frontend. Local execution uses one Docker Compose network; production resource declarations place web services, PostgreSQL, and Redis in Frankfurt. GitHub Actions is the release control plane. There is no queue or stream processor, multi-region topology, redundant application replica declaration, or multi-primary database configuration in repository code.

The main single points of failure visible from the repository are:

- **Backend service / API path:** a single declared web service; replica count and autoscaling policy are unspecified.
- **PostgreSQL service:** one configured authoritative database; failover and recovery arrangements are not defined in the repo.
- **Redis for recommendations:** the recommendation controller calls Redis before computation. If the cache client rejects, graceful bypass is not implemented in `CacheService.getOrSet`.
- **Release credentials and hooks:** missing/revoked GitHub secrets or Render deploy hooks block automated releases.
- **External Maps service:** breaks map-assisted entry, though it does not own persisted event data.
- **Local Compose host:** all local containers/volumes share one host failure domain; named volumes do not protect against host loss.

These are architectural dependencies, not proof that the hosting provider has no internal redundancy. Provider guarantees must be verified separately.

### 1.3 Implemented versus proposed fault tolerance

**Implemented:** dependency health checks and startup ordering in Compose; `restart: unless-stopped` locally; production migration/deploy job ordering and migration concurrency control; client retry-once behavior after HTTP 401; DB connection lifecycle logging; Redis TTL/LRU cache; relational FKs/cascade/restrict; CI checks and tests before production migration/deploy. **Gap:** JWT verification errors map to HTTP 400, so expired/invalid access tokens do not trigger the Axios interceptor, which only retries 401.

**Not found / recommended:** generic bounded retries with exponential backoff; explicit HTTP and DB timeouts; circuit breakers; cache failure bypass; production readiness/liveness endpoints; request rate limiting; idempotency keys for writes; database backup/restore runbook and restore drills; post-deployment smoke tests; application replica/autoscaling policy; centralized metrics, alert routing, and SLOs; queue-based processing. These should be added only with clear ownership and tested behavior.

## 2. Component Interaction Diagram (CID)

This view shows runtime calls, the external map dependency, and the separate release control plane. Resource placement inside the Render boundary denotes hosting; arrows denote communication.

```mermaid
flowchart LR
    User[User]
    Browser[Browser / Next.js client]
    Maps[Google Maps JavaScript API]
    GH[GitHub Actions]
    Secrets[GitHub Secrets]
    Repo[GitHub Repository]
    subgraph Render[Render — Frankfurt]
        FE[Next.js frontend]
        API[NestJS REST API]
        PG[(PostgreSQL 17)]
        Redis[(Redis cache)]
    end

    User -->|UI interaction| Browser
    Browser -->|HTTPS| FE
    Browser -->|HTTPS REST / JSON; JWT bearer| API
    API -->|Prisma over PostgreSQL protocol; synchronous queries| PG
    API -->|cache-manager Redis commands; synchronous get/set| Redis
    Browser -->|Maps JavaScript API over HTTPS; synchronous UI integration| Maps
    Repo -->|push / workflow trigger| GH
    Secrets -.->|DATABASE URL and deploy-hook credentials| GH
    GH -->|Prisma migration over DB connection before deploy| PG
    GH -->|HTTPS deploy-hook POST| FE
    GH -->|HTTPS deploy-hook POST| API
```

The dotted Secrets edge represents CI configuration, not an application request. Runtime API, PostgreSQL, Redis, and Maps interactions are synchronous. CI jobs and deploy hooks are separate control-plane interactions; the backend deploy job waits for a successful production migration. No application-level asynchronous message flow is implemented. The browser, not the backend, integrates directly with Maps. Render internal networking and exact protocol/TLS termination should be verified against the deployed service configuration.

### 2.1 Interaction purpose

| ID | Source → destination | Mechanism | Purpose |
|---|---|---|---|
| I1 | Browser → NestJS API | HTTPS REST/JSON, bearer access token | Authentication and all event, category, attendance, user and recommendation requests. |
| I2 | NestJS API → PostgreSQL | Prisma via PostgreSQL driver/adapter | Durable reads/writes, constraints, joins, and migrations. |
| I3 | NestJS API → Redis | Cache-manager Redis store | Read/write computed recommendation results by event/user key. |
| I4 | GitHub Actions → PostgreSQL → Render | CI jobs; Prisma migration; HTTP deploy-hook POST | Validate release, migrate production schema, and trigger service deployment. |
| I5 | Browser → Google Maps JavaScript API | HTTPS JavaScript API | Assist event location selection and obtain address/coordinates for the event form. |

## 3. Interaction Model

### I1 — Browser to Backend API

- **Initiator / receiver:** Next.js client or user action → NestJS controller/API.
- **Trigger:** login/register, browse/filter, create/update/delete, attendance, profile, or recommendation action.
- **Request/response:** Axios sends JSON over configured API base URL; request interceptor attaches access token when present. Backend validates input, applies AuthGuard to protected routes, and returns a standard response. The response interceptor refreshes and retries once only when it receives HTTP 401, the request is not a refresh request, and it has not already been retried.
- **Dependencies:** DNS/network, frontend and backend availability, valid API URL, token validity, backend's own DB/cache dependencies.
- **Expected behavior/result:** success response is rendered/cached by TanStack Query; relevant query keys are invalidated after some successful mutations.
- **Failure conditions:** network loss/timeout; API unavailable/5xx; validation/authorization error; expired/invalid access token returned as 400; missing bearer token returned as 401 followed by invalid/expired refresh; malformed/unexpected response; repeated 401 after retry.

### I2 — Backend to PostgreSQL

- **Initiator / receiver:** NestJS service/repository → Prisma `DatabaseService` → PostgreSQL 17.
- **Trigger:** any durable feature operation, authentication lookup, page/count query, recommendation computation, or migration.
- **Request/response:** Prisma issues synchronous SQL through `@prisma/adapter-pg`; query result or database error returns to service/controller. Prisma omits User.password by default; login uses an explicit password lookup.
- **Dependencies:** valid `DATABASE_URL`, network reachability, DB availability, schema compatibility, connection capacity.
- **Expected behavior/result:** authoritative record read/write under FK, unique email and delete rules; IDs are UUID strings stored as text.
- **Failure conditions:** DB/network unavailable; query timeout/connection exhaustion; migration mismatch; constraint violation; concurrent check-then-write race. Application multi-step reads are not generally in an explicit transaction.

### I3 — Backend to Redis recommendation cache

- **Initiator / receiver:** recommendation controller/cache service → Redis.
- **Trigger:** authenticated request for recommendations.
- **Request/response:** `getOrSet(similar_events:<eventId>:<userId>)` performs `get`; on miss computes recommendations from services/PostgreSQL and performs `set` with default or provided TTL; returns cached/computed list.
- **Dependencies:** backend, cache-manager adapter, Redis service/network, PostgreSQL on misses.
- **Expected behavior/result:** cache hit avoids repeated candidate queries; cache miss computes and stores a derived result.
- **Failure conditions:** Redis unavailable or operation times out; serialization/client error; concurrent misses trigger duplicate work; entry evicted/expired; stale value persists after source mutation.

### I4 — GitHub Actions to production database and Render

- **Initiator / receiver:** GitHub Actions workflows → PostgreSQL migration endpoint and Render web services.
- **Trigger:** pull request or push to `main` affecting matching paths.
- **Request/response:** backend workflow runs lint/build/unit/integration/e2e/migration consistency checks; on `main`, it applies production migrations then POSTs backend deploy hook. Frontend workflow runs lint/build then POSTs frontend hook. Secrets provide DB URL and deploy hooks. Workflow dependency gates later jobs on prior success.
- **Dependencies:** GitHub runner/Actions, npm registries, PostgreSQL service, GitHub Secrets, reachable Render hook/service.
- **Expected behavior/result:** failed validation blocks migration/deployment; backend migration precedes deploy; migration jobs are serialized.
- **Failure conditions:** missing/revoked/incorrect secret; runner/network outage; check failure; migration fails or hangs; deploy hook fails or triggers unexpected service; deploy succeeds but runtime regression follows (no checked-in smoke check).

### I5 — Browser to Google Maps

- **Initiator / receiver:** event form/map component in browser → Google Maps JavaScript API.
- **Trigger:** user opens map picker, searches/selects location, or interacts with map while creating/editing an event.
- **Request/response:** browser loads Maps JavaScript resources over HTTPS; map interaction returns address and optional latitude/longitude to form; form submits those fields to the backend as part of event data.
- **Dependencies:** browser network, configured public Maps key, API enablement/quota, provider availability, browser policy/extensions.
- **Expected behavior/result:** user selects a map location; address is stored and coordinates are optional nullable fields.
- **Failure conditions:** script blocked/unavailable; invalid/restricted key; quota/billing cap; malformed or unavailable selection result. No server-side Maps fallback is evidenced.

## 4. RMA Workbook — Failure Model

Severity is qualitative: **Critical** threatens core service/data availability; **High** blocks a major feature or release; **Medium** degrades a feature or creates a recoverable inconsistency; **Low** is localized. Likelihood is a qualitative planning estimate because incident history is not present. “Recovery time unknown” means the repository gives no measured target. Proposed prevention/recovery steps are labeled as recommendations.

| Interaction | Failure ID | Failure description | Likely root cause | Affected components | Symptoms | User/business impact | Severity | Likelihood | Detection | Recovery mechanism | Expected recovery time | Prevention strategy | Residual risk |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| I1 | I1-F1 | Browser cannot reach API due to DNS/network loss. | Client connectivity, DNS, routing, API host outage. | Browser, API ingress. | Axios network error; requests do not receive HTTP response. | All API-backed features unavailable to affected clients. | High | Medium | Client error telemetry (not configured); provider service state. | Restore network/host; user can retry manually. No general client retry/offline queue. | Unknown; proposed target ≤4 h for service restoration. | Add API availability monitoring, bounded safe-request retry, clear retry UI. | Client offline state remains unavailable; write retry can duplicate without idempotency. |
| I1 | I1-F2 | API returns 5xx or terminates during a request. | Backend crash, unhandled exception, resource pressure, dependency error. | API, possibly DB/Redis. | 5xx; HTTP middleware logs request/response; failed request. | Affected operation fails; broad outage if API process is down. | High | Medium | Existing app logs; proposed 5xx/restart alerts. | Local Compose restarts unless stopped; Render operator redeploy/rollback is provider process, not documented automation. Client may retry manually. | Unknown; proposed target ≤4 h. | Health/readiness checks, alerting, resource monitoring, regression gates, post-deploy smoke test. | No confirmed replica/failover or automatic rollback. |
| I1 | I1-F3 | Expired/invalid access JWT returns 400 and bypasses refresh; a separate 401 refresh attempt may also fail. | TokenService wraps JWT verification errors as `BadRequestException`; Axios interceptor handles only 401; refresh token may also be invalid/expired or user deleted. | AuthGuard, TokenService/AuthService, Axios client, localStorage, PostgreSQL. | Protected request receives 400 `Invalid token`; no refresh request is sent and stored tokens remain. If a 401 does trigger refresh and that fails, the client clears tokens. | Protected operation fails; user may see repeated failures until signing in again. | Medium | Medium | HTTP status distribution and auth logs; no dedicated metric is currently configured. | Current workaround is manual sign-in. Recommended: return 401 for expired/invalid access tokens and retain one bounded refresh retry. | User can re-authenticate; no measured service recovery time. | Align API authentication errors with HTTP 401 and add coverage for expiry, missing token, invalid refresh and retry behavior. | Until corrected, a stale token can leave the client in a misleading signed-in state; a refresh-token leak remains valid until expiry. |
| I2 | I2-F1 | PostgreSQL unavailable or unreachable. | Provider/host outage, network partition, invalid connection config. | API, Prisma, PostgreSQL. | Connection failure at startup/query; API errors; DB connect log. | Most reads/writes and auth user lookup fail. | Critical | Low/Medium | `DatabaseService` logs; provider DB health; API errors. | Local Compose waits for `pg_isready`; restart/restore DB or repair config. Production recovery procedure not in repo. | Unknown; proposed target ≤8 h pending provider confirmation. | Confirm managed DB HA/backups; add dependency readiness/alerts; rehearse restore. | Single configured DB endpoint; provider capabilities unverified. |
| I2 | I2-F2 | Connection pool/resource exhaustion causes slow or rejected queries. | Traffic surge, long-running queries, connection leaks, undersized plan. | API, Prisma adapter, PostgreSQL. | Query latency rises; connection errors/timeouts; API 5xx. | Browsing, auth, writes and recommendations degrade or fail. | High | Medium | Proposed DB connection saturation/query-latency metrics; current logs may show errors only. | Reduce load/stop costly operation, scale or tune provider, restart only after diagnosis. | Unknown; proposed target ≤4 h to restore service. | Set explicit pool/timeouts, monitor query plans/capacity, pagination limits, load test. | No configured pool SLO or autoscaling evidence. |
| I2 | I2-F3 | Migration fails or runtime schema becomes incompatible. | Invalid migration, missing migration, secret/connectivity error, incompatible rolling release. | GitHub Actions, Prisma migration, PostgreSQL, backend. | Migration job fails; backend deploy dependency skipped; or API errors after schema change. | Release is blocked or features fail. | High | Low/Medium | Existing migrations-check and workflow job status. | Fix through reviewed forward migration; rerun checks; deploy only after successful migration. Automatic rollback is absent. | Unknown; proposed target ≤1 business day for repair. | Expand/contract migrations; test clean DB and upgrade path; stage release; retain known-good image. | Forward migration may be irreversible; production data can need manual repair. |
| I3 | I3-F1 | Redis is unavailable during cache `get` or `set`. | Redis service/network outage, DNS, credentials, client error. | Recommendation controller, CacheService, Redis, API. | Recommendation request throws if cache operation rejects; likely 5xx. | Similar-events feature may be unavailable while other DB-backed features remain usable. | Medium/High | Medium | Proposed Redis availability/error metrics; provider status; API 5xx by route. | Restore Redis; current code does not bypass cache. Recommended code change: catch cache errors and compute without caching. | Unknown; proposed target ≤4 h; degraded recommendations could return after cache-bypass implementation. | Implement cache-as-optional behavior and dependency timeouts; test Redis-down mode. | Until fallback exists, Redis remains a hard dependency for this endpoint. |
| I3 | I3-F2 | Concurrent requests miss same recommendation key and repeat expensive computation. | Cache stampede after expiry/eviction or concurrent cold start. | API instances, CacheService, Redis, PostgreSQL. | Sudden DB query increase and recommendation latency. | Recommendations slow; may contribute to broader DB saturation. | Medium | Medium | Cache miss/computation metrics and DB load (not currently instrumented). | Load settles after entries populate; scale/tune DB if needed. No lock/single-flight exists. | Self-recovers after key population; duration unmeasured. | Add per-key request coalescing, bounded concurrency, jittered TTL if measured necessary. | A distributed lock adds its own failure mode; requests can still duplicate across instances. |
| I3 | I3-F3 | Cache serves stale recommendations after event or attendance mutation. | No mutation-triggered Redis key invalidation; TTL/eviction only. | Redis, recommendation service, event/attendance API. | Returned list differs from current source data. | User sees outdated recommendations, while core event records remain correct. | Low/Medium | High (staleness possible by design) | No staleness metric; compare source state and cache behavior. | Wait for expiry/eviction or delete key operationally; current mutation flow does not do this automatically. | Bounded by actual TTL/eviction; exact adapter TTL unit should be verified. | Define freshness tolerance; invalidate relevant keys or use short verified TTL. | Key fan-out/invalidation complexity can leave some user/event keys stale. |
| I4 | I4-F1 | GitHub secret is absent, revoked, or invalid. | Secret rotation, typo, environment restriction, repo config. | GitHub Actions, PostgreSQL migration job or Render hook. | Explicit missing-secret error or authentication/deploy failure. | Backend migration/deployment or frontend deployment is blocked. | High | Medium | Existing job fails and checks for empty secret; CI notification. | Restore/rotate correct secret in GitHub Settings and rerun affected workflow. | Unknown; typically operator-dependent; proposed target ≤1 business day. | Secret ownership inventory, expiry review, least privilege, rotation runbook. | A correctly named secret can still point to wrong target or lack scope. |
| I4 | I4-F2 | Migration connection or migration execution fails. | DB unavailable, invalid SQL, schema drift, lock/contention. | GitHub runner, Prisma, PostgreSQL. | `migrate` job fails; deploy job is skipped by dependency. | Backend release does not roll out; schema remains at prior version or partially applied according to migration outcome. | High | Low/Medium | Workflow job status and Prisma output. | Diagnose and apply reviewed forward fix; rerun migration workflow. No automatic schema rollback is configured. | Unknown; proposed target ≤1 business day. | Clean-database migration check; backward-compatible migration design; production backup verification. | Migration may have non-transactional/irreversible effects; no restore evidence. |
| I4 | I4-F3 | Deploy hook fails, targets wrong service, or deploy produces a bad release. | Hook revoked/wrong URL, provider outage, bad container/runtime configuration. | GitHub Actions, Render, frontend/backend service. | `curl -f` fails or workflow succeeds while service health/regression is not detected. | New version is unavailable or broken; frontend/backend versions may diverge. | High | Low/Medium | Hook job result; post-deploy service/version check is not implemented. | Manually redeploy or roll back to known-good image using provider capabilities; procedure not in repo. | Unknown; proposed target ≤4 h. | Add deploy identity checks, post-deploy smoke checks, rollback runbook and compatible frontend/API contracts. | Hook success does not prove application health; rollback semantics unverified. |
| I5 | I5-F1 | Maps script cannot load due to network/provider outage. | Browser network, CDN/API incident, script blocking. | Browser, Maps API, event form. | Map blank or controls unavailable. | Map-assisted location selection fails; other event features can continue if manual inputs work. | Low/Medium | Medium | Browser console and proposed client-side map-load metric. | Retry when service returns; manually type location/address if UI supports it. Explicit fallback UX needs verification. | Unknown; proposed ≤1 h or manual-entry fallback immediately. | Add map load error state and manual location entry; monitor client load success. | Some user workflows may still depend on coordinate selection. |
| I5 | I5-F2 | Maps key invalid, restricted incorrectly, or quota/billing limit reached. | Misconfigured key, API not enabled, quota cap, billing setup. | Browser config, Maps project, event form. | Provider authorization/quota error in browser; map unavailable. | Location picker fails across users until configuration fixed. | Medium | Medium | Google Cloud console quota/error reporting; proposed map completion metric. | Correct key/API restrictions or quota; redeploy frontend if build-time key changed. | Unknown; proposed ≤1 business day. | Restrict key by origin/API, maintain quota alerts, document key rotation and build-time configuration. | Provider billing/project access may delay recovery. |
| I5 | I5-F3 | Map selection returns no/invalid coordinates or browser policy blocks script. | User cancels selection, malformed provider result, CSP/extension/network blocking. | Browser, Maps integration, event form, API validation. | Coordinates absent/out of range; validation failure or map behavior broken. | Event may be created without coordinates if allowed; map-based search/recommendations may have less location data. | Low | Medium | Form validation errors; proposed client telemetry without raw location values. | Retry selection or submit valid address without coordinates where schema permits. | User action; no service recovery needed if optional coordinates suffice. | Validate coordinate range, handle cancelled selection, provide manual address entry, test CSP/browsers. | Address-only event reduces location-based recommendation quality. |

This workbook contains **15 failure scenarios: three for each of five interactions**. Likelihood and times are provisional planning labels, not statistics or measured recovery performance.

## 5. Recovery and Fault-Tolerance Strategies

| Mechanism | Status | Current behavior | Recommendation / trade-off |
|---|---|---|---|
| Retries and exponential backoff | Partially implemented | Browser refresh interceptor makes one refresh attempt and retries the original request once. No generic exponential backoff is configured. | Add bounded exponential backoff with jitter only for transient failures and safe/idempotent operations. Avoid automatically retrying non-idempotent writes without idempotency protection. |
| Timeouts | Not evidenced | Axios client has no explicit request timeout; no explicit Prisma query timeout is visible in reviewed config. External provider timeout behavior is unspecified. | Set bounded connect/request/query timeouts and propagate cancellation where supported. Shorter timeouts improve failure detection but can reject slow valid operations. |
| Circuit breakers | Not implemented | No circuit-breaker library/policy found. | Consider for repeatedly failing optional dependencies (especially Redis/Maps integration) once timeout and fallback semantics exist. A breaker reduces cascading load but requires half-open/recovery handling. |
| Graceful degradation | Partial | Redis cache miss computes recommendation; but Redis operation failure is not caught. Map fields are optional in schema, though a user-visible Maps fallback is not confirmed. Other API features do not intentionally require recommendation cache. | Make Redis optional with uncached computation; provide map-unavailable/manual address UI; show clear API/dependency errors. Degraded behavior may increase DB load. |
| Failover | Not evidenced in repository | Compose restarts local containers. Render/database provider may offer platform-level recovery, but no configured replica/failover guarantee is checked in. | Verify provider plan capabilities; document failover ownership and test service recovery. Do not rely on local container restart as data failover. |
| Idempotency | Partial | Some deletes/updates are addressed by resource IDs; create endpoints do not use idempotency keys. Attendance pair is not unique. | Add attendance uniqueness and idempotency behavior for retried create operations. This prevents duplicate writes but needs stable conflict responses. |
| Backup and recovery | Not evidenced | No backup schedule, PITR setting, restore automation, or restore test in repo. Compose named volumes are local persistence only. | Confirm managed PostgreSQL backup/PITR options, define owner-approved RPO/RTO, document restore steps and run periodic isolated restore drills. Backup capability may depend on hosting plan. |
| Queue-based processing | Not implemented | No queue, broker, durable job table, or background worker found. Main operations are synchronous HTTP request/response. | Keep current simple model unless asynchronous delivery/workload requirements emerge. If introduced, specify retries, dead-letter handling, idempotency, ordering, visibility timeout and operator ownership. |
| Startup dependency checks | Implemented locally; production behavior partly provider-managed | Compose health checks PostgreSQL/Redis and waits before backend; DB service connects at startup and logs. | Add explicit application readiness/liveness endpoints and production health checks so a process that starts but cannot serve is not treated as healthy. |
| Release rollback | Partial | CI gates release and runs migrations before backend deploy; no automatic rollback or post-deploy smoke test. | Add smoke checks and a documented rollback path. Database schema rollback may be unsafe; favor backward-compatible forward fixes. |

## 6. Availability and Recovery Objectives

### 6.1 Current availability evidence

No uptime percentage or availability SLA is specified in the repository. Render Blueprint names `free` plans for the web services, database, and Redis; this is configuration evidence only and does not establish uptime, wake/sleep behavior, failover, or backup guarantees. Local Compose provides restart and health-check behavior but only within one host failure domain.

### 6.2 Proposed initial targets (not implemented guarantees)

Agree these with the project owner and hosting provider before treating them as commitments. Values are proposed service-recovery objectives; actual provider support and restore durations must be measured.

| Component | Availability expectation | Proposed RTO | Proposed RPO | Recovery dependencies |
|---|---|---:|---:|---|
| Web frontend | Best-effort academic project availability; no current SLA. | 4 hours | N/A for stateless build | GitHub source/build, Render service, valid API URL, Maps key if map feature required. |
| Backend API | Best-effort; most features depend on one API service. | 4 hours | N/A for process state | Render service, valid environment, PostgreSQL, Redis for recommendations until fallback exists. |
| PostgreSQL | Highest data availability priority; no current SLA/backup promise in repo. | 8 hours | 24 hours proposed pending provider backup confirmation | Database provider access, valid connection string, backups/PITR, migration history, restore runbook. |
| Redis | Cache is rebuildable; recommendation endpoint currently depends on it operationally. | 4 hours | 0 for cache contents (recompute from PostgreSQL) | Redis service/configuration; PostgreSQL to rebuild cache misses. |
| Release pipeline | Release availability is operational rather than runtime. | 1 business day | No persistent app data | GitHub Actions, secrets, PostgreSQL migration access, Render deploy hooks. |
| Google Maps integration | Optional feature dependency; no SLA in repository. | 1 business day, or manual fallback immediately | N/A | Google project/key/quota and browser network. |

### 6.3 Backup strategy and restore dependencies

**Current:** local PostgreSQL and Redis use Docker named volumes. Render Blueprint declares a managed PostgreSQL service but no backup settings; Redis is configured as a key-value cache. No restore runbook or recovery rehearsal is checked in.

**Recommended:** confirm provider backup and point-in-time recovery availability for the selected plan; document backup frequency, encryption/access controls, expiry, owner, and recovery ordering; test restoring PostgreSQL into an isolated service; validate schema migration compatibility and application connectivity; treat Redis as disposable and repopulate from PostgreSQL. Do not represent proposed 24-hour RPO as achieved until a backup schedule and restore test confirm it.

## 7. Prioritized Recommendations

| Priority | Improvement | Reliability impact |
|---|---|---|
| P0 | Confirm database backup/PITR availability, name an owner, publish restore runbook, and perform restore drill. | Protects the only authoritative copy of core user/event/attendance data. |
| P0 | Add production health/readiness checks plus API, PostgreSQL, Redis, and deploy alerting with an owner/notification destination. | Detects silent outages and shortens incident discovery time. |
| P1 | Make recommendation cache optional: bounded timeout, catch Redis errors, compute uncached, and apply concurrency limit to protect DB. | Prevents a cache outage from taking down recommendations and limits cascading load. |
| P1 | Add request/query timeouts and bounded retry with exponential backoff/jitter for transient safe operations. | Bounds resource retention and reduces impact from brief network/provider failures. |
| P1 | Add post-deployment smoke checks and a documented application rollback/forward-migration procedure. | Detects failed deployments after hooks return and supports controlled recovery. |
| P1 | Add attendance uniqueness/idempotency and transactional handling for multi-step invariants. | Prevents duplicate records and check-then-write integrity races. |
| P2 | Define availability SLOs and validate proposed RTO/RPO against provider plan and restore exercises. | Replaces assumptions with measurable, supportable objectives. |
| P2 | Provide map-service error state and manual location fallback. | Preserves event creation when the external provider or browser network is unavailable. |
| P2 | Add structured, redacted centralized logs and operational metrics with bounded-cardinality labels. | Improves fault diagnosis while controlling sensitive-data exposure and metric cost. |
| P3 | Introduce queue-based processing only for a specific asynchronous requirement. | Could isolate slow work, but adds delivery, replay, ordering, and operations failure modes. |

## 8. Implementation References

- Local dependency health and restart behavior: [`docker-compose.yaml`](../docker-compose.yaml)
- Cloud services and current plans: [`render.yaml`](../render.yaml)
- Backend release, migrations and CI concurrency: [backend workflow](../.github/workflows/backend.yml)
- Frontend release workflow: [frontend workflow](../.github/workflows/frontend.yml)
- Client refresh-and-retry behavior: [`frontend/src/lib/api/client.ts`](../frontend/src/lib/api/client.ts)
- Cache-aside implementation: [`backend/src/modules/cache/cache.service.ts`](../backend/src/modules/cache/cache.service.ts)
- Redis setup: [`backend/src/modules/cache/cache.module.ts`](../backend/src/modules/cache/cache.module.ts)
- Database startup and lifecycle: [`backend/src/modules/database/database.service.ts`](../backend/src/modules/database/database.service.ts)
- HTTP logging: [`backend/src/middlewares/logging.middleware.ts`](../backend/src/middlewares/logging.middleware.ts)
- Authoritative schema: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)
