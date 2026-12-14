# Monitoring and Alerting Model — FourCast EMS

This document defines an operational observability model for FourCast EMS from the actual application, Docker Compose, Render Blueprint, GitHub Actions and SRS. It is distinct from [Analytics Model](ANALYTICS_MODEL.md): monitoring protects service health and detects operational failures; product analytics measures user behavior and feature outcomes. The repository does not currently contain a metrics backend, tracing system, dashboard, alert manager, or incident notification integration.

## Part 1 — Monitoring Model

## 1. Monitoring Architecture Overview

### Implemented today

- NestJS `HttpLoggerMiddleware` emits request method, URL, IP, user agent, response status and elapsed milliseconds through Nest's logger. When `NODE_ENV=debug`, it also logs request headers, sanitized request body, response headers and response body. Its sanitizer only redacts top-level body fields named `password` and `token`.
- `DatabaseService` logs database connection, success and disconnect lifecycle.
- Docker Compose probes PostgreSQL with `pg_isready` and Redis with `redis-cli ping`; backend waits for both dependencies to become healthy. Compose restarts backend/frontend containers unless stopped.
- GitHub Actions exposes job outcomes for lint, build, unit, integration/e2e, migration check, production migration and deploy. This is release-pipeline visibility, not runtime monitoring.
- The SRS defines performance requirements: NFR-6 requires p95 list/detail API latency under 500 ms for a warm instance and up to 10,000 events; NFR-7 requires repeated warm recommendation requests under 100 ms.

No application `/health` or `/metrics` endpoint was found. The Render Blueprint does not configure monitoring agents/exporters, metric storage, dashboards or alert routing. No OpenTelemetry/Prometheus/Grafana/Sentry/Datadog/New Relic dependency or configuration was found. No distributed tracing or queue/worker system exists. Render dashboard capabilities may exist at the provider level, but are not configured or evidenced by this repository.

### Proposed architecture

1. Collect infrastructure metrics from Render services/database/Key Value through provider APIs or provider dashboards, where available on the selected plan.
2. Add bounded-cardinality backend instrumentation for request count, latency, status, dependency calls, cache hits/misses and exceptions. Avoid user IDs, raw URLs with IDs, email, tokens and search text as labels.
3. Export/store metrics in a selected monitoring service. The repository does not select a vendor; the model is vendor-neutral.
4. Keep application logs structured, redacted and correlated with request IDs. Configure a durable log destination and retention separately.
5. Add readiness/liveness checks and a synthetic API check, then route actionable alerts to named operational owners.
6. Use traces only if diagnosis requires cross-service request spans. There are currently only synchronous HTTP, PostgreSQL and Redis flows; no trace SDK/backend is present.

Operational alerts and dashboards should use service health, latency, errors, saturation, dependencies and deployment state. Product journeys such as registration conversion or recommendation clicks belong in Analytics Model and must not be inferred from HTTP logs.

## 2. Operational Metrics Catalog

The ranges below are **proposed starting thresholds** except for NFR-6 and NFR-7, which are targets in SRS. They are not current telemetry or guarantees. Provider metric availability and granularity must be confirmed for the Render plan. Queue/worker metrics are excluded because there is no queue or worker.

| ID | Metric | Description | Unit | Type | Dimensions | Resource | Collection method | Frequency | Aggregation | Expected operating range |
|---|---|---|---|---|---|---|---|---|---|---|
| O01 | Backend CPU utilization | CPU saturation of API process/service. | % | Gauge | service, instance, deploy version | Render backend | Render service metrics/API if available; otherwise container exporter (proposed) | 30–60 s | avg, max, p95 over 5 min | Proposed: <70% sustained; investigate >85% for 10 min. |
| O02 | Backend memory utilization | Memory used relative to configured limit. | MB and % | Gauge | service, instance | Render backend | Render service metrics/API or container exporter (proposed) | 30–60 s | max and p95 over 5 min | Proposed: <75%; warning >80%, critical >90% or OOM. Limit must be confirmed. |
| O03 | Database storage utilization | PostgreSQL storage used and growth. | GB and % | Gauge | database, plan | Render PostgreSQL | Provider metrics/API (proposed; availability plan-dependent) | 5 min | latest, growth/day | Proposed: warning >80%, critical >90% of actual quota. Quota unknown. |
| O04 | Network throughput/errors | Bytes and connection errors for web/API/DB dependencies. | bytes/s, errors/s | Counter/gauge | service, direction, status class | Render services / API | Provider network metrics; API connection errors from instrumented logs | 1 min | rate, 5-min sum | Establish baseline; proposed alert on sustained connection errors, not raw throughput alone. |
| O05 | API request rate | Completed HTTP requests per second. | requests/s | Counter | route template, method, status class | NestJS API | Add middleware/interceptor metrics (not currently emitted) | 15–60 s | rate and 5-min total | Baseline first; alert on sudden drops for synthetic/user traffic or saturation correlated with spikes. |
| O06 | API latency | Request duration distribution by route. | ms | Histogram | route template, method, status class | NestJS API | Middleware already measures duration but only logs per request; add histogram exporter | 15–60 s | p50/p95/p99 over 5 min | NFR-6: p95 <500 ms on warm instance, ≤10k events for list/detail; proposed alert above target for 10 min. |
| O07 | API error rate | 5xx and selected 4xx share. Separate client errors from server failures. | % | Ratio/counter | route template, status class | NestJS API | Derive from instrumented request metrics; log parsing only as interim method | 15–60 s | 5xx/request count over 5 min | Proposed warning >2%, critical >5% with minimum traffic floor; exclude expected validation 4xx from 5xx SLI. |
| O08 | API availability probe | Successful synthetic request to a lightweight readiness endpoint. | % / up-down | Availability | endpoint, region | Frontend/API ingress/backend | Add `/health/ready` and external synthetic probe (not present) | 1 min | success ratio over 5 min | Proposed: 100% target; alert after 3 consecutive failures from 2 probes if available. |
| O09 | Application exception count | Unhandled exceptions and error-filter outcomes. | exceptions/min | Counter | exception class, route template, deploy version | NestJS API | Add structured exception counter; current filters/logger provide partial logs | 1 min | rate and top classes over 5 min | Proposed: alert on new repeated unhandled exception or >baseline; threshold after baseline. |
| O10 | PostgreSQL availability / connections | Connectivity and active connections relative to provider limit. | up-down, connections, % | Gauge | database, connection state | Render PostgreSQL | Provider metrics/API plus backend connection error instrumentation | 1 min | max connections, availability rolling 5 min | Proposed: >80% connection limit warning; provider limit must be discovered. |
| O11 | PostgreSQL query latency | Time for DB operations by normalized operation class. | ms | Histogram | operation class, query type (bounded) | PostgreSQL / Prisma | Add Prisma query instrumentation or provider slow-query metrics (not configured) | 1 min | p95/p99 over 5 min | Baseline first; alert on sustained regression correlated with API latency. |
| O12 | Slow query count | Number of DB statements above a chosen duration. | queries/min | Counter | normalized operation class | PostgreSQL | Provider slow-query logs/Prisma instrumentation (not configured) | 1–5 min | count and top operations | Proposed initial slow threshold 500 ms; tune to NFR and query baseline; do not log parameter values. |
| O13 | Redis availability/command latency | Cache connectivity and command duration. | up-down, ms | Gauge/histogram | operation (`get`,`set`), status | Render Redis / CacheService | Provider metrics plus CacheService instrumentation (not configured) | 30–60 s | success rate, p95 over 5 min | Proposed: >99% command success; p95 <50 ms, confirm realistic baseline/provider behavior. |
| O14 | Recommendation cache hit ratio/latency | Cache hit share and end-to-end recommendation duration. | %, ms | Ratio/histogram | endpoint, hit/miss, result-count band | NestJS, Redis, PostgreSQL | Instrument `CacheService.getOrSet` and route timer (not currently emitted) | 1 min | hit/(hit+miss); p95 | NFR-7: warm repeated request <100 ms; hit-rate target not specified. |
| O15 | CI migration/deploy outcome | Pipeline success, duration, migration/deploy failures. | status, minutes | State/timer | workflow, job, branch, commit | GitHub Actions / Render deploy | GitHub Actions job status; currently implemented | Per run; alert event-driven | Per-run pass/fail, failed stage and duration. | All required checks must pass before production migration/deploy; duration baseline not defined. |

## 3. Metrics Collection Architecture

- **Infrastructure:** CPU/memory/network/service restarts and DB/cache capacity should come from Render metrics/API if available for the deployed plan. The repo configures no node agent or exporter. Do not assume metrics exist simply because a resource is hosted on Render.
- **Application:** `HttpLoggerMiddleware` already measures duration and status per response, but emits text logs rather than aggregates. Add request counters and histograms via Nest interceptor/middleware and an exporter. Use route templates, not raw IDs, to control cardinality.
- **Exceptions:** current Nest filters log exception details. Add counters by safe exception class/status and attach deployment/request correlation identifiers; sanitize sensitive values.
- **Database:** `DatabaseService` logs startup/connect/disconnect only. Collect DB availability, connections, storage and query latency using provider metrics where available. For query-level details, add Prisma instrumentation or provider slow-query logging without recording parameter values.
- **Redis:** current cache service performs `get`/`set` but emits no metrics. Add hit/miss, operation latency and error counters. A Redis ping is currently only a Docker health check in local/test contexts; it is not a production alert.
- **Logs:** current logger output is the only in-app operational telemetry. Render/GitHub may expose platform logs, but the repository does not configure retention, central search, alert queries, or redaction beyond limited debug body fields. Use allow-listed structured logs and redact Authorization/cookies/tokens/PII before shipping.
- **CI/CD:** GitHub Actions job states and logs are available for each workflow. A failure can be surfaced through GitHub notifications, but no explicit alert integration/on-call route is configured.
- **Tracing:** no instrumentation, collector or trace store exists. Add OpenTelemetry only if cross-component latency diagnosis warrants it; propagate trace/request IDs and avoid capturing sensitive payloads.
- **Queues/workers:** not present; queue depth, job duration and worker saturation metrics are not applicable.

## 4. Infrastructure Mapping

| Infrastructure component | Related metrics | Monitoring mechanism | Potential failure conditions | Operational importance |
|---|---|---|---|---|
| Render frontend | service status/restarts, memory/CPU if available, browser synthetic reachability | Provider metrics/logs; synthetic check proposed | Failed build/deploy, process crash, cold start, routing issue | User entry point; a frontend outage blocks UI access. |
| Render backend / NestJS | O01–O02, O04–O09, O15 | App instrumentation proposed; provider logs/metrics; workflow status | Crash, overload, elevated 5xx/latency, bad deploy | Central API for all product operations. |
| PostgreSQL 17 | O03, O10–O12 | Provider DB metrics proposed; application connection/query instrumentation | Unavailable DB, connection exhaustion, storage pressure, slow queries | Authoritative store; broad impact on auth and CRUD. |
| Redis Key Value | O13–O14 | Provider metrics and CacheService instrumentation proposed | Outage, memory pressure/eviction, latency, broad network exposure | Recommendation path currently depends on cache operations. |
| GitHub Actions | O15 | Native workflow/job outcomes (implemented) | Lint/test/migration/deploy failure, secrets missing | Release and migration control plane. |
| Google Maps JS API | Map load/client failures (proposed) | Browser telemetry/provider status; no server exporter | Provider outage, invalid key, quota, client network blocked | Optional location UX; event address fields remain separate application data. |
| Local Docker Compose | PostgreSQL/Redis healthchecks; container restart state | Docker health status (implemented locally) | Dependency unhealthy, local container restart, host disk exhaustion | Developer/test environment only; not production monitoring. |

## Part 2 — Alerting Model

## 5. Alerting Architecture

### Current

No alert manager, notification channel, on-call schedule, escalation policy, incident system, or production threshold configuration is defined in the repository. GitHub Actions marks failed jobs and can notify repository participants through GitHub's own notification settings; that is the only evidenced notification path. Docker health checks gate local startup but do not send alerts.

### Proposed

Metrics backend evaluates static and rate-of-change rules; provider/service alerts are used where app-level metrics are unavailable. Route critical notifications to a named owner/on-call destination (for example, email or chat integration chosen by the team); warnings to an operational queue; informational deployment events to release notifications. Define deduplication, grouping, mute windows, runbook links, and escalation owner. No specific notification vendor is selected.

## 6. Alert Threshold Configuration

All thresholds below are **proposed initial thresholds**, except SRS latency targets. Validate against Render plan capabilities and a representative baseline before enabling paging. “Min/max” are safety bounds where meaningful; for count/rate metrics, alert conditions define the meaningful bound instead of assuming an arbitrary fixed range.

| ID | Metric | Minimum acceptable | Maximum acceptable | Warning threshold | Critical threshold | Alert type / severity | Evaluation window | Notification | Component |
|---|---|---|---|---|---|---|---|---|---|
| A01 / O06 | API p95 list/detail latency | 0 ms | NFR-6 target 500 ms | >500 ms for 10 min under NFR conditions | >1,000 ms for 5 min or sustained user impact | Static; Warning/Critical | rolling 5–10 min; require traffic floor | Proposed: warning to ops, critical to on-call | Backend |
| A02 / O07 | API 5xx rate | 0% | 100% | >2% with ≥50 requests/5 min | >5% with ≥50 requests/5 min | Static ratio; Warning/Critical | 5 min | Proposed ops/on-call | Backend |
| A03 / O08 | API availability probe | 100% target | 100% | <99.5% over 15 min | 3 consecutive failures from 2 probes / 5 min | Availability; Warning/Critical | 5–15 min | Proposed on-call for critical | API ingress/backend |
| A04 / O01 | Backend CPU | 0% | 100% | >70% for 10 min | >85% for 10 min | Static; Warning/Critical | 5–10 min | Proposed ops/on-call | Backend |
| A05 / O02 | Backend memory | 0 MB | Actual service limit (unknown) | >80% of limit for 10 min | >90% of limit or any OOM/restart | Static; Warning/Critical | 5–10 min | Proposed ops/on-call | Backend |
| A06 / O10 | PostgreSQL availability | Available | Available | Intermittent connection failures >1% for 5 min | DB unavailable or connection errors sustained 2 min | Availability; Warning/Critical | 2–5 min | Proposed on-call | PostgreSQL |
| A07 / O10 | PostgreSQL connection usage | 0 | Provider limit (unknown) | >70% of limit for 10 min | >85% of limit for 5 min | Static saturation; Warning/Critical | 5–10 min | Proposed ops/on-call | PostgreSQL |
| A08 / O03 | PostgreSQL storage usage | 0 GB | Provider quota (unknown) | >80% of quota | >90% of quota | Static; Warning/Critical | 15 min | Proposed email/ops, critical on-call | PostgreSQL |
| A09 / O13 | Redis command failures | 0% | 100% | >1% failures for 5 min | >5% failures for 5 min or endpoint unavailable | Static ratio/availability; Warning/Critical | 5 min | Proposed ops; critical route owner | Redis/recommendation API |
| A10 / O15 | Production migration/deploy job | Successful | Successful | Any failed check blocks release (non-paging warning) | Failed production migration or deploy on main | Event-driven state; Warning/Critical | Per workflow run | GitHub notification today; proposed critical ops route | GitHub Actions, DB, Render |

NFR-7 gives a warm recommendation response target under 100 ms but does not specify a threshold window or sampling method. Add a companion alert only after O14 latency is instrumented and cache hit/miss state is measurable.

## 7. Alert Severity Classification

| Severity | Meaning | Operational consequence | Response expectation (proposed) |
|---|---|---|---|
| Informational | Deployment, recovery, capacity trend, or non-impacting state change. | No immediate user impact. | Review during routine operations; retain link to dashboard/runbook. |
| Warning | Degradation or approaching capacity; service remains usable. | Potential impact if trend continues. | Acknowledge during business hours/next operational review; investigate trend and mitigate before critical threshold. |
| Critical | Core service/dependency unavailable, sustained high 5xx, data risk, or production migration/deploy failure. | Significant user impact or release/data integrity risk. | Notify named on-call immediately; declare incident, assign incident lead, communicate status, restore service, then review. |

These response times are proposed; no support hours, on-call rotation, or incident SLA is currently defined.

## 8. Critical Alert Mitigation Plan

| Alert | Trigger | Possible causes | Components / impact | Immediate response | Investigation and recovery | Escalation | Prevention |
|---|---|---|---|---|---|---|---|
| A03 API availability down | Synthetic API check fails repeatedly. | Backend crash, bad deploy, ingress/DNS issue, DB startup failure. | API and all server-backed product functions unavailable. | Confirm from a second probe; inspect Render service state and latest deploy; notify service owner. | Check application logs and dependency status; rollback/redeploy known-good service if release-related; restore dependencies/configuration; verify probe and representative endpoint. | Critical owner/on-call; escalate to Render support if platform-side. | Add readiness/liveness, post-deploy smoke check, capacity/resource alerts. |
| A02 API 5xx spike | >5% for 5 min with traffic floor. | Unhandled exception, DB/Redis outage, incompatible release, resource exhaustion. | Backend; features return errors and users cannot complete requests. | Check whether issue is route-wide or dependency-correlated; halt new deploys. | Inspect error class/release/version and DB/cache metrics; mitigate dependency or roll back app; validate recovery via success rate and synthetic tests. | Critical owner; DB/cache owner if dependency failure. | Error dashboards, structured exception metrics, canary/smoke checks, safe rollback runbook. |
| A06 PostgreSQL unavailable | DB unreachable or sustained connection errors. | Provider outage, network/credential issue, restart, connection exhaustion. | Backend auth and persistent operations; broad outage. | Confirm provider DB status; avoid repeated destructive restarts; stop deploy/migration activity. | Check connection/config and provider events; restore connectivity; if data incident, follow backup/restore procedure (must be documented); verify reads/writes. | Critical application owner and database/provider support. | Confirm HA/backups/PITR and restore drills; monitor connections; use bounded timeouts. |
| A07 PostgreSQL saturation / A08 storage high | Connections >85% or storage >90%. | Traffic spike, slow query, connection leak, data growth, free-plan quota. | PostgreSQL and all dependent API requests; risk of rejected writes or DB full. | Reduce avoidable load and pause noncritical jobs/deploys; preserve DB access for diagnosis. | Identify top query/connection consumers; optimize or increase supported capacity; clean only approved data; confirm headroom and error recovery. | Critical if writes fail or storage near full; engage provider/account owner. | Capacity forecast, query metrics, indexes/pagination review, quota alerting and retention policy. |
| A09 Redis unavailable | Redis command failures >5% or endpoint unavailable. | Redis service/network outage, wrong host/port, access policy, memory pressure. | Recommendation endpoint currently may fail because cache operation errors propagate. | Confirm Redis service status; assess recommendation route errors separately from core DB paths. | Restore Redis or configuration; because graceful bypass is not implemented, use service restoration/redeploy; verify cache get/set and recommendations. | Feature owner; escalate provider if service-level. | Implement cache-optional fallback, timeouts, private networking, cache metrics. |
| A10 migration/deploy failed | Production migration or deployment job fails. | Schema drift, SQL error, missing secret, DB outage, invalid image/config, deploy hook failure. | Release blocked; partial migration may complicate recovery. | Stop subsequent deploys; preserve job logs; do not blindly rerun or roll back schema. | Determine whether migration completed/transactional; use reviewed forward fix; verify schema; deploy only after checks pass; smoke-test live service. | Release owner and DB owner; incident lead if production is affected. | Clean DB migration CI, expand/contract changes, backup validation, post-deploy smoke and rollback runbook. |
| A05 backend OOM/restart loop | Memory >90% or repeated OOM/restarts. | Memory leak, oversized responses, traffic spike, plan limit, dependency behavior. | Backend service; API unavailable or cold-starting. | Check deploy correlation and current service state; stop rollout if recent release. | Inspect memory trend/logs; rollback if release-related; restart only as temporary recovery; validate stable memory under load. | App owner; provider support for platform limit. | Memory profiling, response pagination, load/soak tests, resource sizing. |

The response steps are proposed procedures. The repository does not currently define an incident lead, on-call schedule, or automated rollback.

## 9. Monitoring Dashboards

These dashboards are recommendations; none is currently configured in the repository.

| Dashboard | Key panels |
|---|---|
| Overall system health | Frontend/API synthetic availability; request rate; 5xx rate; p95 latency; backend restarts; DB and Redis availability; active deployment/version; current alerts. |
| Application performance | Requests/s by route template; p50/p95/p99; status class; exceptions by type; backend CPU/memory; request size only as safe aggregate. |
| Infrastructure health | Render service status/restarts; CPU/memory if exposed; DB storage/connections; Redis memory/evictions/latency; network errors; deployment events. |
| Database performance | DB availability; connections vs limit; storage/growth; query latency; slow query count/top normalized operation; migration outcomes. |
| Background processing | Not applicable: no queue or worker is deployed. A future dashboard may be added if background processing is introduced. |
| Release health | GitHub Actions job status/duration; migration and deploy-hook outcomes; deployed commit/version; post-deploy smoke status (to be implemented). |

## 10. Recommendations and Observability Gaps

| Priority | Improvement | Operational benefit |
|---|---|---|
| P0 | Add readiness/liveness endpoint and external synthetic API check. | Detects failed service/dependency readiness rather than only container process state. |
| P0 | Add metrics export and store for request rate, latency, errors, resource saturation and DB/cache health. | Enables trends and threshold evaluation; today only request-level text logs exist. |
| P0 | Configure alert routing and name operational owners for DB/API/deploy incidents. | GitHub job notifications are not runtime on-call alerting. |
| P1 | Add structured redacted logs, request/trace correlation IDs and a durable log destination with defined retention. | Improves incident diagnosis; current debug mode logs headers/response bodies with limited sanitization. |
| P1 | Instrument Prisma query latency and Redis hit/miss/error/latency. | Identifies dependency bottlenecks and verifies NFR-7. |
| P1 | Add post-deployment smoke test and release dashboard; document rollback and migration recovery. | Detects hook-success/runtime-failure and provides controlled release recovery. |
| P1 | Confirm Render plan exposes needed CPU/memory/DB/Redis metrics; select provider-native or third-party monitoring only after access, cost and data residency review. | Avoids designing alerts against unavailable telemetry. |
| P2 | Define SLOs/error budgets and tune proposed thresholds from representative baselines. | Separates transient noise from actionable degradation. |
| P2 | Add dependency and capacity alerts for PostgreSQL storage/connections and Redis memory/evictions. | Prevents resource exhaustion surprises. |
| P3 | Introduce distributed tracing only if cross-component latency diagnosis needs it; no queue/worker observability is needed today. | Avoids unnecessary instrumentation and operational cost. |

## References

- [`backend/src/middlewares/logging.middleware.ts`](../backend/src/middlewares/logging.middleware.ts)
- [`backend/src/modules/database/database.service.ts`](../backend/src/modules/database/database.service.ts)
- [`docker-compose.yaml`](../docker-compose.yaml)
- [`render.yaml`](../render.yaml)
- [Backend workflow](../.github/workflows/backend.yml), [frontend workflow](../.github/workflows/frontend.yml)
- [`SRS.md`](SRS.md), especially NFR-6, NFR-7 and NFR-9
- [`ANALYTICS_MODEL.md`](ANALYTICS_MODEL.md) for product analytics; it is not runtime monitoring
