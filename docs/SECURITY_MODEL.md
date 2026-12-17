# Security Architecture Assessment — FourCast EMS

This assessment is based on the checked-in backend and frontend source, Prisma schema/migrations, package manifests, Docker/Render definitions, CI workflows, and existing [Identity Management](IDENTITY_MANAGEMENT.md), [SRS](SRS.md), and [Data Model](DATA_MODEL.md) documents. It describes verified controls and observed gaps; recommendations are not represented as implemented protections.

## 1. Security Architecture Overview

### 1.1 Architecture and entry points

The system is a Next.js application (served by a Next.js server, running in the browser) communicating with a NestJS REST API. The API uses PostgreSQL through Prisma as its durable data store, Redis as the recommendation cache, and the container's local disk for uploaded event banners. Users have a role (`USER` or `ADMIN`); admin endpoints are under `/api/v1/admin`. The browser loads Google Maps JavaScript API for location selection. GitHub Actions applies migrations and invokes Render deployment hooks; both CI and the Docker builds install packages from the npm registry.

| Entry point | Exposure / protection evidenced |
|---|---|
| Frontend web service (Next.js server) | Browser entry point; `next start` in a Docker container on Render. Serves the app shell and bundles; no route handlers, server actions or middleware. `next.config.ts` sets no security headers. |
| REST API `/api/v1/*` | Network entry point. Login/register/refresh are public; most other routes use `AuthGuard` and bearer JWT. Inputs pass Joi-based validation pipes on relevant controllers. CORS is configured with wildcard origin and credentials enabled. |
| Admin API `/api/v1/admin/*` | `AuthGuard` + `AdminGuard`: stats, user list, role change, user deletion. Accounts listed in `ADMIN_EMAILS` are permanent owners. |
| Banner upload `POST /api/v1/event/banner` and static `/public/uploads/*` | Any authenticated user uploads an image (max 5 MB, signature-checked) to the container disk; files are then served without authentication. |
| Swagger UI and OpenAPI JSON | `/api/docs`, `/api/docs/json`, `/api-docs`, `/api-docs/json` related mounts; `express-basic-auth` is configured for `/api-docs` and `/api-docs/json`. Confirm effective path coverage because configured and mounted paths differ. |
| Browser localStorage | Stores access token, refresh token, and user/session data. Any script executing in origin can potentially read these values. |
| PostgreSQL | Private data boundary: account identifiers/password hashes, user-created events/categories, attendance links. Access is through `DATABASE_URL` and Prisma. |
| Redis | Internal service/cache boundary. Render Blueprint currently permits `0.0.0.0/0`; verify network/auth/TLS properties in the provider configuration. |
| GitHub Actions secrets and Render deploy hooks | Release control-plane entry point. Workflow secrets include database URL and deployment hooks. |
| npm registry | Build-time supply chain for backend and frontend (`npm ci` in CI and Docker builds). |
| Google Maps JavaScript API | External browser-side script/service. Public client key is configured at frontend build. Do not treat a browser key as secret; restrict it by origin/API and quotas. |

### 1.2 Trust boundaries

1. **Untrusted browser/user → API:** all request parameters, JSON bodies, IDs and bearer tokens cross this boundary. Validation and authentication are applied in backend paths; authorization is uneven.
2. **API → PostgreSQL:** backend service credentials cross into the database boundary. Prisma parameterizes standard data access, and database constraints enforce selected invariants.
3. **API → Redis:** cache operations cross a service boundary. Cached recommendations are derived data, but cache availability currently affects the recommendation endpoint.
4. **Browser → Google Maps:** browser loads third-party JavaScript and sends location-related requests to Google. Provider scripts execute in the browser security context; this dependency needs key restrictions and CSP review.
5. **Repository/CI → production:** code changes, GitHub Actions permissions/secrets, migrations, and Render deploy hooks form a privileged release boundary.
6. **Public static files:** uploaded banners are written by authenticated users and read by anyone with the URL.
7. **Build-time supply chain:** npm packages enter the backend and frontend images during the build.
8. **Runtime → logs:** request metadata and debug details are emitted to application logs; those logs may contain identifiers or sensitive request material if redaction is incomplete.

### 1.3 Data flow diagram (DFD)

The threat model follows the STRIDE-per-element method: the system is decomposed into a data flow diagram with **external entities (E)**, **processes (P)**, **data stores (D)** and **data flows**, grouped by **trust boundaries (TB)**. STRIDE is then applied to each element according to the applicability matrix in §3.1, and every threat is owned by exactly one element.

```mermaid
flowchart LR
    E1(["E1 User"])
    E3(["E3 GitHub Actions CI/CD"])
    E4(["E4 npm registry"])

    subgraph TB1["TB1 · User device / browser origin"]
        P1["P1 Next.js client app<br/>React UI + Axios"]
        D1[("D1 Browser localStorage<br/>access token, refresh token, user data")]
    end

    subgraph TB5["TB5 · Frontend service (Render)"]
        P4["P4 Next.js server<br/>app shell and bundles"]
    end

    subgraph TB4["TB4 · Third party"]
        E2(["E2 Google Maps JavaScript API"])
    end

    subgraph TB2["TB2 · API service (Render)"]
        P2["P2 NestJS REST API<br/>validation, AuthGuard, AdminGuard, services, TokenService"]
        P3["P3 Swagger UI / OpenAPI JSON"]
        D4[("D4 Runtime logs (stdout)")]
        D5[("D5 Runtime secrets and config<br/>JWT_SECRET_KEY, DB URL, ADMIN_EMAILS")]
        D6[("D6 Banner uploads<br/>container disk, public/uploads")]
    end

    subgraph TB3["TB3 · Data tier"]
        D2[("D2 PostgreSQL")]
        D3[("D3 Redis cache")]
    end

    E1 <-->|"REL-01 input / screens"| P1
    P1 <-->|"REL-03 read / write tokens"| D1
    P1 <-->|"REL-02 HTTPS REST/JSON + Bearer JWT"| P2
    P1 <-->|"REL-08 HTTPS script and API calls"| E2
    E1 -->|"REL-11 GET docs"| P3
    P2 <-->|"REL-05 Prisma / PostgreSQL protocol"| D2
    P2 <-->|"REL-06 Redis commands"| D3
    P2 -->|"REL-07 log lines"| D4
    D5 -->|"REL-12 env read at start-up"| P2
    E3 -->|"REL-09 prisma migrate deploy"| D2
    E3 -->|"REL-10 HTTPS deploy hook"| P2
    P1 <-->|"REL-14 HTTPS pages and bundles"| P4
    P2 <-->|"REL-15 write file / serve /public/uploads"| D6
    E4 -->|"REL-16 packages at build"| P2
    E4 -->|"REL-17 packages at build"| P4
```

Calls between NestJS controllers, guards, services, `TokenService` and bcrypt (REL-04, REL-13) happen **inside process P2**. In a DFD they are not data flows, so they are not threat targets by themselves; they are shown only in the sequence diagrams below for traceability.

| Element | Type | What it is | Trust boundary |
|---|---|---|---|
| E1 User | External entity | Person using the browser; untrusted input source. | Outside TB1 |
| E2 Google Maps JavaScript API | External entity | Third-party script and service loaded by the browser. | TB4 |
| E3 GitHub Actions CI/CD | External entity | Release automation holding migration and deploy secrets. | CI → production |
| E4 npm registry | External entity | Source of third-party packages installed at build time. | Supply chain |
| P1 Next.js client app | Process | React UI, Axios interceptors, token handling. | TB1 |
| P2 NestJS REST API | Process | Auth, validation, authorization (incl. admin role), business logic, uploads, recommendations. | TB2 |
| P3 Swagger UI / OpenAPI | Process | API documentation endpoints. | TB2 |
| P4 Next.js server | Process | Serves the application shell and JavaScript bundles. | TB5 |
| D1 Browser localStorage | Data store | Access token, refresh token, user/session data readable by any script in the origin. | TB1 |
| D2 PostgreSQL | Data store | Accounts, password hashes, events, categories, attendance. | TB3 |
| D3 Redis | Data store | Recommendation cache. | TB3 |
| D4 Runtime logs | Data store | stdout logs, may contain request metadata and in debug mode headers/bodies. | TB2 |
| D5 Runtime secrets and config | Data store | Environment variables, JWT signing secret, DB URL, `ADMIN_EMAILS`. | TB2 |
| D6 Banner upload storage | Data store | Uploaded images on the API container disk, served publicly at `/public/uploads/*`. | TB2 |

### 1.4 Data flows and communication types

The flows below distinguish network communication from local browser storage and from calls inside one process. “Async I/O” means the caller awaits a network operation; it does **not** mean the system uses a queue or background event stream. REL-04 and REL-13 are in-process calls kept in the table for the sequence diagrams only. Flow IDs are used in the sequence diagrams; threats are assigned to DFD elements in §3.

| Link ID | Source → destination | Relationship type and protocol/mechanism | Data or operation | Trust boundary and security relevance |
|---|---|---|---|---|
| REL-01 | User → Next.js browser UI | Local human-to-application interaction; no network protocol at this edge. | Credentials, form fields, search and user actions. | Untrusted input enters the client; client validation is not a security boundary. |
| REL-02 | Browser/Axios ↔ NestJS REST API | REST/JSON network request/response. Production access is expected over HTTPS at the hosting edge; TLS termination is not configured in the repository. The client attaches a bearer JWT to protected requests. | Login/register/refresh payloads, resource requests, JWTs and API responses. | Browser/API trust boundary. The API must validate and authorize every request regardless of client behavior. |
| REL-03 | Browser application ↔ `localStorage` | Same-origin Web Storage API; synchronous local read/write, with no server-side session store. | Access token, refresh token and user/session data. | Browser-origin boundary. Any script running in the origin can potentially read stored tokens. |
| REL-04 | NestJS controllers/guards ↔ feature/auth services and TokenService | In-process dependency-injection and method calls; asynchronous methods are awaited, with no network hop. | Validated DTOs, authenticated principal, resource operations and token claims. | Inside the API process, but this is where object-level authorization must be enforced; several ownership checks are absent. |
| REL-05 | Backend services/repositories ↔ PostgreSQL | Prisma with `@prisma/adapter-pg` and PostgreSQL protocol over a database connection; asynchronous request/response I/O. Provider TLS details are not confirmed in the repository. | Account, event, category and attendance reads/writes; CI migrations use a separate privileged path (REL-09). | API/database trust boundary. SQL values in reviewed paths use Prisma delegates; DB constraints provide only the invariants actually declared. |
| REL-06 | RecommendationController/CacheService ↔ Redis | Cache-manager Redis commands over a network connection; asynchronous I/O awaited in the API request. No queue or fire-and-forget message is used. | Per-event/per-user recommendation cache keys and derived results. | API/cache trust boundary. Render configuration allows `0.0.0.0/0`; provider ACL/TLS/private networking are unverified. |
| REL-07 | API middleware/logger → process stdout/runtime logs | In-process logger calls; response logging is triggered by the HTTP `finish` callback and emitted one-way to stdout. A durable central sink is not defined in the repository. | Request metadata; in debug mode headers, body and response body. | Runtime/log boundary. Debug output can expose credentials or personal data because header/response redaction is incomplete. |
| REL-08 | Browser → Google Maps JavaScript API | Third-party script and JavaScript API calls over HTTPS; asynchronous browser callbacks. | Map tiles and location selection results, including address/coordinates handled by the client. | Browser/third-party trust boundary. The browser key is public; restrict it by origin/API and quota. |
| REL-09 | GitHub Actions migration job → production PostgreSQL | CI control-plane network connection using Prisma CLI/PostgreSQL protocol and `RENDER_DATABASE_URL`; runs on a push to `main` after required jobs. | Privileged schema migration commands. | CI/production boundary. Workflow permissions and secret scope can affect production data. |
| REL-10 | GitHub Actions deploy job → Render deploy hook | HTTPS `POST` request/response using a secret deploy-hook URL after workflow dependencies succeed; the request triggers the deployment. | Frontend or backend deployment trigger. | CI/production control-plane boundary. A leaked hook can trigger an unauthorized deployment. |
| REL-11 | Browser/user ↔ Swagger UI/OpenAPI routes | Production `GET` requests to `/api/docs` and `/api/docs/json` (HTTPS at provider edge is not verified here); Basic Auth middleware is configured on `/api-docs` paths instead. | API schema and endpoint metadata. | Public-client/API-docs boundary. The configured and registered paths differ, so protection is not established by source. |
| REL-12 | Render environment/configuration → API TokenService | Deployment-time secret provisioning followed by in-process environment/config reads; no runtime network call to a secret manager is shown. | Shared `JWT_SECRET_KEY` used to sign and verify access/refresh JWTs. | Deployment/runtime secret boundary; repository does not evidence managed-vault rotation or split keys. |
| REL-13 | AuthService → bcrypt library | In-process password hashing/comparison; CPU work, no network transport. Calls are awaited. | Submitted password and stored bcrypt hash. | Within API process; repeated public auth requests can consume CPU because no rate limit was found. |
| REL-14 | Browser ↔ Next.js server | HTTPS `GET` of HTML, JavaScript and static assets. | Application code and public config (`NEXT_PUBLIC_*`). | Browser/frontend-service boundary; no HSTS or framing protection is sent. |
| REL-15 | API ↔ banner storage; browser → `/public/uploads/*` | `fs.writeFile` on the container disk; files served by Express static middleware without authentication. | Uploaded images (with any embedded metadata). | Authenticated write, public read; disk space is shared with the API. |
| REL-16 | npm registry → backend build | `npm ci` in CI and in the backend Docker build. | Third-party packages. | Supply-chain boundary. |
| REL-17 | npm registry → frontend build | `npm ci` in CI and in the frontend Docker build. | Third-party packages, embedded in the public bundle. | Supply-chain boundary. |

### 1.5 Authentication, authorization, sensitive data

**Authentication implemented:** bcrypt password hashing; login verifies hash using `bcrypt.compare`; JWT access and refresh tokens carry a `type` claim and expiry; `AuthGuard` verifies access token and loads the current user from PostgreSQL; refresh validates refresh token then issues a new access token. Render config sets access expiry to `1d` and refresh expiry to `7d`. Both token types use the same `JWT_SECRET_KEY`. Refresh tokens are not rotated or stored server-side.

**Refresh behavior gap:** `TokenService` converts signature, expiry, and token-type verification failures into HTTP 400, while the Axios interceptor retries only HTTP 401. Consequently, an expired or invalid access token does not currently trigger transparent refresh; the client can retain the unusable tokens until the user signs in again. A missing bearer token can produce 401 and reach the refresh path.

**Authorization implemented:** authentication guard on protected controllers; event creation takes `createdById` from the authenticated user; user self-service endpoints derive the target user from token. A role model exists: `UserRole` is `USER` or `ADMIN`, `AdminGuard` protects `/admin/*`, and e-mails in `ADMIN_EMAILS` are permanent owners. Roles are not used for ordinary resources: ownership checks are absent for event/category/attendance mutations, attendance creation accepts a user ID from request data, and attendance lists of any user are readable by any authenticated user. `PATCH /user/me` changes e-mail and password without the current password.

**Sensitive data:** account names/email (also returned as event organizer data); bcrypt hashes; user roles; uploaded images and their metadata; access/refresh tokens; event content and location/coordinates; attendance participation history; DB URL/JWT/Swagger credentials/deploy hooks; logs containing IP, user agent, request headers or bodies.

**Security-critical components:** AuthService/TokenService/AuthGuard, UserService/Prisma password omission, validation schemas, ownership-sensitive controllers/services, logging middleware, CORS/Swagger setup, PostgreSQL and Redis network access, environment/CI secrets, and frontend token storage/Axios interceptors.

## 2. Security Flow Identification

### SF-1 — Account authentication and token refresh

- **Components:** User, browser UI, Axios client, AuthController, validation pipe, AuthService, UserService/Repository, PostgreSQL, bcrypt, TokenService/JWT.
- **Data transferred:** email/password on login or registration; bcrypt hash stored in DB; access/refresh JWTs returned to and stored in localStorage; refresh token later sent to `/auth/refresh`.
- **Authentication:** login/register are public; subsequent protected requests use bearer access JWT; refresh endpoint verifies refresh-token type/signature/expiry and confirms user still exists.
- **Authorization:** authentication is required for protected endpoints; roles are checked only on `/admin/*`. Resource ownership is not consistently enforced, and credential changes do not require the current password.
- **Trust boundaries:** browser to public API; API to PostgreSQL; browser storage to same-origin scripts.
- **External dependencies:** PostgreSQL, JWT signing secret, bcrypt runtime, browser storage/network.
- **Attack surface:** credential brute force, token theft/replay, credential stuffing, account enumeration, malformed JWTs, refresh abuse, XSS access to localStorage, sensitive auth logging, weak/compromised secret.
- **Relevant component links:** REL-01, REL-02, REL-03, REL-04, REL-05, REL-07, REL-12, REL-13. Threats for this flow are listed per DFD element in §3.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Next.js browser client (P1)
    participant LS as Browser localStorage (D1)
    participant API as AuthController / ValidationPipe
    participant G as AuthGuard
    participant C as Protected controller
    participant AS as AuthService
    participant US as UserService
    participant DB as PostgreSQL (D2)
    participant JWT as TokenService
    U->>FE: REL-01 submit email and password
    FE->>API: REL-02 HTTPS REST/JSON login or register
    API->>API: REL-04 validate body with Joi schema
    API->>AS: REL-04 login/register method call
    AS->>DB: REL-05 Prisma user lookup/create
    DB-->>AS: User record
    AS->>AS: REL-13 bcrypt.compare on login
    AS->>JWT: REL-04 sign access and refresh JWTs
    JWT-->>AS: Token pair
    AS-->>API: REL-04 user without password + tokens
    API-->>FE: REL-02 JSON response
    FE->>LS: REL-03 write access and refresh tokens
    FE->>LS: REL-03 read access token
    LS-->>FE: access token
    FE->>API: REL-02 protected request with Bearer access token
    API->>G: REL-04 run AuthGuard
    alt Access JWT is valid
        G->>AS: REL-04 validateAccessToken
        AS->>JWT: REL-04 verify signature, expiry, token type
        JWT-->>AS: Claims
        AS->>DB: REL-05 load current user by userId
        DB-->>AS: User or not found
        AS-->>G: REL-04 authenticated user
        G->>C: REL-04 pass request with req.user
        C-->>FE: REL-02 authorized response
    else Bearer token is missing
        G-->>FE: REL-02 HTTP 401 Unauthorized
        FE->>LS: REL-03 read refresh token
        LS-->>FE: refresh token
        FE->>API: REL-02 POST /auth/refresh with refresh token
        API->>AS: REL-04 refreshToken method call
        AS->>JWT: REL-04 verify refresh token and type
        AS->>US: REL-04 load user from refresh-token subject
        US->>DB: REL-05 Prisma user lookup
        DB-->>US: User record or not found
        US-->>AS: User entity or error
        AS->>JWT: REL-04 issue new token pair and return access token
        AS-->>API: REL-04 access-token result
        API-->>FE: REL-02 new access token or error
        FE->>LS: REL-03 write new access token
        FE->>API: REL-02 retry original request once
    else Access JWT is expired or invalid
        G->>AS: REL-04 validateAccessToken
        AS->>JWT: REL-04 verify signature, expiry, token type
        JWT-->>AS: BadRequestException
        AS-->>G: REL-04 propagate verification error
        G-->>FE: REL-02 HTTP 400 Invalid token, client does not refresh
    end
```

### SF-2 — Authenticated event/attendance mutation

- **Components:** browser form/Axios, AuthGuard, controller validation, feature service, User/Event/Category service, repository/Prisma, PostgreSQL.
- **Data transferred:** bearer access token; event/category content and owner IDs; attendance `userId`/`eventId`; responses with resource data.
- **Authentication:** AuthGuard verifies access token and loads user.
- **Authorization:** event creation derives organizer from token; ownership checks are not implemented consistently for update/delete; attendance endpoint accepts a body-supplied user ID and has no self-only check; no RBAC exists.
- **Trust boundaries:** user/browser to API; service to DB; one authenticated account to another account's resources.
- **External dependencies:** PostgreSQL, JWT secret, API network, optional category lookup.
- **Attack surface:** IDOR/BOLA, mass assignment/unauthorized fields, cross-account attendance, duplicate registration, invalid input, race conditions, SQL/data integrity attacks.
- **Relevant component links:** REL-01, REL-02, REL-04, REL-05, REL-07.

```mermaid
sequenceDiagram
    autonumber
    actor U as Authenticated user
    participant FE as Browser form / Axios (P1)
    participant LS as Browser localStorage (D1)
    participant API as NestJS request pipeline
    participant G as AuthGuard
    participant AS as AuthService
    participant TS as TokenService
    participant US as UserService
    participant C as Event or Attendance Controller
    participant V as Joi ValidationPipe
    participant S as Feature Service
    participant R as Repository / Prisma
    participant DB as PostgreSQL
    U->>FE: REL-01 submit event or attendance mutation
    FE->>LS: REL-03 read access token
    LS-->>FE: access token
    FE->>API: REL-02 HTTPS REST request with Bearer access token
    API->>G: REL-04 execute guard before controller
    G->>AS: REL-04 validate access token
    AS->>TS: REL-04 verify signature, expiry and token type
    TS-->>AS: Claims or verification error
    AS->>US: REL-04 find current user by token subject
    US->>DB: REL-05 Prisma user lookup
    DB-->>US: User record
    US-->>AS: User entity
    AS-->>G: REL-04 authenticated user
    G->>API: REL-04 attach req.user
    API->>C: REL-04 dispatch authorized request
    C->>V: REL-04 validate DTO, UUIDs and field rules
    V-->>C: REL-04 validated data or 4xx
    C->>S: REL-04 execute business operation
    opt Event creation
        C->>S: REL-04 set createdById from req.user.id
    end
    opt Optional category / attendance relations
        S->>R: REL-04 request referenced-record check
        R->>DB: REL-05 Prisma existence query
        DB-->>R: Exists or not found
        R-->>S: REL-04 check result
    end
    S->>R: REL-04 create/update/delete call
    R->>DB: REL-05 Prisma query
    DB-->>R: Row or constraint error
    R-->>S: REL-04 result
    S-->>C: REL-04 resource result
    C-->>FE: REL-02 JSON response
```

### SF-3 — Recommendation cache and data retrieval

This flow is included because the API combines per-user data, a network cache, and database reads; it also exposes an important dependency and privacy boundary.

- **Components:** browser, AuthGuard, RecommendationController, CacheService/Redis, RecommendationService, Event/Attendance services, Prisma/PostgreSQL.
- **Data transferred:** event ID, authenticated user ID, derived candidate events/scores; cache key contains event and user IDs.
- **Authentication/authorization:** authenticated user required; key is scoped to authenticated user ID in controller.
- **Trust boundaries:** browser/API, API/Redis, API/PostgreSQL; cached derived data returned to user.
- **External dependencies:** Redis and PostgreSQL.
- **Attack surface:** cache key/data exposure, stale cross-user cache bugs if key construction changes, cache outage, cache stampede, resource exhaustion through repeated recommendation requests.
- **Relevant component links:** REL-01, REL-02, REL-04, REL-05, REL-06, REL-07.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Browser (P1)
    participant LS as Browser localStorage (D1)
    participant API as NestJS request pipeline
    participant G as AuthGuard
    participant AS as AuthService
    participant TS as TokenService
    participant US as UserService
    participant C as RecommendationController
    participant CS as CacheService
    participant R as Redis (D3)
    participant S as RecommendationService
    participant DB as PostgreSQL (D2) via feature services
    FE->>LS: REL-03 read access token
    LS-->>FE: access token
    FE->>API: REL-02 GET recommendations?eventId=X + Bearer JWT
    API->>G: REL-04 execute AuthGuard
    G->>AS: REL-04 validate access token
    AS->>TS: REL-04 verify signature and token type
    TS-->>AS: Claims
    AS->>US: REL-04 load authenticated user
    US->>DB: REL-05 Prisma user lookup
    DB-->>US: User record
    US-->>AS: User entity
    AS-->>G: REL-04 authenticated user U
    G->>C: REL-04 dispatch request with req.user
    C->>CS: REL-04 getOrSet(key, callback)
    CS->>R: REL-06 get(similar_events:X:U)
    alt Cache hit
        R-->>CS: REL-06 cached recommendations
        CS-->>C: REL-04 cached result
    else Cache miss
        CS->>S: REL-04 invoke recommendation callback for X and U
        S->>DB: REL-05 read event and attendance histories/candidates
        DB-->>S: Source records
        S-->>CS: REL-04 scored recommendation list
        CS->>R: REL-06 set(key, result, TTL)
        R-->>CS: REL-06 stored
        CS-->>C: REL-04 computed result
    end
    C-->>FE: REL-02 JSON recommendation response
```

### SF-4 — Swagger/OpenAPI documentation access

- **Components:** browser/user, NestJS HTTP adapter, configured `express-basic-auth` middleware, Swagger UI route, and OpenAPI JSON handler.
- **Data transferred:** HTTP `GET` for the documentation UI/specification and, when prompted, Basic Auth credentials.
- **Authentication:** Basic Auth is configured for `/api-docs` and `/api-docs/json`, while the UI and JSON handler are registered at `/api/docs` and `/api/docs/json`. Effective protection of the registered paths must be verified at runtime.
- **Authorization:** no user role or bearer token is required by the docs setup shown in the repository; the intended gate is Basic Auth.
- **Trust boundaries:** public browser to API documentation routes and Express route middleware.
- **External dependencies:** none beyond the deployed API endpoint and browser.
- **Attack surface:** unauthorized access to API schemas and endpoint metadata if the path mismatch leaves the routes unprotected. This aids reconnaissance but does not by itself bypass endpoint authorization.
- **Relevant component links:** REL-11.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Browser
    participant API as NestJS HTTP adapter
    participant Auth as Basic Auth middleware at /api-docs paths
    participant Docs as Swagger UI and JSON routes at /api/docs paths
    U->>FE: Open API documentation
    FE->>API: GET /api/docs or /api/docs/json over HTTPS
    API->>Docs: Dispatch to registered Swagger UI or JSON handler
    Note over Auth,Docs: Middleware and registered route prefixes differ. Runtime protection is unverified.
    Docs-->>FE: Swagger UI or OpenAPI document response
```

### SF-5 — Release pipeline (migration and deployment)

- **Components:** maintainer, GitHub Actions, GitHub Secrets, production PostgreSQL, Render deploy hooks.
- **Data transferred:** `RENDER_DATABASE_URL`, Prisma migration commands, deploy-hook URLs.
- **Authentication:** possession of the secret database URL and secret deploy-hook URL; the workflow runs on push to `main` after lint, build, unit, integration and migration-check jobs succeed. No manual approval gate was identified.
- **Authorization:** whoever can change workflow files or read repository secrets can reach production.
- **Trust boundaries:** repository/CI to production database and hosting control plane.
- **External dependencies:** GitHub Actions, third-party actions, Render.
- **Attack surface:** leaked or over-scoped secrets, malicious or unpinned third-party action, workflow change by a compromised contributor account.
- **Relevant component links:** REL-09, REL-10, REL-16, REL-17.

```mermaid
sequenceDiagram
    autonumber
    actor M as Maintainer
    participant GH as GitHub Actions (E3)
    participant DB as PostgreSQL (D2)
    participant RD as Render deploy hook
    M->>GH: push to main
    GH->>GH: lint, build, tests, migrations check
    GH->>DB: REL-09 prisma migrate deploy using RENDER_DATABASE_URL
    DB-->>GH: migration result
    GH->>RD: REL-10 HTTPS POST deploy hook
    RD-->>GH: deployment accepted
```

### SF-6 — Banner upload and public file access

- **Components:** browser, `BannerController`, `BannerService`, container disk (D6), Express static middleware.
- **Data transferred:** multipart image (max 5 MB); returned public URL; later anonymous `GET` of the file.
- **Authentication:** upload requires a bearer token; reading a file requires nothing.
- **Authorization:** any authenticated user may upload; files are not linked to an owner or event until `bannerUrl` is saved.
- **Trust boundaries:** browser to API; API to local disk; public read of stored files.
- **Attack surface:** disk exhaustion, metadata disclosure, orphaned files, loss of files on redeploy.
- **Relevant component links:** REL-02, REL-15.

```mermaid
sequenceDiagram
    autonumber
    actor U as Authenticated user
    participant FE as Browser (P1)
    participant API as BannerController / BannerService (P2)
    participant FS as Container disk (D6)
    actor V as Any viewer
    U->>FE: choose image
    FE->>API: REL-02 POST /event/banner multipart + Bearer JWT
    API->>API: check size and file signature
    API->>FS: REL-15 write public/uploads/uuid.ext
    API-->>FE: REL-02 public URL
    FE->>API: REL-02 PATCH event with bannerUrl
    V->>API: REL-15 GET /public/uploads/uuid.ext (no auth)
    API->>FS: read file
    API-->>V: image bytes
```

## 3. STRIDE Threat Modeling

### 3.1 Method: STRIDE per element

STRIDE is applied to DFD elements (§1.3), not to pairs of components. A category is analysed only where it applies to the element type:

| Element type | S | T | R | I | D | E |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| External entity (E) | x |  | x |  |  |  |
| Process (P) | x | x | x | x | x | x |
| Data store (D) |  | x | x* | x | x |  |
| Data flow crossing a trust boundary (REL) |  | x |  | x | x |  |

\* Repudiation is analysed for data stores that hold logs or audit data (D4).

Rules used below:

1. Every threat has exactly one **owner element** — the element where the control must be implemented.
2. A root cause is recorded once. Other elements it affects reference the owner (`→ T-xx`) in the coverage matrix (§3.3) instead of repeating the threat.
3. The STRIDE category must be applicable to the owner's type. A follow-on effect is written in the impact column, not as a second category.
4. Threat IDs are `T-01…T-42`; the STRIDE category is a separate column, so the ID prefix does not imply a category.

### 3.2 Risk scoring

Likelihood (L) and impact (I) each take exactly one value from 1 to 3. Risk score = L × I; the rating follows only from the score.

| Value | Likelihood | Impact |
|:-:|---|---|
| 1 Low | Needs capabilities beyond an ordinary user (leaked secret, provider or insider access) or a future code change. | Metadata only, or quality degradation with no personal data or account affected. |
| 2 Medium | Needs a precondition the attacker does not fully control (XSS sink, stolen token, debug mode, data growth). | One account, limited personal data, part of the data or a partial outage. |
| 3 High | Any anonymous or ordinary authenticated user can do it today with standard tools. | Many accounts or all data, account takeover, production control or permanent loss. |

| L \ I | 1 Low | 2 Medium | 3 High |
|---|:-:|:-:|:-:|
| **3 High** | 3 Medium | 6 High | 9 Critical |
| **2 Medium** | 2 Low | 4 Medium | 6 High |
| **1 Low** | 1 Low | 2 Low | 3 Medium |

Ratings: 9 = Critical, 6 = High, 3–4 = Medium, 1–2 = Low. Latent threats (T-38, T-40) are scored for the current design; §5.1 lists the change that raises them.

### 3.3 Coverage matrix (element × STRIDE)

Each applicable cell holds the threats owned by that element, a reference to the owner (`→`), or `N/A` with a reason. `—` means the category does not apply to the element type (§3.1).

| Element | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| E1 User | **T-01, T-02** | — | → T-31 (owned by D4, where the evidence is stored) | — | — | — |
| E2 Google Maps JavaScript API | **T-03** | — | N/A: the system accepts no actions from E2 that need attribution. | — | — | — |
| E3 GitHub Actions CI/CD | **T-04** | — | **T-05** | — | — | — |
| E4 npm registry | **T-06** | — | N/A: no runtime actions; package provenance is fixed by lockfile integrity hashes. | — | — | — |
| P1 Next.js client app | N/A: P1 has no identity of its own; user impersonation is T-01/T-02, token reuse T-10. | **T-07** | N/A: client records are not used for accountability (see T-31). | **T-08** | **T-09** | N/A: hiding the admin page is cosmetic; `AdminGuard` enforces roles in P2. |
| P2 NestJS REST API | **T-10** | **T-11** | → T-31 (P2 produces the records; D4 owns the threat) | **T-12, T-13, T-14** | **T-15, T-16** | **T-17, T-18, T-19** |
| P3 Swagger UI / OpenAPI | N/A: P3 issues no identities and authenticates no API callers. | N/A: the document is built once at start-up; no request changes it. | N/A: read-only, no state changes. | **T-20** | N/A: in-memory document in the P2 process; flooding is handled with T-15. | N/A: "Try it out" calls the same guarded API. |
| P4 Next.js server | N/A: serves public content and authenticates nobody. | **T-21** | N/A: handles no user actions. | **T-22** | N/A: no route handlers, server actions or DB access; volume floods are handled at the hosting edge. | N/A: no route handlers, server actions or middleware in `frontend/src/app`. |
| D1 Browser localStorage | — | N/A: changes affect only the local client; P2 rechecks token and role on every request. | — | **T-23** | N/A: other origins cannot write D1; clearing it only logs the user out. | — |
| D2 PostgreSQL | — | **T-24** | — | **T-25** | **T-26** | — |
| D3 Redis cache | — | **T-27** | — | **T-28** | **T-29** | — |
| D4 Runtime logs | — | **T-30** | **T-31** | **T-32** | **T-33** | — |
| D5 Runtime secrets and config | — | **T-34** | — | **T-35** | N/A: read once at start-up; not reachable by requests. | — |
| D6 Banner upload storage | — | N/A: files are written once under random UUID names; no endpoint changes or deletes them. | — | **T-36** | **T-37** | — |
| REL-02 Browser ↔ API | — | **T-38** | — | **T-40** | → T-15, T-16 (owned by P2) | — |
| REL-05 API ↔ PostgreSQL | — | → T-41 (TLS mitigates both) | — | **T-41** | → T-16 (owned by P2) | — |
| REL-06 API ↔ Redis | — | → T-28 (owned by D3) | — | → T-28 (owned by D3) | → T-29 (owned by D3) | — |
| REL-08 Browser ↔ Google Maps | — | → T-03 (owned by E2) | — | N/A: sends only the place the user searches for, by design. | → T-09 (owned by P1) | — |
| REL-09 CI → PostgreSQL | — | **T-42** | — | → T-04 (secret handling owned by E3) | N/A: runs only on push to `main`. | — |
| REL-10 CI → Render deploy hook | — | → T-04 (owned by E3) | — | → T-04 (owned by E3) | N/A: one call per release. | — |
| REL-14 Browser ↔ Next.js server | — | **T-39** | — | → T-39 (same control) | N/A: see P4 D. | — |
| REL-15 Browser ↔ uploaded banners | — | N/A: static GET of immutable files. | — | → T-36 (owned by D6) | → T-37 (owned by D6) | — |

Flows REL-01 (user ↔ UI), REL-03 (UI ↔ localStorage), REL-07 (API → logs), REL-11 (docs), REL-12 (config → API), REL-16 and REL-17 (npm → build) do not cross a network trust boundary of their own; their risks are owned by the elements at either end (E1, D1, D4, P3, D5, E4).

### 3.4 Threat register

Grouped by owner element. Scores follow §3.2.

| ID | Owner element | STRIDE | Flow | Threat and attack vector | Preconditions | Impact | L | I | Score | Risk | Existing controls |
|---|---|---|---|---|---|---|:-:|:-:|:-:|---|---|
| T-01 | E1 User | Spoofing | SF-1 | **Credential stuffing / brute force on login.** An attacker automates `POST /auth/login` with leaked or guessed passwords and signs in as a real user. | Public login endpoint; no rate limiting, lockout or CAPTCHA found. | Account takeover of any user with a weak or reused password. | 3 | 3 | 9 | Critical | bcrypt hashing; generic "Invalid credentials" message. |
| T-02 | E1 User | Spoofing | SF-1 | **Mass automated registration (fake accounts).** Scripts register many accounts and mark attendance, which skews participant counts and poisons recommendations for real users. | Registration is public, with no e-mail verification, CAPTCHA or rate limit. | Misleading recommendations, spam events, inflated statistics in the admin dashboard. | 3 | 2 | 6 | High | Joi validation of the registration body only. |
| T-03 | E2 Google Maps JavaScript API | Spoofing | SF-2 | **Compromised or substituted Google Maps script.** A malicious script served in place of the Maps loader runs in the application origin and can read D1 tokens or change the UI. | Provider or delivery path compromised; no CSP restricts script sources. | Token theft and UI tampering for every visitor. | 1 | 3 | 3 | Medium | Script loaded over HTTPS from Google. |
| T-04 | E3 GitHub Actions CI/CD | Spoofing | SF-5 | **Release pipeline impersonated.** A leaked deploy-hook URL or `RENDER_DATABASE_URL`, or a hijacked action tag (`actions/*@v5`), lets an attacker act as the pipeline. | Secret leak, compromised contributor account, or a changed upstream action. | Unauthorized deployment or schema change in production. | 1 | 3 | 3 | Medium | Secrets in GitHub Secrets; release jobs run only on push to `main` after required jobs. |
| T-05 | E3 GitHub Actions CI/CD | Repudiation | SF-5 | **Deploy-hook calls cannot be attributed.** Anyone holding the hook URL can trigger a deployment; Render records that a deploy happened, not who called the hook. | Hook URL known outside the pipeline. | An unexpected deployment cannot be traced to a person. | 1 | 2 | 2 | Low | GitHub run history ties pipeline runs to a commit and actor. |
| T-06 | E4 npm registry | Spoofing | SF-5 | **Malicious or compromised npm dependency.** A typosquatted or hijacked package version is installed as a legitimate dependency during `npm ci` in CI or the Docker build. | A dependency update pulls a malicious version. | Code execution in the API or the frontend bundle; secret theft. | 1 | 3 | 3 | Medium | Lockfiles pin exact versions with integrity hashes; `npm ci` is used. |
| T-07 | P1 Next.js client app | Tampering | SF-2 | **Stored XSS through user content.** Event or category text containing script is rendered unsafely and modifies the page; the script can also read D1. | An unsafe rendering sink or a vulnerable UI dependency appears. | Session theft and actions as the victim. | 1 | 3 | 3 | Medium | React escaping; no `dangerouslySetInnerHTML` in `frontend/src`; Joi length limits. |
| T-08 | P1 Next.js client app | Information Disclosure | SF-2 | **External banner URL used for tracking.** `bannerUrl` accepts any `http(s)` URI, so every viewer's browser loads an image from a host the event author controls. | Any authenticated user creates or edits an event. | Viewer IP address, user agent and viewing time leak to a third party. | 3 | 1 | 3 | Medium | URI scheme limited to http/https; max 500 characters. |
| T-09 | P1 Next.js client app | Denial of Service | SF-2 | **Google Maps key quota exhaustion.** The public browser key is copied and used from other sites until the quota is spent, so maps stop working. | Key without HTTP-referrer and API restrictions. | Map and location features unavailable; possible cost. | 2 | 1 | 2 | Low | Key is treated as public. |
| T-10 | P2 NestJS REST API | Spoofing | SF-1 | **Stolen token accepted until it expires.** A copied access token (1 day) or refresh token (7 days) is accepted because tokens are not stored, rotated or revocable on the server. | Attacker obtained a token (see T-23). | Impersonation of the victim for up to 7 days; logout does not help. | 2 | 3 | 6 | High | JWT signature, expiry and `type` claim checks; user reloaded from DB. |
| T-11 | P2 NestJS REST API | Tampering | SF-2 | **SQL injection.** Crafted filter or search values change a SQL statement. | Unsafe raw SQL is introduced. | Read or modification of any table. | 1 | 3 | 3 | Medium | Prisma delegate queries; the two `$queryRaw` calls in `AdminService` use `Prisma.sql` tagged templates (parameterized). |
| T-12 | P2 NestJS REST API | Information Disclosure | SF-1 | **Account enumeration.** `POST /auth/register` returns 409 for an existing e-mail, so anyone can test which e-mails have accounts. | Public endpoint. | Target lists for credential stuffing (T-01) and phishing. | 3 | 1 | 3 | Medium | Login uses a generic error. |
| T-13 | P2 NestJS REST API | Information Disclosure | SF-2 | **Anyone can read other users' participation.** `GET /attendance`, `GET /attendance/user/:userId` and `GET /attendance/event/:eventId` return records for any user to any authenticated user. | Any account. | Disclosure of which events (and so which places and times) a person attends. | 3 | 2 | 6 | High | AuthGuard only. |
| T-14 | P2 NestJS REST API | Information Disclosure | SF-2 | **Organizer e-mail exposed in event responses.** Event list and detail queries include `createdBy` with e-mail (list queries return the whole user row except the password); with `pageSize` up to 500 this allows bulk harvesting. | Any account. | E-mail and profile harvesting of every organizer. | 3 | 2 | 6 | High | Password is omitted globally by the Prisma client. |
| T-15 | P2 NestJS REST API | Denial of Service | SF-1 | **Auth endpoints used for resource exhaustion.** Floods of login, register or refresh calls spend bcrypt CPU and database connections. | Public endpoints; no throttling. | Slow or unavailable API for all users. | 3 | 2 | 6 | High | Joi validation; bcrypt cost factor. |
| T-16 | P2 NestJS REST API | Denial of Service | SF-2 | **Large or unbounded list queries.** `pageSize` allows 500 rows; `/attendance/user/:userId` and `/attendance/event/:eventId` are not paginated. | Any account; dataset grows. | High DB load and slow responses; bulk export of data. | 2 | 2 | 4 | Medium | Pagination on main list endpoints. |
| T-17 | P2 NestJS REST API | Elevation of Privilege | SF-2 | **IDOR on events and categories.** Any authenticated user can `PATCH` or `DELETE` another user's event or category; delete cascades to attendance. | Any account and a known ID (IDs are listed by the API). | Mass modification or deletion of other users' data. | 3 | 3 | 9 | Critical | AuthGuard; `createdById` set from token on create; `AdminGuard` exists but is used only for `/admin`. |
| T-18 | P2 NestJS REST API | Elevation of Privilege | SF-2 | **Attendance created, changed or deleted for other users.** `POST /attendance` takes `userId` from the body; `PATCH`/`DELETE /attendance/:id` have no ownership check. | Any account. | Forged or removed participation for any user; recommendations polluted. | 3 | 3 | 9 | Critical | AuthGuard; existence checks for user and event. |
| T-19 | P2 NestJS REST API | Elevation of Privilege | SF-1 | **Credentials changed without re-authentication.** `PATCH /user/me` changes e-mail and password without the current password, so a stolen access token becomes permanent account ownership. | Attacker holds a valid access token (T-10, T-23). | Permanent account takeover; owner locked out. | 2 | 3 | 6 | High | AuthGuard; e-mail uniqueness check. |
| T-20 | P3 Swagger UI / OpenAPI | Information Disclosure | SF-4 | **Swagger/OpenAPI served without authentication.** Basic Auth is mounted on `/api-docs`, but the docs are served on `/api/docs` and `/api/docs/json`. | Production deploys Swagger. | Full API map for reconnaissance; no direct data access. | 3 | 1 | 3 | Medium | Basic Auth credentials configured (wrong paths). |
| T-21 | P4 Next.js server | Tampering | SF-2 | **Clickjacking.** A hostile site frames the app and tricks a signed-in user into clicks (for example delete event). | No `X-Frame-Options` or CSP `frame-ancestors` (empty `next.config.ts`). | Unwanted actions as the victim. | 2 | 2 | 4 | Medium | Confirmation dialogs for destructive actions. |
| T-22 | P4 Next.js server | Information Disclosure | SF-5 | **Secret exposed through `NEXT_PUBLIC_*` variable.** Any build-time variable with the `NEXT_PUBLIC_` prefix is embedded in the public bundle. | A secret is added with that prefix by mistake. | Secret disclosure to every visitor. | 1 | 2 | 2 | Low | Only API URL and Maps key use the prefix today. |
| T-23 | D1 Browser localStorage | Information Disclosure | SF-1 | **Tokens readable from localStorage.** Access token, refresh token and user data in localStorage are readable by any script in the origin (XSS, extension, local access). | Script execution in the origin or access to the device. | Token theft leading to T-10 and T-19. | 2 | 3 | 6 | High | None beyond React escaping. |
| T-24 | D2 PostgreSQL | Tampering | SF-2 | **Duplicate attendance records.** Repeated or concurrent `POST /attendance` inserts several rows for the same user and event. | No unique `(userId, eventId)` constraint. | Wrong participant counts and recommendations. | 3 | 2 | 6 | High | Foreign keys only. |
| T-25 | D2 PostgreSQL | Information Disclosure | SF-2 | **Database reachable from outside / encryption at rest unverified.** `render.yaml` sets no `ipAllowList` for `fourcast-db`; access control then depends on provider defaults and the password only. | Database URL leaked (CI, logs, laptop). | Read of all accounts and events. | 1 | 3 | 3 | Medium | Credentials generated by Render; stored as secrets. |
| T-26 | D2 PostgreSQL | Denial of Service | SF-2 | **No backup / point-in-time recovery evidenced.** Deleted or corrupted data (for example via T-17/T-18) cannot be restored; the Blueprint uses the free plan. | Deletion or bad migration happens. | Permanent data loss. | 2 | 3 | 6 | High | None in the repository. |
| T-27 | D3 Redis cache | Tampering | SF-3 | **Stale recommendations served from cache.** Event or attendance changes do not invalidate cached recommendations. | Data changes inside the cache TTL. | Outdated or deleted events recommended. | 3 | 1 | 3 | Medium | TTL and LRU eviction. |
| T-28 | D3 Redis cache | Information Disclosure | SF-3 | **Redis reachable from any IP.** `ipAllowList: 0.0.0.0/0` lets anyone who obtains the Redis credentials read or overwrite cached recommendations. | Credentials leaked or weak provider defaults. | Disclosure of per-user interests; poisoned or flushed cache. | 2 | 2 | 4 | Medium | Provider-managed authentication (not verified). |
| T-29 | D3 Redis cache | Denial of Service | SF-3 | **Cache outage or stampede.** Redis down or a hot key expires under load; every request recomputes from PostgreSQL. | Outage or traffic spike. | Recommendation errors and DB load amplification. | 2 | 2 | 4 | Medium | Cache-aside with TTL. |
| T-30 | D4 Runtime logs | Tampering | all | **Logs can be lost or altered.** Logs exist only on stdout of the container; there is no central sink, retention or integrity protection. | Restart, redeploy, or dashboard access. | Evidence for an incident is missing or untrustworthy. | 1 | 2 | 2 | Low | Render keeps recent stdout. |
| T-31 | D4 Runtime logs | Repudiation | SF-2 | **No audit record of who changed what.** Logs hold method, URL, IP and user agent but not actor ID, action and resource; user and admin actions (role change, user deletion) cannot be proven. | Any mutation or admin action. | Disputes and incidents cannot be attributed. | 2 | 2 | 4 | Medium | HTTP request logs. |
| T-32 | D4 Runtime logs | Information Disclosure | SF-1 | **Debug logging exposes secrets.** With `NODE_ENV=debug` all request headers (Authorization) and response bodies (tokens) are logged; the sanitizer covers only body keys `password` and `token`. | Debug mode enabled in an environment with real users. | Token and personal data disclosure to anyone with log access. | 1 | 3 | 3 | Medium | Production sets `NODE_ENV=production`. |
| T-33 | D4 Runtime logs | Denial of Service | all | **Log flooding.** Unthrottled requests each produce log lines, filling the log quota and hiding useful entries. | No rate limiting (T-15). | Loss of useful logs. | 2 | 1 | 2 | Low | None. |
| T-34 | D5 Runtime secrets and config | Tampering | SF-5 | **Runtime configuration changed (incl. `ADMIN_EMAILS`).** Whoever can edit Render environment variables can add an e-mail to `ADMIN_EMAILS` (permanent, undemotable admin) or replace `JWT_SECRET_KEY`. | Access to the Render dashboard or account. | Hidden permanent admin; forged tokens. | 1 | 3 | 3 | Medium | Render account access only. |
| T-35 | D5 Runtime secrets and config | Information Disclosure | SF-1 | **JWT signing secret disclosed.** One `JWT_SECRET_KEY` signs both token types; if it leaks, anyone can forge tokens for any user. | Secret leaked from config, logs or a laptop. | Impersonation of every user until rotation. | 1 | 3 | 3 | Medium | Generated by Render; not in the repository. |
| T-36 | D6 Banner upload storage | Information Disclosure | SF-6 | **Uploaded photos published with metadata.** Banners are stored as uploaded and served publicly at `/public/uploads/*`; EXIF data such as GPS position is not removed. | User uploads a phone photo. | Location of the uploader disclosed. | 2 | 2 | 4 | Medium | Type detected from file signature; random file names. |
| T-37 | D6 Banner upload storage | Denial of Service | SF-6 | **Disk filled through banner uploads.** Any authenticated user can upload unlimited 5 MB files to the container disk; files not linked to an event are never removed. | Any account. | Disk full, failed writes or crash of the API. | 3 | 2 | 6 | High | 5 MB size limit; image signature check. |
| T-38 | REL-02 Browser ↔ API | Tampering | SF-1 | **Cross-site request forgery (latent).** Today the token is sent in a header, so a foreign site cannot send authenticated requests. Once T-10 moves the refresh token to a cookie, `/auth/refresh` becomes reachable with ambient credentials. | Cookie-based auth introduced without CSRF defence. | Requests made as the victim. | 1 | 1 | 1 | Low | Bearer header from JavaScript; no cookies. |
| T-39 | REL-14 Browser ↔ Next.js server | Tampering | SF-2 | **Downgrade to HTTP on first visit.** No HSTS header, so the first request of a user typing the domain can be intercepted on a hostile network. | Attacker on the network path. | Modified pages or stolen credentials. | 1 | 2 | 2 | Low | Render serves HTTPS. |
| T-40 | REL-02 Browser ↔ API | Information Disclosure | SF-1 | **Wildcard CORS with credentials (latent).** `origin: '*'` with `credentials: true` has no effect today (no cookies), but becomes dangerous with cookie auth. | Cookie-based auth (T-10) or origin reflection introduced. | Cross-origin reading of authenticated responses. | 1 | 1 | 1 | Low | Browsers reject `*` with credentials. |
| T-41 | REL-05 API ↔ PostgreSQL | Information Disclosure | SF-2 | **Database traffic encryption not enforced.** The connection string does not require TLS (`sslmode`), so encryption depends on the provider network. | Attacker inside provider network path. | Credentials and data read in transit. | 1 | 3 | 3 | Medium | Render internal connection. |
| T-42 | REL-09 CI → PostgreSQL | Tampering | SF-5 | **Destructive migration applied automatically.** Every push to `main` runs `prisma migrate deploy` against production with no approval and no backup step. | A harmful migration is merged. | Data loss or corruption in production. | 1 | 3 | 3 | Medium | Required test jobs and migrations drift check. |

## 4. Critical Threat Register

All threats with risk score ≥ 6, sorted by score, then impact, then likelihood. The order is produced only from §3.2, so a lower-rated threat can never rank above a higher-rated one. Medium and Low threats are listed in §3.4 and in the plan in §5.

| Rank | ID | Owner element | Threat | L | I | Score | Risk | Priority |
|--:|---|---|---|:-:|:-:|:-:|---|---|
| 1 | T-01 | E1 User | Credential stuffing / brute force on login | 3 | 3 | 9 | Critical | P0 |
| 2 | T-17 | P2 NestJS REST API | IDOR on events and categories | 3 | 3 | 9 | Critical | P0 |
| 3 | T-18 | P2 NestJS REST API | Attendance created, changed or deleted for other users | 3 | 3 | 9 | Critical | P0 |
| 4 | T-10 | P2 NestJS REST API | Stolen token accepted until it expires | 2 | 3 | 6 | High | P1 |
| 5 | T-19 | P2 NestJS REST API | Credentials changed without re-authentication | 2 | 3 | 6 | High | P1 |
| 6 | T-23 | D1 Browser localStorage | Tokens readable from localStorage | 2 | 3 | 6 | High | P1 |
| 7 | T-26 | D2 PostgreSQL | No backup / point-in-time recovery evidenced | 2 | 3 | 6 | High | P1 |
| 8 | T-02 | E1 User | Mass automated registration (fake accounts) | 3 | 2 | 6 | High | P1 |
| 9 | T-13 | P2 NestJS REST API | Anyone can read other users' participation | 3 | 2 | 6 | High | P1 |
| 10 | T-14 | P2 NestJS REST API | Organizer e-mail exposed in event responses | 3 | 2 | 6 | High | P1 |
| 11 | T-15 | P2 NestJS REST API | Auth endpoints used for resource exhaustion | 3 | 2 | 6 | High | P1 |
| 12 | T-24 | D2 PostgreSQL | Duplicate attendance records | 3 | 2 | 6 | High | P1 |
| 13 | T-37 | D6 Banner upload storage | Disk filled through banner uploads | 3 | 2 | 6 | High | P1 |

Totals: 3 Critical, 10 High, 21 Medium, 8 Low (42 threats).

## 5. Mitigation Plan

Nothing in this section is implemented yet. Priority follows the risk rating (Critical → P0, High → P1, Medium → P2, Low → P3), and the due date follows the priority. The team has one role, Developers, which owns every item. The Area column shows which part of the code the work is in. When a developer takes an item, their name is recorded on the item in the project tracker, so each threat has one accountable person while it is in progress. Rows are in ranking order.

| Priority | Due | Meaning |
|---|---|---|
| P0 | 2027-01-10 | Fix before the system is used by anyone outside the team. |
| P1 | 2027-01-31 | Fix in the next release. |
| P2 | 2027-02-28 | Planned hardening. |
| P3 | Review by 2027-03-31 | Accepted for now; reassess at the review date or when the trigger in §5.1 happens. |

### 5.1 Dependencies between mitigations

Some fixes change the risk of other threats. They must be delivered in this order:

```mermaid
flowchart LR
    A["T-40 CORS allow list"] --> C["T-10 / T-23 refresh token in HttpOnly cookie,<br/>server-side sessions"]
    B["T-38 CSRF defence<br/>(SameSite=Strict, Origin check)"] --> C
    C --> D["T-19 revoke sessions<br/>after credential change"]
    E["T-01 throttling module"] --> F["T-02 / T-15 / T-37<br/>rate limits"]
    G["T-26 backups"] --> H["T-42 backup before migration"]
    I["T-30 external log sink"] --> J["T-31 audit events"]
```

- **Cookie migration (T-10, T-23).** It is not allowed to ship until T-38 and T-40 are done. After the migration, cookies are sent automatically, so without these controls T-38 and T-40 rise to L 2 × I 3 = 6 (High). Their P3 rating is valid only while tokens stay in the `Authorization` header.
- **Re-scoring.** When a mitigation is done, the developer who closed it updates L and I in §3.4, and §4 and §5.2 are re-sorted by the same rule (score, then impact, then likelihood).

### 5.2 Plan

| ID | Risk (score) | Priority | Recommended mitigation | Area | Owner | Due | Prerequisites | Validation | Residual risk |
|---|---|---|---|---|---|---|---|---|---|
| T-01 | Critical (9) | P0 | Add `@nestjs/throttler` limits per IP and per email on `/auth/login`, `/auth/register`, `/auth/refresh`, with exponential back-off; alert on failure spikes. | Backend | Developers | 2027-01-10 | — | Integration test: N+1 attempts return 429 with `Retry-After`; a valid user can sign in after the window. | Distributed botnets and reused passwords remain; MFA is out of scope. |
| T-17 | Critical (9) | P0 | Ownership check `createdById === req.user.id` (or admin) in services for update/delete. | Backend | Developers | 2027-01-10 | — | Integration tests: owner 200, other user 403, admin 200; row unchanged after 403. | Admin accounts remain powerful (see T-31 for accountability). |
| T-18 | Critical (9) | P0 | Take `userId` from the token; allow update/delete only to that user, the event organizer or an admin. | Backend | Developers | 2027-01-10 | — | Integration tests for cross-user create/update/delete return 403. | Organizer/admin rules need product confirmation. |
| T-10 | High (6) | P1 | Short-lived access token kept in memory; refresh token in a `Secure; HttpOnly; SameSite=Strict` cookie, stored hashed server-side, rotated on use with reuse detection; server-side logout. | Backend + Frontend | Developers | 2027-01-31 | T-38 and T-40 mitigations in the same release | Tests: reused refresh token revokes the session; logout invalidates the token. | A live XSS can still act inside the current session. |
| T-19 | High (6) | P1 | Require `currentPassword` for e-mail/password changes; revoke all sessions after change; notify the old e-mail. | Backend | Developers | 2027-01-31 | — | Tests: change without/with wrong current password returns 400/401. | Attacker who knows the password. |
| T-23 | High (6) | P1 | Remove tokens from localStorage as part of the T-10 change (memory + HttpOnly cookie). | Frontend | Developers | 2027-01-31 | T-10 (and so T-38, T-40) | Test: no token keys in localStorage after login. | XSS can still use the session while the page is open. |
| T-26 | High (6) | P1 | Use a plan with backups or a scheduled `pg_dump` to separate storage; test restore once per month. | CI/CD and hosting | Developers | 2027-01-31 | — | Restore drill to a fresh database succeeds. | Data since the last backup. |
| T-02 | High (6) | P1 | Rate-limit registration (shared with T-01); require e-mail verification before an account can create events or attendance. | Backend | Developers | 2027-01-31 | T-01 throttling in place | Bulk registration test is throttled; unverified accounts get 403 on create endpoints. | Slow, manual fake-account creation remains possible. |
| T-13 | High (6) | P1 | Return a user's attendance only to that user, the event organizer and admins; show other users only aggregate counts. | Backend | Developers | 2027-01-31 | — | Integration test: user B gets 403 for user A's attendance list. | Organizers still see their attendees by design. |
| T-14 | High (6) | P1 | Return a public author DTO (id, display name) only; drop e-mail and role from event responses. | Backend | Developers | 2027-01-31 | — | Contract test: event responses contain no `email` or `role`. | None. |
| T-15 | High (6) | P1 | Same throttling as T-01 plus request body size limit; monitor latency. | Backend | Developers | 2027-01-31 | T-01 | Load test: throttled requests get 429 and normal traffic keeps p95 latency. | Large distributed floods need a provider WAF. |
| T-24 | High (6) | P1 | Add a unique constraint and return 409 (or the existing row) on duplicates. | Backend | Developers | 2027-01-31 | — | Concurrent duplicate test leaves exactly one row. | Low. |
| T-37 | High (6) | P1 | Per-user upload rate and quota; delete unreferenced files; move storage to object storage. | Backend | Developers | 2027-01-31 | T-01 throttling module | Test: upload over quota returns 429/413. | Low. |
| T-16 | Medium (4) | P2 | Cap `pageSize` at 100; paginate the two attendance lists. | Backend | Developers | 2027-02-28 | — | Validation test: pageSize 101 returns 400; lists return pages. | Low. |
| T-21 | Medium (4) | P2 | Send `frame-ancestors 'none'` and `X-Frame-Options: DENY` from `next.config.ts` headers. | Frontend | Developers | 2027-02-28 | — | Header check in an E2E test; iframe embedding is refused. | Low. |
| T-28 | Medium (4) | P2 | Remove the public allow list; use the private network only; confirm auth/TLS. | CI/CD and hosting | Developers | 2027-02-28 | — | External connection attempt fails; backend still connects. | Internal compromise. |
| T-29 | Medium (4) | P2 | Fall back to computing without cache on Redis errors; single-flight per key. | Backend | Developers | 2027-02-28 | — | Test with Redis stopped: endpoint still answers. | Higher DB load during outage. |
| T-31 | Medium (4) | P2 | Write structured audit events (actor, action, resource, result, time) for mutations and all `/admin` actions to the external sink from T-30. | Backend | Developers | 2027-02-28 | T-30 sink | Test: each admin action produces one audit event without secrets. | Privileged operators of the sink. |
| T-36 | Medium (4) | P2 | Re-encode images on upload (for example with `sharp`) to strip metadata. | Backend | Developers | 2027-02-28 | — | Upload a photo with GPS EXIF; served file has none. | Visible content of the image. |
| T-03 | Medium (3) | P2 | Add a CSP whose `script-src` and `connect-src` list only the app and Google Maps hosts; load Maps only through the official loader. | Frontend | Developers | 2027-02-28 | — | Browser test: a script from an unlisted host is blocked and reported. | A compromise of Google itself is outside project control. |
| T-04 | Medium (3) | P2 | Pin actions to commit SHAs; set `permissions: contents: read`; require reviewers on a `production` environment; enable secret scanning; rotate hooks after any suspected leak. | CI/CD and hosting | Developers | 2027-02-28 | — | Workflow review: every `uses:` is a SHA, production jobs wait for approval. | A maintainer with approval rights can still release malicious code. |
| T-06 | Medium (3) | P2 | Enable Dependabot/`npm audit` in CI with a fail threshold; review lockfile diffs; avoid install scripts where possible. | CI/CD and hosting | Developers | 2027-02-28 | — | CI fails on a known-vulnerable package; lockfile changes require review. | Zero-day malicious releases before detection. |
| T-07 | Medium (3) | P2 | Add CSP (shared with T-03); lint rule forbidding `dangerouslySetInnerHTML`; XSS payloads in UI tests. | Frontend | Developers | 2027-02-28 | T-03 CSP | E2E test with `<script>` and `onerror` payloads in event fields shows no execution. | Future code or dependencies can add a sink. |
| T-11 | Medium (3) | P2 | Lint rule banning `$queryRawUnsafe`/`$executeRawUnsafe`; code review checklist item. | Backend | Developers | 2027-02-28 | — | Lint check in CI; SQLi payloads in search tests return normal results. | Low. |
| T-25 | Medium (3) | P2 | Set an empty/explicit `ipAllowList` for the database; confirm encryption at rest with Render and record the evidence. | CI/CD and hosting | Developers | 2027-02-28 | — | Connection from an outside IP fails. | Provider compromise. |
| T-32 | Medium (3) | P2 | Redact `Authorization`, `Cookie` and token/password fields recursively; never log response bodies. | Backend | Developers | 2027-02-28 | — | Unit test: seeded secrets never appear in captured logs. | IP and URL remain personal data. |
| T-34 | Medium (3) | P2 | Enable 2FA for all Render members; review environment changes; list current owners in the admin UI. | CI/CD and hosting | Developers | 2027-02-28 | — | Quarterly access review recorded. | Compromised owner account. |
| T-35 | Medium (3) | P2 | Separate access and refresh keys with key IDs; documented rotation procedure. | Backend | Developers | 2027-02-28 | — | Rotation test: old tokens rejected after the grace period. | Active key compromise until rotated. |
| T-41 | Medium (3) | P2 | Require TLS in the connection settings and verify the certificate. | CI/CD and hosting | Developers | 2027-02-28 | — | Connection without TLS is refused. | Provider-level compromise. |
| T-42 | Medium (3) | P2 | Take a backup (T-26) before migrating; require approval on the production environment (T-04). | CI/CD and hosting | Developers | 2027-02-28 | T-26, T-04 | Pipeline shows backup step and approval before migrate. | Reviewed but wrong migration. |
| T-08 | Medium (3) | P2 | Accept only URLs from the app's own upload path (D6) or an allow list of hosts. | Backend | Developers | 2027-02-28 | — | Validation test: an external host is rejected with 400. | None for allowed hosts. |
| T-12 | Medium (3) | P2 | Return the same response for new and existing e-mails and send the notice by e-mail; rate limit (T-01). | Backend | Developers | 2027-02-28 | T-02 e-mail verification | Register with existing and new e-mail gives identical status and body. | Timing differences. |
| T-20 | Medium (3) | P2 | Mount Basic Auth on the registered paths or disable Swagger in production. | Backend | Developers | 2027-02-28 | — | Unauthenticated `GET /api/docs` and `/api/docs/json` return 401. | Endpoints can still be inferred from the client bundle. |
| T-27 | Medium (3) | P2 | Invalidate affected keys on event/attendance writes. | Backend | Developers | 2027-02-28 | — | Test: after a write the next call returns fresh data. | Short window during invalidation. |
| T-05 | Low (2) | P3 | Trigger deploys only from GitHub Actions; compare Render deploy events with workflow runs; rotate the hook on mismatch. | CI/CD and hosting | Developers | 2027-03-31 (review) | T-04 | Monthly check: each Render deploy maps to a workflow run. | Attribution still depends on GitHub account security. |
| T-22 | Low (2) | P3 | Document the rule; CI check that only allowed `NEXT_PUBLIC_*` names exist. | Frontend | Developers | 2027-03-31 (review) | — | CI step fails on an unknown `NEXT_PUBLIC_*` name. | Low. |
| T-30 | Low (2) | P3 | Ship logs to an append-only external sink with retention (for example Render log stream). | CI/CD and hosting | Developers | 2027-02-28 (moved earlier: needed by T-31) | — | Log line survives a redeploy and cannot be edited by app users. | Platform-level operators. |
| T-39 | Low (2) | P3 | Send `Strict-Transport-Security` from frontend and API. | Frontend | Developers | 2027-03-31 (review) | — | Header present on all responses. | Very first visit before preload. |
| T-09 | Low (2) | P3 | Restrict the key by referrer and API in Google Cloud; set quotas and budget alerts. | CI/CD and hosting | Developers | 2027-03-31 (review) | — | Request from another origin with the key is rejected. | Abuse from the allowed origin. |
| T-33 | Low (2) | P3 | Covered by T-15 throttling; sample repeated errors. | Backend | Developers | 2027-03-31 (review) | T-15 | Flood test shows bounded log volume. | Low. |
| T-38 | Low (1) | P3 | Before T-10 ships: `SameSite=Strict` cookie, CSRF token or Origin check on cookie-authenticated endpoints. | Backend | Developers | 2027-01-31 (moved earlier: needed by T-10) | Must be done before T-10 | Cross-site form/fetch to `/auth/refresh` is rejected. | Same-site attacks. |
| T-40 | Low (1) | P3 | Before T-10 ships: allow only the frontend origin from config. | Backend | Developers | 2027-01-31 (moved earlier: needed by T-10) | Must be done before T-10 | Preflight from another origin is refused. | None. |

## 6. Security Controls Assessment

| Control | Assessment | Evidence / gap | Related threats |
|---|---|---|---|
| Authentication | **Implemented, with gaps** | JWT access/refresh and bcrypt. One secret for both token types; refresh tokens not rotated or revocable; invalid tokens map to 400; no rate limiting; credential change needs no current password. | T-01, T-10, T-19, T-35 |
| Authorization and RBAC | **Partial** | `UserRole` (`USER`, `ADMIN`) with `AdminGuard` on `/admin/*`; owners from `ADMIN_EMAILS` cannot be demoted or deleted. Ownership is not checked for event, category and attendance mutations, and attendance reads are not scoped. | T-13, T-17, T-18, T-34 |
| Session management | **Partial** | Tokens in localStorage; access 1 day, refresh 7 days; logout is client-side only. | T-10, T-23 |
| Input validation | **Implemented** | Joi schemas and UUID validation; uploaded images checked by file signature. `bannerUrl` accepts any http(s) host; `pageSize` up to 500. | T-08, T-16 |
| Output encoding / XSS | **Partial** | React escaping; no `dangerouslySetInnerHTML` in `frontend/src`. No CSP or security headers in `next.config.ts`. | T-03, T-07, T-21 |
| SQL injection prevention | **Strong** | Prisma delegates; `$queryRaw` in `AdminService` uses `Prisma.sql` tagged templates. | T-11 |
| Data minimisation | **Weak** | Event responses include organizer e-mail; uploaded photos keep EXIF metadata. Password hashes are omitted globally. | T-14, T-36 |
| CSRF / CORS | **Acceptable for the current header-token design** | No cookies, so no ambient credentials. CORS is `*` with `credentials: true`; must be fixed before any cookie auth. | T-38, T-40 |
| Secure communication | **Environment-dependent** | HTTPS at the Render edge; no HSTS; DB TLS not required in configuration. | T-39, T-41 |
| Secrets management | **Partial** | GitHub Secrets and Render env vars; no rotation procedure, secret scanning or access review. | T-04, T-34, T-35 |
| Logging and audit | **Weak** | stdout only, no retention or integrity; no actor-level audit; debug mode logs headers and response bodies. | T-30, T-31, T-32, T-33 |
| Rate limiting and quotas | **Not implemented** | No throttler; no upload quota. | T-01, T-02, T-15, T-37 |
| Backup and recovery | **Not evidenced** | Free plan; no backup step before migrations. | T-26, T-42 |
| Dependency and CI security | **Partial** | Lockfiles and `npm ci`; no Dependabot/audit gate; actions pinned to tags, default token permissions, no approval gate. | T-04, T-06, T-42 |
| Network exposure of data stores | **Weak / unverified** | Redis allow list `0.0.0.0/0`; no allow list declared for PostgreSQL. | T-25, T-28 |

## 7. Security Recommendations

The actionable plan, with owners and due dates, is §5.2. In short:

1. **By 2027-01-10 (P0):** ownership checks for events, categories and attendance (T-17, T-18); throttling on auth endpoints (T-01).
2. **By 2027-01-31 (P1):** first CORS allow list and CSRF defence (T-40, T-38), then server-side sessions with the refresh token in an HttpOnly cookie (T-10, T-23); current password for credential change (T-19); scoped attendance reads and a public author DTO (T-13, T-14); registration verification (T-02); upload quota (T-37); unique attendance (T-24); backups (T-26).
3. **By 2027-02-28 (P2):** CSP and security headers, CI hardening, Redis/DB network restriction, audit events and the remaining Medium threats.
4. **P3:** accepted with a review on 2027-03-31, except T-30, T-38 and T-40, which are moved earlier because other fixes depend on them (§5.1).

## 8. Assessment Limits and References

This is a repository-based architecture assessment, not a penetration test, dependency CVE audit, cloud configuration audit, or legal compliance certification. Runtime CORS behavior, Render network controls, TLS termination, encryption-at-rest, actual secret values, production log sinks, and access-control settings must be verified in their respective environments. No credentials or live production data were inspected.

Key references:

- [`backend/src/guards/user.guard.ts`](../backend/src/guards/user.guard.ts)
- [`backend/src/modules/auth/auth.service.ts`](../backend/src/modules/auth/auth.service.ts)
- [`backend/src/modules/token/token.service.ts`](../backend/src/modules/token/token.service.ts)
- [`backend/src/modules/database/database.service.ts`](../backend/src/modules/database/database.service.ts)
- [`backend/src/modules/cache/cache.service.ts`](../backend/src/modules/cache/cache.service.ts)
- [`backend/src/modules/event/recommendation/event-recommendation.controller.ts`](../backend/src/modules/event/recommendation/event-recommendation.controller.ts)
- [`backend/src/modules/user/user.service.ts`](../backend/src/modules/user/user.service.ts)
- [`backend/src/middlewares/logging.middleware.ts`](../backend/src/middlewares/logging.middleware.ts)
- [`backend/src/main.ts`](../backend/src/main.ts)
- [`backend/src/configs/swagger.config.ts`](../backend/src/configs/swagger.config.ts)
- [`backend/src/modules/admin/admin.service.ts`](../backend/src/modules/admin/admin.service.ts), [`admin.guard.ts`](../backend/src/modules/admin/admin.guard.ts)
- [`backend/src/modules/attendance/attendance.controller.ts`](../backend/src/modules/attendance/attendance.controller.ts)
- [`backend/src/modules/event/banner.service.ts`](../backend/src/modules/event/banner.service.ts), [`event.repository.ts`](../backend/src/modules/event/event.repository.ts)
- [`backend/src/modules/user/me.controller.ts`](../backend/src/modules/user/me.controller.ts), [`update-user.schema.ts`](../backend/src/modules/user/schemas/update-user.schema.ts)
- [`frontend/next.config.ts`](../frontend/next.config.ts)
- [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)
- [`render.yaml`](../render.yaml), [`docker-compose.yaml`](../docker-compose.yaml)
- [`frontend/src/lib/api/client.ts`](../frontend/src/lib/api/client.ts)
- [`frontend/src/lib/storage/tokenStorage.ts`](../frontend/src/lib/storage/tokenStorage.ts)
- [`frontend/src/context/GoogleMapsContex.tsx`](../frontend/src/context/GoogleMapsContex.tsx)
- [Backend CI/CD workflow](../.github/workflows/backend.yml) and [frontend CI/CD workflow](../.github/workflows/frontend.yml)
- [`IDENTITY_MANAGEMENT.md`](IDENTITY_MANAGEMENT.md), [`DATA_MODEL.md`](DATA_MODEL.md)
