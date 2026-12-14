# Data Model and Data Lifecycle

This document describes the data architecture implemented in FourCast / Event Management System (EMS). It complements the [SRS](SRS.md), [UML models](UML.md), [Identity Management](IDENTITY_MANAGEMENT.md), [Concurrency Patterns](CONCURRENCY_PATTERNS.md), and [Technical Architecture Review](ARCHITECTURE_REVIEW.md).

## 1. Data Architecture Overview

### 1.1 Storage systems and external sources

| System | Role | Data held | Evidence and status |
|---|---|---|---|
| PostgreSQL 17 | Primary durable system of record. | Users, categories, events, attendance registrations, relational constraints and timestamps. | Implemented through Prisma and SQL migrations; Render Blueprint and Docker Compose declare PostgreSQL 17. |
| Redis | Distributed cache for computed event recommendations. | Derived recommendation lists keyed by event and user; entries expire and may be evicted. | Implemented through Nest cache-manager with Redis store; Render declares Redis key-value service; local Compose declares Redis 7. Redis is not the source of truth. |
| Browser localStorage | Client-side persistence. | Access token, refresh token, cached user/session data. | Implemented by frontend token storage and AuthContext; see security/retention caveat below. |
| Application/container logs | Operational output, not an application database. | HTTP request/response metadata and application/database errors; debug mode can log headers and bodies after sanitization. | NestJS logger/middleware exists; centralized log retention is not configured in the repository. |
| Prisma migration ledger | Database schema-operation metadata. | Applied migration identifiers and deployment timestamps. | Prisma `migrate deploy` creates/uses its internal `_prisma_migrations` table. It is not a fifth domain entity and is not modeled in `schema.prisma`. |
| Google Maps JavaScript API | External data/service source used by the browser. | Map tiles and location selection results; the app persists entered address and optional latitude/longitude in an event. | Frontend integration is described by SRS/UML and configuration. No Maps response archive or server-side geocoding store is evidenced. |

No separate analytics warehouse, event broker, streaming platform, document/object store, or search index was found. The product analytics events proposed in other architecture material are not currently collected by an identified analytics system.

### 1.2 Component interaction with storage

- The Next.js web client calls the NestJS REST API using JSON. API controllers delegate to feature services; repositories use the shared Prisma `DatabaseService` to read and write PostgreSQL.
- `DatabaseService` constructs Prisma with `DATABASE_URL` through `@prisma/adapter-pg`, connects at module initialization, disconnects at shutdown, and configures Prisma to omit `User.password` by default.
- The recommendation controller asks `CacheService.getOrSet` for a per-event/per-user result. On a cache miss it invokes the recommendation service, which reads event and attendance data from PostgreSQL through feature services, computes scores, and returns the result to Redis and the client.
- The frontend uses TanStack Query for in-memory request caching. Successful mutations invalidate relevant query keys. This cache is per client runtime and distinct from Redis.
- The browser loads Google Maps JavaScript API for map interactions. The event API persists only event fields supplied by the client; there is no evidence of a separate Google Maps response store.
- Docker Compose declares named PostgreSQL and Redis volumes for local execution. Production durability, backup schedule, point-in-time recovery, and restore process are not specified in the checked-in Render Blueprint.

### 1.3 Main data flows

1. **Registration:** client submits validated account fields → AuthController/AuthService → UserService/repository → bcrypt hash and PostgreSQL `users` row → JWT pair returned → client stores session values in localStorage.
2. **Event creation:** client obtains address/optional coordinates using map UI → submits event → backend validates fields and authenticated creator identity → checks optional category → Prisma inserts `events` row in PostgreSQL.
3. **Attendance registration:** client submits user/event identifiers → service checks referenced user and event → repository inserts an `Attendance` row. There is no composite uniqueness constraint preventing duplicate registrations.
4. **Event browsing:** service starts page and count queries concurrently → Prisma/PostgreSQL returns both → service combines them into a paginated response.
5. **Recommendation retrieval:** API checks Redis with key `similar_events:<eventId>:<userId>` → cache hit returns derived data; miss queries PostgreSQL for histories and candidate events, scores candidates, and writes result to Redis with a TTL.
6. **Event update:** backend updates PostgreSQL → frontend mutation invalidates relevant TanStack Query event-list and detail keys so active queries can refetch.

## 2. Entity Relationship Diagram

The Prisma schema and migrations define **four domain entities**, not five. The requirement for at least five cannot be satisfied accurately without changing the actual data model. The Prisma migration ledger is technical metadata, not a fifth business entity, so it is intentionally excluded from the ERD.

```mermaid
erDiagram
    USER ||--o{ CATEGORY : creates
    USER ||--o{ EVENT : organizes
    USER ||--o{ ATTENDANCE : registers
    CATEGORY o|--o{ EVENT : classifies
    EVENT ||--o{ ATTENDANCE : has

    USER {
        String id PK "UUID value"
        String firstName
        String lastName
        String email UK
        String password "nullable hash"
        DateTime createdAt
        DateTime updatedAt
    }
    CATEGORY {
        String id PK "UUID value"
        String name
        String description "nullable"
        DateTime createdAt
        DateTime updatedAt
        String createdById FK
    }
    EVENT {
        String id PK "UUID value"
        String title
        String description
        DateTime startDate
        DateTime endDate
        String location
        Float latitude "nullable"
        Float longitude "nullable"
        DateTime createdAt
        DateTime updatedAt
        String createdById FK
        String categoryId FK "nullable"
    }
    ATTENDANCE {
        String id PK "UUID value"
        String userId FK
        String eventId FK
        DateTime createdAt
        DateTime updatedAt
    }
```

`String` identifiers use `@default(uuid())`; PostgreSQL stores them as `TEXT`, not as the native PostgreSQL `UUID` type. `UK` is the unique index on `users.email`. Relation lines show cardinality: a user may own zero or more categories/events/attendance records; a category may be referenced by zero or more events, while an event has zero or one category; an event may have zero or more attendance records.

## 3. Entity Descriptions

| Entity / class | Classification | Purpose and responsibilities | Important attributes and data types | PK / FKs and relationships | Constraints and validation |
|---|---|---|---|---|---|
| `User` (`users`) | Core / personal | Represents an EMS account; owns categories and events and is associated with attendance records. | `id: String` UUID; `firstName`, `lastName`, `email: String`; `password: String?`; `createdAt`, `updatedAt: DateTime`. DB maps names/timestamps to snake_case. | PK `id`; referenced by `Category.createdById`, `Event.createdById`, and `Attendance.userId`. | Email has a unique index. Password is nullable and is hashed by bcrypt on password registration/update. Prisma omits password from normal queries by default; login explicitly loads it for comparison. User input passes Joi validation. No soft-delete field. |
| `Category` (`categories`) | Supporting / personal ownership metadata | Groups events into user-created classifications. | `id: String` UUID; `name: String`; `description: String?`; timestamps; `createdById: String`. | PK `id`; FK `createdById → User.id`; one user to many categories; category to zero-or-many events. | Owner FK indexed; owner deletion cascades. Category deletion is rejected by service if referenced and the DB FK uses `RESTRICT`. Name uniqueness is not declared. |
| `Event` (`events`) | Core / transactional business data | Stores the event description, schedule, address, optional map coordinates, organizer, and optional category. | `id: String` UUID; `title`, `description`, `location: String`; `startDate`, `endDate: DateTime`; `latitude`, `longitude: Float?`; `createdById: String`; `categoryId: String?`; timestamps. | PK `id`; FK `createdById → User.id`; nullable FK `categoryId → Category.id`; one event to zero-or-many attendance records. | Indexes on `createdById`, `categoryId`, `startDate`; organizer deletion cascades; category deletion is restricted while referenced. Joi schemas validate create/update/query payloads. Time ordering is validated by schema. Coordinates are optional; API DTO documents latitude −90..90 and longitude −180..180. No soft-delete or optimistic version field. |
| `Attendance` (`Attendance`) | Transactional association | Records a user's registration for an event and supports attendee lists and collaborative recommendations. | `id: String` UUID; `userId`, `eventId: String`; timestamps. SQL table name is case-sensitive `Attendance`; fields `userId` and `eventId` retain camelCase. | PK `id`; FK `userId → User.id`; FK `eventId → Event.id`; joins users and events. | Both FKs cascade on parent deletion. Create/update schemas validate IDs and service checks referenced records. There is no `UNIQUE(userId,eventId)` constraint or explicit index on either FK in the Prisma schema; duplicate attendance is therefore possible. |

### 3.1 Explicitly absent domain entities

The following are not modeled as database entities in the checked-in Prisma schema: roles/permissions, refresh-token sessions or revocation records, audit records, email-verification/reset tokens, analytics events, notification records, soft-delete/archive records, and a dedicated location/geocoding entity. Their absence is also consistent with the gaps documented in `IDENTITY_MANAGEMENT.md` and `SRS.md`.

## 4. Data Classification and Retention Policy

### 4.1 Existing retention behavior

The repository contains **no approved retention schedule or fixed retention periods** for personal, event, attendance, log, or backup data. Do not infer a legal retention period from the absence of a TTL. The concrete deletion behavior is relational cascade/restrict in PostgreSQL; cached entries are temporary and subject to TTL/LRU. A production backup or log retention period is not defined by repository configuration.

| Data category | Examples | Sensitivity classification | Storage location | Existing retention period / behavior | Retention justification | Archival or deletion strategy | Confirmed legal/compliance requirements |
|---|---|---|---|---|---|---|---|
| Personal / account data | Names, email, bcrypt password hash | Personal data; password hash is credential material | PostgreSQL `users`; session tokens also in browser localStorage | No time-based period defined. Account deletion removes the user row and cascades to owned/dependent data as configured. | Needed for account, authentication, ownership and profile features. | No archival flow. Account deletion is implemented through hard delete/cascades; backup copies' expiry behavior is unspecified. | None confirmed in repository. Privacy law applicability and retention limits need owner/legal confirmation. |
| Business / event data | Title, description, dates, address, coordinates, organizer/category IDs | User-generated data; location may be sensitive depending on event | PostgreSQL `events` | No time-based period defined. Organizer deletion cascades; event deletion cascades attendance. | Needed to publish, find, manage, and recommend events. | Hard delete through API and FK cascades; no archive/soft-delete mechanism found. | None confirmed in repository. |
| Transactional data | Attendance user/event association and timestamps | Personal data and participation history | PostgreSQL `Attendance` | No time-based period defined. Cascade on user or event deletion. | Needed for participant lists, attendance history and collaborative recommendations. | Hard delete via endpoint or parent cascade; no separate archive. | None confirmed in repository. |
| Supporting data | Category names/descriptions and creator ID | User-generated metadata | PostgreSQL `categories` | No time-based period defined. Owner deletion cascades; deletion is blocked while referenced by events. | Event organization and filtering. | Delete after referenced events are changed/deleted; cascade on owner deletion. | None confirmed in repository. |
| Operational data | HTTP request/response metadata, status, duration, exception details | Operational; may contain personal/credential data if redaction is incomplete | Container/application log output; destination depends on runtime platform | No retention duration or central sink is configured in repository. | Troubleshooting, reliability and security operations. | No application archival/deletion job evidenced. Define platform log retention and redact/minimize fields. | None confirmed in repository. |
| Analytical data | Product events/funnel events | **Not currently collected as a distinct data set**; proposed events could become personal/pseudonymous data | No analytics store identified | Not applicable; no implementation found. | Proposed product usage measurement only. | Before implementation, define purpose, minimization, access, expiry/deletion, and opt-out if applicable. | None confirmed in repository. |
| Temporary/cache data | Recommendation lists; frontend query cache | Derived user-linked data; lower durability, still potentially personal | Redis server cache; TanStack Query memory cache | Server cache has TTL configuration and Redis LRU eviction. Cache `getOrSet` default constant is 300000; exact unit interpretation should be verified for the installed cache-manager adapter. Client query data is in-memory with query-specific stale times. | Avoid repeated recommendation computation and requests. | TTL/eviction; no durable archive. Recommendation cache keys are not invalidated by event/attendance mutations in reviewed paths. | None confirmed in repository. |
| Secrets/session credentials | JWTs, DB URL, Redis config, Maps key, Swagger/deploy credentials | Highly sensitive credentials | Browser localStorage for client JWTs; environment variables and GitHub Secrets for service credentials | JWT expiry is configured (Render values: access 1d, refresh 7d); localStorage values are cleared on client logout/refresh failure. Server has no refresh-token revocation table. | Authentication and service integration. | Rotate secrets on exposure; client clears local tokens. No server-side token archive/revocation storage is present. | No specific standard is declared by the repository. |
| Schema-operation metadata | Prisma migration IDs and timestamps | Operational metadata | PostgreSQL Prisma `_prisma_migrations` table | Retained as migration history; no cleanup policy found. | Track which schema migrations have been applied. | Normally preserve for migration reconciliation; no app-level deletion workflow. | No specific requirement confirmed. |

### 4.2 Proposed retention policy (requires approval)

No retention durations are proposed here because the product owner, applicable jurisdiction, university policy, backup capabilities, and operational log destination are not specified. Before setting periods, decide and document: account deletion and backup expiry, event/attendance retention after event completion, log retention and redaction, cache TTL units and acceptable staleness, analytics purpose and expiry, and legal/privacy basis. Treat this as an open policy decision, not an implemented control.

## 5. Data Processing and Consistency

### 5.1 Consensus

**Relevance:** A distributed application may need independent nodes to agree on authoritative state or ordering. EMS currently has one configured PostgreSQL system of record and a Redis cache; the repository does not define multi-primary writes or a cluster consensus protocol.

**Actual implementation:** durable business state and relational constraints are delegated to PostgreSQL. Redis is a derived cache and must not decide whether an event, user, or attendance exists. No Raft/Paxos implementation, message broker, quorum setting, or distributed lock is present.

**Trade-offs:** this keeps the architecture simple and assigns transaction/constraint enforcement to PostgreSQL, but availability and scaling depend on the configured database service. Cache contents can be stale or evicted and are rebuilt on cache misses. If future deployment introduces multiple writable database regions or independent event processors, define conflict resolution and consistency requirements before adding a consensus mechanism.

### 5.2 Batching

**Relevance:** Grouping related records can reduce database round trips and support pagination or aggregate views.

**Actual implementation:** event and attendance pagination fetches records and count in parallel using `Promise.all`; recommendation logic retrieves attendance for a set of event IDs and loads up to ten similar users' histories in parallel. Prisma list filters use set-based database queries. No general batch job, queue consumer, bulk import service, or DataLoader layer is configured.

**Trade-offs:** parallel page/count queries reduce waiting time but are separate reads and may observe concurrent changes differently. Bounded recommendation fan-out reduces serial waiting but increases concurrent database load. A failure in one `Promise.all` branch fails the combined operation; there is no partial-result policy in those paths.

### 5.3 Streaming

**Relevance:** Streaming supports continuous ingestion, asynchronous processing, and event-driven downstream consumers.

**Actual implementation:** no Kafka, RabbitMQ, Redis Streams, CDC connector, WebSocket event stream, or streaming analytics pipeline was found. Requests are processed synchronously through REST endpoints; analytics streaming is not implemented.

**Trade-offs:** absence of a broker avoids operational complexity and delivery/replay semantics. It also means long-running work, cross-service notifications, and analytics ingestion cannot be decoupled through a durable event stream. Introduce streaming only for a defined requirement and specify delivery guarantees, idempotency, ordering, retention, and consumer recovery.

### 5.4 Consistency

**Relevance:** API results combine relational records, derived recommendations, and multiple client/server caches.

**Actual implementation and guarantees:**

- PostgreSQL foreign keys, unique email index, and on-delete rules enforce referential integrity and email uniqueness. Writes through Prisma are transactional per individual statement; multi-step service workflows are not generally wrapped in explicit transactions.
- User registration and event/category/attendance flows perform service-level checks before writes. A check followed by a write is not by itself an atomic invariant under concurrent requests. Duplicate attendance has no database unique constraint.
- Page results and total counts are fetched concurrently without a shared transaction/snapshot guarantee.
- Redis recommendation values are eventually refreshed through expiry/eviction; mutation-triggered invalidation was not found. The cache is not strongly consistent with PostgreSQL.
- TanStack Query invalidation refreshes matching queries in the current browser client after selected mutations. It does not notify other clients or invalidate the server recommendation cache.

**Trade-offs:** PostgreSQL constraints provide reliable local integrity, while Redis and frontend caching improve response time at the cost of bounded staleness. For invariants such as unique attendance, add database constraints and handle conflicts. For read snapshots, use a transaction/isolation level only where the requirement justifies the extra contention and implementation complexity.

## 6. Data Lifecycle

| Lifecycle stage | Implemented behavior | Gaps / notes |
|---|---|---|
| Create | Registration creates `User`; category/event endpoints create their records; attendance endpoint creates association records. Seed scripts create development/test data. | Attendance identity is currently accepted from request data; self-only authorization is documented as a gap. |
| Validate | Frontend uses Zod for forms; backend Joi schemas/ValidationPipe validate request payloads and UUID identifiers; services check referenced category, user and event existence. | Application pre-checks are not substitutes for database constraints in concurrent operations. No unique attendance constraint. |
| Store | Prisma maps TypeScript models to PostgreSQL tables; IDs are UUID strings; dates use timestamps; nullable values are defined in schema. | No separate archival store or backup policy in checked-in infrastructure. |
| Update | User, category, event, and attendance services update rows and Prisma `@updatedAt` changes update timestamps. | No version column/optimistic concurrency token; concurrent edits can overwrite fields according to last successful write semantics. |
| Retrieve | Repositories query PostgreSQL; filters/pagination are built in backend; recommendations read events/attendance and may be cached in Redis; TanStack Query caches API data in the client. | Multiple reads in a compound response may not share a snapshot; recommendation cache may be stale until TTL/eviction. |
| Archive | No application-level archive/soft-delete path was found. | Provider-level database backups are not specified by the repository; backups are not equivalent to a user-facing archive. |
| Delete | API supports deleting users, events, categories, and attendance. PostgreSQL cascades user/event dependents; category references are restricted. Browser logout clears local tokens. | No server token revocation; no defined backup expiry; hard deletion may remove attendance history. Deleting a user cascades to their events/categories/attendance. |

## 7. Risks and Recommendations

| Risk | Evidence / impact | Recommendation |
|---|---|---|
| Requirement asks for five entities while implementation has four. | Only `User`, `Category`, `Event`, and `Attendance` exist as domain models. | Keep documentation faithful. If a course rubric mandates five, obtain an explicit product/domain decision and implement a justified fifth entity with migration, API behavior, and tests. Do not count framework migration metadata as a domain entity. |
| Duplicate attendance records | No composite unique constraint on user/event pair; repeated requests can create duplicates. | Add `@@unique([userId, eventId])` and handle conflict as an idempotent/409 response according to product requirements. |
| Check-then-write races | Services check related records and then write in separate operations. | Rely on FKs for final referential integrity; use transactions for multi-write invariants and unique constraints for uniqueness. |
| Stale recommendation cache | Cache keys are event/user-specific but mutation invalidation was not found. | Define freshness tolerance; invalidate affected keys or keep a measured short TTL. Consider single-flight only if load data shows stampedes. |
| Page/count mismatch | Independent queries run concurrently outside a shared snapshot. | Accept and document eventual view or use a transaction/snapshot when strict pagination totals are required. |
| Missing attendance FK indexes | Schema declares no explicit `Attendance.userId` or `Attendance.eventId` indexes. | Review query plans and migration behavior; add indexes if workload warrants them, especially for recommendations and participant lists. |
| No archive/retention policy | No fixed periods, archive job, backup expiry or legal basis is confirmed. | Obtain owner/privacy approval and define retention separately for accounts, events, attendance, logs, backups and any future analytics. |
| Operational logs may contain sensitive data | Middleware can log headers and bodies at debug after sanitizer; log sink/retention is not defined here. | Verify sanitizer coverage for Authorization, cookies, password and personal fields; minimize body logging and configure bounded access/retention in runtime platform. |
| JWTs in localStorage and no server-side revocation | A copied token can remain usable until expiry; identity document records this gap. | Follow the session hardening roadmap: HttpOnly refresh cookie, rotation/revocation, and shorter access-token lifetime. |
| No fifth business entity | The actual schema is smaller than the academic minimum. | Treat as a domain-model gap; add a new entity only after defining a real responsibility and relationships. |

## 8. Source of Truth and References

- Prisma data model: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)
- SQL history: [`backend/prisma/migrations`](../backend/prisma/migrations/)
- Database connection and password omission: [`backend/src/modules/database/database.service.ts`](../backend/src/modules/database/database.service.ts)
- Feature data access: `backend/src/modules/{user,category,event,attendance}/`
- Cache: [`backend/src/modules/cache/cache.service.ts`](../backend/src/modules/cache/cache.service.ts), [`backend/src/modules/cache/cache.module.ts`](../backend/src/modules/cache/cache.module.ts)
- Local/production storage definitions: [`docker-compose.yaml`](../docker-compose.yaml), [`render.yaml`](../render.yaml)
- Client-side persistence and query caching: `frontend/src/lib/storage/`, `frontend/src/hooks/api/`
- Existing retention/security gaps: [`IDENTITY_MANAGEMENT.md`](IDENTITY_MANAGEMENT.md)
