# Security Architecture Assessment — FourCast EMS

This assessment is based on the checked-in backend and frontend source, Prisma schema/migrations, package manifests, Docker/Render definitions, CI workflows, and existing [Identity Management](IDENTITY_MANAGEMENT.md), [SRS](SRS.md), and [Data Model](DATA_MODEL.md) documents. It describes verified controls and observed gaps; recommendations are not represented as implemented protections.

## 1. Security Architecture Overview

### 1.1 Architecture and entry points

The system is a Next.js browser client communicating with a NestJS REST API. The API uses PostgreSQL through Prisma as its durable data store and Redis as the recommendation cache. The browser loads Google Maps JavaScript API for location selection. GitHub Actions applies migrations and invokes Render deployment hooks.

| Entry point | Exposure / protection evidenced |
|---|---|
| Frontend web service | Browser entry point. Hosted separately from API. Next.js production container declared in Docker/Render configuration. |
| REST API `/api/v1/*` | Network entry point. Login/register/refresh are public; most other routes use `AuthGuard` and bearer JWT. Inputs pass Joi-based validation pipes on relevant controllers. CORS is configured with wildcard origin and credentials enabled. |
| Swagger UI and OpenAPI JSON | `/api/docs`, `/api/docs/json`, `/api-docs`, `/api-docs/json` related mounts; `express-basic-auth` is configured for `/api-docs` and `/api-docs/json`. Confirm effective path coverage because configured and mounted paths differ. |
| Browser localStorage | Stores access token, refresh token, and user/session data. Any script executing in origin can potentially read these values. |
| PostgreSQL | Private data boundary: account identifiers/password hashes, user-created events/categories, attendance links. Access is through `DATABASE_URL` and Prisma. |
| Redis | Internal service/cache boundary. Render Blueprint currently permits `0.0.0.0/0`; verify network/auth/TLS properties in the provider configuration. |
| GitHub Actions secrets and Render deploy hooks | Release control-plane entry point. Workflow secrets include database URL and deployment hooks. |
| Google Maps JavaScript API | External browser-side script/service. Public client key is configured at frontend build. Do not treat a browser key as secret; restrict it by origin/API and quotas. |

### 1.2 Trust boundaries

1. **Untrusted browser/user → API:** all request parameters, JSON bodies, IDs and bearer tokens cross this boundary. Validation and authentication are applied in backend paths; authorization is uneven.
2. **API → PostgreSQL:** backend service credentials cross into the database boundary. Prisma parameterizes standard data access, and database constraints enforce selected invariants.
3. **API → Redis:** cache operations cross a service boundary. Cached recommendations are derived data, but cache availability currently affects the recommendation endpoint.
4. **Browser → Google Maps:** browser loads third-party JavaScript and sends location-related requests to Google. Provider scripts execute in the browser security context; this dependency needs key restrictions and CSP review.
5. **Repository/CI → production:** code changes, GitHub Actions permissions/secrets, migrations, and Render deploy hooks form a privileged release boundary.
6. **Runtime → logs:** request metadata and debug details are emitted to application logs; those logs may contain identifiers or sensitive request material if redaction is incomplete.

### 1.3 Data flow diagram (DFD)

The threat model follows the STRIDE-per-element method: the system is decomposed into a data flow diagram with **external entities (E)**, **processes (P)**, **data stores (D)** and **data flows**, grouped by **trust boundaries (TB)**. STRIDE is then applied to each element according to the applicability matrix in §3.1, and every threat is owned by exactly one element.

```mermaid
flowchart LR
    E1(["E1 User"])
    E3(["E3 GitHub Actions CI/CD"])

    subgraph TB1["TB1 · User device / browser origin"]
        P1["P1 Next.js client app<br/>React UI + Axios"]
        D1[("D1 Browser localStorage<br/>access token, refresh token, user data")]
    end

    subgraph TB4["TB4 · Third party"]
        E2(["E2 Google Maps JavaScript API"])
    end

    subgraph TB2["TB2 · API service (Render)"]
        P2["P2 NestJS REST API<br/>validation, AuthGuard, services, TokenService"]
        P3["P3 Swagger UI / OpenAPI JSON"]
        D4[("D4 Runtime logs (stdout)")]
        D5[("D5 Runtime secrets and config<br/>JWT_SECRET_KEY, DB URL")]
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
```

Calls between NestJS controllers, guards, services, `TokenService` and bcrypt (REL-04, REL-13) happen **inside process P2**. In a DFD they are not data flows, so they are not threat targets by themselves; they are shown only in the sequence diagrams below for traceability.

| Element | Type | What it is | Trust boundary |
|---|---|---|---|
| E1 User | External entity | Person using the browser; untrusted input source. | Outside TB1 |
| E2 Google Maps JavaScript API | External entity | Third-party script and service loaded by the browser. | TB4 |
| E3 GitHub Actions CI/CD | External entity | Release automation holding migration and deploy secrets. | CI → production |
| P1 Next.js client app | Process | React UI, Axios interceptors, token handling. | TB1 |
| P2 NestJS REST API | Process | Auth, validation, authorization, business logic, recommendations. | TB2 |
| P3 Swagger UI / OpenAPI | Process | API documentation endpoints. | TB2 |
| D1 Browser localStorage | Data store | Access token, refresh token, user/session data readable by any script in the origin. | TB1 |
| D2 PostgreSQL | Data store | Accounts, password hashes, events, categories, attendance. | TB3 |
| D3 Redis | Data store | Recommendation cache. | TB3 |
| D4 Runtime logs | Data store | stdout logs, may contain request metadata and in debug mode headers/bodies. | TB2 |
| D5 Runtime secrets and config | Data store | Environment variables, JWT signing secret, DB URL. | TB2 |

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

### 1.5 Authentication, authorization, sensitive data

**Authentication implemented:** bcrypt password hashing; login verifies hash using `bcrypt.compare`; JWT access and refresh tokens carry a `type` claim and expiry; `AuthGuard` verifies access token and loads the current user from PostgreSQL; refresh validates refresh token then issues a new access token. Render config sets access expiry to `1d` and refresh expiry to `7d`. Both token types use the same `JWT_SECRET_KEY`. Refresh tokens are not rotated or stored server-side.

**Refresh behavior gap:** `TokenService` converts signature, expiry, and token-type verification failures into HTTP 400, while the Axios interceptor retries only HTTP 401. Consequently, an expired or invalid access token does not currently trigger transparent refresh; the client can retain the unusable tokens until the user signs in again. A missing bearer token can produce 401 and reach the refresh path.

**Authorization implemented:** authentication guard on protected controllers; event creation takes `createdById` from the authenticated user; user self-service endpoints derive the target user from token. No roles/RBAC model exists. Existing identity documentation confirms that ownership checks are absent for several event/category/attendance mutations and that attendance creation accepts a user ID from request data.

**Sensitive data:** account names/email; bcrypt hashes; access/refresh tokens; event content and location/coordinates; attendance participation history; DB URL/JWT/Swagger credentials/deploy hooks; logs containing IP, user agent, request headers or bodies.

**Security-critical components:** AuthService/TokenService/AuthGuard, UserService/Prisma password omission, validation schemas, ownership-sensitive controllers/services, logging middleware, CORS/Swagger setup, PostgreSQL and Redis network access, environment/CI secrets, and frontend token storage/Axios interceptors.

## 2. Security Flow Identification

### SF-1 — Account authentication and token refresh

- **Components:** User, browser UI, Axios client, AuthController, validation pipe, AuthService, UserService/Repository, PostgreSQL, bcrypt, TokenService/JWT.
- **Data transferred:** email/password on login or registration; bcrypt hash stored in DB; access/refresh JWTs returned to and stored in localStorage; refresh token later sent to `/auth/refresh`.
- **Authentication:** login/register are public; subsequent protected requests use bearer access JWT; refresh endpoint verifies refresh-token type/signature/expiry and confirms user still exists.
- **Authorization:** authentication is required for protected endpoints, but there are no user roles. Resource ownership is not consistently enforced.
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
- **Authorization:** no user roles or API bearer authorization are required by the docs setup shown in the repository; the intended gate is Basic Auth.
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
- **Relevant component links:** REL-09, REL-10.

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

## 3. STRIDE Threat Modeling

### 3.1 Method: STRIDE per element

The model uses the Microsoft SDL approach: STRIDE is applied to DFD elements (§1.3), not to arbitrary pairs of components. Not every category applies to every element type:

| Element type | S | T | R | I | D | E |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| External entity (E) | x |  | x |  |  |  |
| Process (P) | x | x | x | x | x | x |
| Data store (D) |  | x | x* | x | x |  |
| Data flow (REL, crossing a boundary) |  | x |  | x | x |  |

\* Repudiation applies to data stores that hold logs or audit data.

Rules used in the register below: (1) every threat has **one owner element** in the `DFD element` column; (2) the same root cause is recorded once, and other elements that are affected are named in the description instead of repeating the threat; (3) a threat's STRIDE category is the one that applies to its owner element, and a follow-on effect is written as “enables …”.

### 3.2 Threat register

Risk scoring is qualitative: likelihood and impact use Low/Medium/High; severity is the resulting business consequence. Existing controls are stated narrowly and do not imply full mitigation. Threats below are realistic from the checked implementation and configuration.

| Threat ID | Flow | Component | DFD element (single owner) | STRIDE | Threat description / attack vector | Preconditions | Potential impact | Likelihood | Severity | Risk rating | Existing controls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S01 | SF-1 | Browser localStorage (token storage) | D1 localStorage | Information Disclosure (enables Spoofing) | Stolen refresh/access token is replayed as the victim. XSS, compromised browser extension, or local device access can read localStorage. | Attacker obtains token before expiry. | Account impersonation and access to protected data/actions. | Medium | High | High | JWT signature, expiry, token-type check, user reloaded from DB; no revocation/rotation. |
| S02 | SF-1 | AuthController / AuthService | P2 REST API | Spoofing | Automated credential stuffing or brute-force login guesses passwords. | Public login endpoint reachable; no rate limiter identified. | Account takeover and service load. | High | High | Critical | bcrypt verification and generic “Invalid credentials”; no auth throttling identified. |
| S03 | SF-1 | Render environment (JWT_SECRET_KEY) | D5 Secrets/config | Information Disclosure (enables Spoofing) | Disclosure of the shared JWT signing secret allows forged access and refresh tokens. | Attacker obtains access to runtime configuration, or secret is exposed by a deployment/configuration mistake. | Broad impersonation until secret rotation/expiry. | Low/Medium | Critical | High | Secret is required from environment and generated in the Render Blueprint; no split key, key rotation or managed vault is evidenced. |
| S04 | SF-1 | AuthController / UserService | P2 REST API | Information Disclosure | Registration or login behavior reveals whether an email exists. | Attacker can call public auth endpoints and compare responses/timing. | Account enumeration and targeted attacks. | Medium | Medium | Medium | Login uses generic invalid-credentials message; registration returns conflict for existing email. |
| S05 | SF-1 | HTTP logger | D4 Logs | Information Disclosure | Debug logs expose Authorization headers, refresh tokens, cookies, or response bodies. | `NODE_ENV=debug` and logs are accessible; sanitizer only replaces body fields named password/token. | Session takeover or PII exposure. | Medium | High | High | Body sanitizer redacts exact `password` and `token` keys; headers and response body are logged at debug without equivalent redaction. |
| S06 | SF-1 | API / auth endpoints | P2 REST API | Denial of Service | Unbounded login/register/refresh attempts consume bcrypt, DB, and API resources. | Public endpoint accessible; no rate limiter identified. | Degraded authentication/API availability and increased cost. | High | Medium/High | High | Input schemas and bcrypt; no throttling/captcha/abuse control evidenced. |
| S07 | SF-1 | TokenService | P2 REST API | Elevation of Privilege | Token confusion or error handling accepts an unintended token type or treats malformed tokens inconsistently. | Token verification/type checks misconfigured or future code bypasses `AuthGuard`. | Unauthorized protected operation. | Low | High | Medium | JWT type claim is checked; current invalid token/type errors map to BadRequest rather than consistent 401. |
| S08 | SF-2 | Event/Category controllers and services | P2 REST API | Elevation of Privilege | IDOR/BOLA: any authenticated user updates/deletes another user's event/category because ownership is not checked and there is no role/RBAC policy to restrict mutations. | Attacker has any valid account and knows/guesses resource ID. | Unauthorized content modification/deletion. | High | High | Critical | AuthGuard; create event uses token user. Existing identity docs confirm mutation ownership checks are absent. |
| S09 | SF-2 | AttendanceController/Service | P2 REST API | Elevation of Privilege | Authenticated user submits another `userId` and creates or edits attendance for that account. | Authenticated user can send chosen user/event IDs; IDs pass format/existence checks. | Forged attendance and recommendation/history pollution. | High | High | Critical | AuthGuard and existence checks; self-only ownership is absent. |
| S10 | SF-2 | Attendance table/service | D2 PostgreSQL | Tampering | Duplicate attendance registrations are inserted and distort counts/recommendations. | Repeat POST or concurrent requests; no unique `(userId,eventId)` DB constraint. | Incorrect participant lists, inflated history, inconsistent recommendations. | High | Medium | High | FKs and request validation only; no idempotency/unique constraint. |
| S11 | SF-2 | Validation / EventService | P2 REST API | Tampering | Malformed or boundary values alter event state or bypass business expectations. | Validation gap, mass assignment, or future field/schema drift. | Invalid event dates/coordinates or unauthorized field updates. | Medium | Medium | Medium | Joi schemas/UUID validation and event date/coordinate rules; no general schema-to-entity allowlist assessment performed. |
| S12 | SF-2 | Prisma/PostgreSQL | P2 REST API | Tampering | SQL injection via crafted search/filter values. | Unsafe raw SQL is introduced or ORM use is bypassed. | Data disclosure/modification. | Low | High | Medium | Current repository access uses Prisma delegate queries, which parameterize values; no raw SQL usage found in reviewed paths. |
| S13 | SF-2 | React UI / Next.js client | P1 Client app | Information Disclosure | Stored/reflected XSS exposes localStorage tokens or user data. | Attacker can store executable content and a UI renders it unsafely, or vulnerable dependency exists. | Session takeover and data exfiltration. | Medium | High | High | React's default escaping and input validation; no explicit CSP found. Verify sinks; no XSS test evidence reviewed. |
| S14 | SF-1/SF-2 | CORS / browser API | REL-02 Browser↔API (flow) | Information Disclosure (conditional) | Wildcard origin combined with credential support is a CORS misconfiguration. Browsers reject credentialed responses with `Access-Control-Allow-Origin: *`; current bearer tokens are not ambient browser credentials, so direct cross-origin access is not established by this configuration alone. | Browser makes a cross-origin request; impact would increase if cookie authentication or origin reflection is introduced. | Current effect may be failed legitimate cross-origin requests; future unsafe credential exposure if the session model changes. | Medium | Low/Medium | Medium | `main.ts` sets `origin: '*'` and `credentials: true`; protected APIs require a bearer token from localStorage. Verify deployed browser behavior and allowed origins. |
| S15 | SF-2 | API/Attendance/DB | P2 REST API | Repudiation | No durable audit trail identifies who changed/deleted resources. | Authenticated user performs mutation; logs omit stable actor/action/resource audit records. | Disputes and incident investigation are difficult. | Medium | Medium | Medium | HTTP logs include method/URL/IP/user-agent; no structured domain audit log identified. |
| S16 | SF-3 | Render Redis | D3 Redis | Information Disclosure / Tampering | Broad Redis network allow list exposes cache to unauthorized access or interference if no additional network/auth controls exist. | Redis endpoint reachable and no compensating ACL/network restriction. | Read/poison/flush cache, degrade recommendations, potentially expose derived data. | Medium | High | High | Render declaration has `0.0.0.0/0`; actual provider TLS/auth/private-network controls were not confirmed. |
| S17 | SF-3 | CacheService / Redis | D3 Redis | Denial of Service | Redis outage or cache stampede overwhelms recommendation path and PostgreSQL. | Redis unavailable or hot key expires with concurrent requests. | Recommendation failures; DB load amplification. | Medium | Medium/High | High | Cache-aside + TTL; no cache-error fallback, single-flight, or concurrency bound. |
| S18 | SF-3 | CacheService / Redis | D3 Redis | Information Disclosure | Incorrect cache-key scoping returns one user's personalized recommendations to another. | Key omits/incorrectly computes user ID, or cache serialization/key construction regresses. | User preference/activity disclosure. | Low | Medium | Low/Medium | Current key includes eventId and authenticated userId; no explicit authorization is applied to cached values after retrieval. |
| S19 | SF-3 | CacheService / Redis | D3 Redis | Tampering | Stale cached recommendation results remain after source records change. | Event/attendance mutation succeeds without related key invalidation. | Misleading recommendation output; integrity perception degraded. | High | Low/Medium | Medium | TTL/LRU eviction only; no mutation invalidation evidence. |
| S20 | SF-1 | Frontend / session | REL-02 Browser↔API (flow) | Tampering | CSRF-like cross-site request behavior if cookie auth is added without CSRF defense; current bearer tokens are attached by JS. | Future migration to cookies or browser sends ambient credentials. | Unauthorized state-changing requests. | Low currently | High if session model changes | Low currently / High future | Current auth uses explicit bearer header from localStorage, reducing classic ambient-cookie CSRF; CORS wildcard and credentials setting still require review. No CSRF token mechanism found. |
| S21 | SF-4 | Swagger/OpenAPI routes | P3 Swagger/OpenAPI | Information Disclosure | Basic Auth middleware is mounted at `/api-docs` and `/api-docs/json`, while the Swagger UI and JSON document are registered under `/api/docs` and `/api/docs/json`; the configured middleware paths do not match the registered documentation paths. | Documentation routes are publicly reachable in the deployed service and no provider-level access control compensates. | API schemas and endpoint metadata may be exposed, aiding reconnaissance; the API's data authorization is not bypassed by documentation exposure alone. | High if public routes are reachable | Low/Medium | Medium | Basic Auth credentials are configured, but source path mismatch means protection of the actual routes is not evidenced. Verify mounted runtime paths. |
| S22 | SF-5 | GitHub Actions workflows and secrets | E3 GitHub Actions CI/CD | Spoofing | A leaked deploy-hook URL or `RENDER_DATABASE_URL`, or a compromised/unpinned third-party action, lets an attacker trigger deployments or run migrations as the pipeline. | Attacker reads a secret, compromises a contributor account, or a referenced action changes. | Unauthorized deployment or schema change in production. | Low | High | Medium | Secrets stored in GitHub Secrets; migrate and deploy jobs run only on push to `main` after required jobs. No action SHA pinning, secret scanning or approval gate was identified. |
| S23 | SF-2 | Google Maps script in the browser | E2 Google Maps JavaScript API | Spoofing | A compromised or substituted third-party script runs in the application origin and can read D1 localStorage tokens or alter the UI. The public Maps key can also be abused for quota consumption if unrestricted. | Provider or delivery path compromised, or no CSP/key restrictions in place. | Token theft, UI tampering, unexpected API cost. | Low | High | Medium | Script is loaded over HTTPS from the provider; no CSP, SRI or documented key restrictions identified. |

## 4. Critical Threat Register

Ranking considers exploitability, data sensitivity, impact and likely business consequence. Criticality reflects the current application and academic project context, not a quantified CVSS score.

| Rank | Threat ID | DFD element | Threat | Likelihood | Impact / sensitivity | Exploitability | Business consequence | Priority |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | S08 | P2 REST API | Cross-account event/category IDOR and unauthorized modification/deletion | High | High; user-generated business data | High for authenticated attacker | Data tampering/deletion; trust loss | Critical |
| 2 | S09 | P2 REST API | Attendance can be created/changed for another user | High | High; participation records | High | Fraudulent records and recommendation pollution | Critical |
| 3 | S02 | P2 REST API | No rate limiting on public authentication endpoints | High | High; account/session security | High, readily automatable | Account takeover and service abuse | Critical |
| 4 | S01 | D1 localStorage | JWTs in localStorage; no server revocation/rotation | Medium | High; bearer credentials | Medium; XSS/local access | Persistent account takeover until token expires | High |
| 5 | S05 | D4 Logs | Debug logging can expose auth headers/response bodies | Medium | High; tokens/PII | Medium; requires debug/log access | Token compromise and privacy exposure | High |
| 6 | S16 | D3 Redis | Redis allow list is `0.0.0.0/0` | Medium | Medium/High; cache data/control | Medium if endpoint reachable | Cache compromise and service degradation | High |
| 7 | S13 | P1 Client app | XSS could steal localStorage credentials | Medium | High | Medium; depends on unsafe content sink/dependency | Account compromise and data exfiltration | High |
| 8 | S14 | REL-02 Browser↔API (flow) | Wildcard CORS and credentials configuration | Medium | Low/Medium currently; higher if cookies/origin reflection are introduced | Low with current localStorage bearer model | Cross-origin requests may fail; future session changes could create exposure | Medium |
| 9 | S10 | D2 PostgreSQL | Duplicate attendance due to missing uniqueness/idempotency | High | Medium | High | Data integrity and reporting/recommendation errors | High |
| 10 | S03 | D5 Secrets/config | Single JWT secret is high-value compromise point | Low/Medium | Critical | Medium if secret leakage occurs | Broad token forgery | High |
| 11 | S06 | P2 REST API | Auth endpoints can be abused for resource exhaustion | High | Medium/High | High | Availability degradation and cost increase | High |
| 12 | S15 | P2 REST API | No durable domain audit trail | Medium | Medium | Low to exploit, high investigative effect | Cannot reliably attribute destructive actions | Medium/High |
| 13 | S21 | P3 Swagger/OpenAPI | Swagger/OpenAPI Basic Auth path mismatch | High if routes are public | Low/Medium; API metadata | Low; reconnaissance only | API endpoint structure may be easier to enumerate | Medium |
| 14 | S22 | E3 GitHub Actions CI/CD | Leaked deploy hook / DB secret or unpinned action controls production release | Low | High; production data and code | Medium | Unauthorized deployment or migration | Medium |
| 15 | S23 | E2 Google Maps JavaScript API | Third-party script or unrestricted key in browser origin | Low | High; can read tokens in D1 | Low/Medium | Token theft, UI tampering, quota abuse | Medium |

## 5. Mitigation Plan

Existing controls are listed as context; the proposed work below is not implemented. Validation approaches are recommendations for future code changes.

| Threat ID | Existing mitigation | Recommended mitigation and implementation | Components | Priority | Expected risk reduction | Validation approach | Residual risk |
|---|---|---|---|---|---|---|---|
| S08 | AuthGuard; creator assigned from token only on create. | Add ownership policy/guard or service checks for event/category update/delete; compare persisted `createdById` with `req.user.id`; add explicit admin policy only if roles are introduced. | Event/Category controllers, services, policies, tests. | P0 | High: blocks horizontal unauthorized modifications. | Integration tests: owner succeeds; other user receives 403; verify delete/update never occurs on denied request. | Admin recovery/ownership transfer rules still need product definition. |
| S09 | AuthGuard; referenced user/event existence checks. | Derive `userId` from authenticated principal on attendance create; ignore/reject body userId. Enforce self/organizer/admin policy on update/delete/read endpoints. | AttendanceController/Service/DTO/schemas. | P0 | High: prevents forged participation actions. | Cross-user authorization integration tests for create/update/delete/list. | Organizer/admin permissions need explicit policy and model. |
| S02 | bcrypt; generic login failure response; input validation. | Apply per-IP and per-account throttling with bounded backoff; monitor repeated failures; avoid account lockout denial-of-service. | Auth module, API middleware/guard, config, tests. | P0 | High: reduces automated guessing and credential stuffing volume. | Burst tests verify 429/Retry-After and that valid users recover; test proxy/IP handling. | Distributed botnets and credential reuse remain possible; add MFA/verification if needed. |
| S01 | JWT signature/type/expiry validation; client clears session if refresh fails. | Move refresh token to Secure, HttpOnly, SameSite cookie; short-lived access token in memory; server-side hashed refresh-session record with rotation/reuse detection/revocation and logout. | Auth, Token, User schema/migrations, frontend storage/interceptor, cookie/CORS config. | P0 | High: limits token theft lifetime and enables revocation. | Security tests for rotation, reuse, logout revocation, cookie flags, expired/revoked tokens. | XSS can still act as current user; cookie design introduces CSRF considerations. |
| S05 | Body sanitizer redacts exact `password` and `token` keys. | Stop logging raw headers and response bodies; use allow-listed structured fields; redact Authorization, Cookie, refresh/access token and PII recursively; restrict debug mode and log access. | Logging middleware, logger config, deployment/log platform. | P0 | High: reduces credential/PII leakage. | Unit tests with nested and alternate-case sensitive keys; inspect captured logs for seeded secrets. | Metadata such as IP/URL may remain personal; log retention still needs policy. |
| S16 | Redis used as cache; service address comes from configuration. | Remove public `0.0.0.0/0` allow list; use private network and supported Redis ACL/TLS; rotate credentials if exposure is suspected. | `render.yaml`, Render network/service settings, cache config. | P0 | High if external reachability is currently possible. | External connectivity test should fail; backend connectivity should succeed; verify TLS/auth configuration in provider. | Provider-specific exposure and internal account compromise remain. |
| S13 | React default escaping; Joi/Zod validation; no explicit dangerous sink observed in reviewed files. | Audit render sinks/dependencies; enforce restrictive CSP and security headers; avoid unsafe HTML; sanitize any intentional rich text. | Frontend components, Next config/server headers, dependency review, tests. | P1 | Medium/High: reduces XSS injection and token theft paths. | Static scan plus browser tests with script payloads in event/category fields; verify CSP reports/blocks. | DOM XSS through future code or compromised third-party script can persist. |
| S14 | Protected endpoints require bearer JWT; browser CORS implementation is subject to browser enforcement. | Replace wildcard origin with exact frontend origin allow list; only enable credentials if necessary; verify preflight and production origins. | Backend `main.ts`, env schema/config, deployment settings. | P1 | High: narrows cross-origin browser access. | Integration/browser tests from allowed and disallowed origins; verify credentialed preflight headers. | CORS is not an authorization control; server-side auth/ownership remains essential. |
| S10 | Foreign keys ensure references exist. | Add unique DB constraint on `(userId,eventId)`; translate duplicate insert into stable 409/idempotent response; consider idempotency key for retryable creates. | Prisma schema/migration, AttendanceService/API, tests. | P1 | High for duplicate record integrity. | Migration test; concurrent duplicate registration test proves one row only. | Users may legitimately cancel/re-register; model state transition if history is required. |
| S03 | JWT secret is required from environment and generated in Render Blueprint. | Separate access/refresh signing secrets; establish secret rotation procedure and key identifiers; restrict CI/production secret access and never log values. | TokenService, env schema, Render/GitHub configuration. | P1 | High: compartmentalizes compromise and supports rotation. | Tests for old/new key rotation windows; verify secret absence from repo/build/log output. | Any active signing key compromise remains serious until rotation. |
| S06 | Joi schemas; bcrypt work factor; generic login error. | Apply throttling and request/body limits; monitor abuse; set resource budgets and consider signup verification if threat warrants. | Backend bootstrap/auth, ingress/provider settings, alerts. | P1 | Medium/High: limits request amplification. | Load/abuse tests, oversized body tests, verify normal use unaffected. | Layer-7 distributed attacks may require provider WAF/CDN controls. |
| S15 | HTTP logs record method, URL, IP, user agent and status. | Add append-only domain audit events for sensitive mutations with actor ID, action, resource ID, timestamp, outcome; protect access and retention; never store tokens/secrets. | Audit module/storage, mutation services, operational runbooks. | P2 | Medium: improves accountability and incident response. | Verify audit event emitted for allowed action and denied action; confirm no secret fields. | Audit store can be tampered with by privileged operators unless independently protected. |
| S21 | Swagger credentials are configured in environment, but middleware and registered route paths differ in source. | Mount Basic Auth on the exact Swagger UI and JSON routes (including any generated assets/spec paths), or disable public documentation outside development. Confirm the effective paths after global-prefix/versioning behavior. | `backend/src/configs/swagger.config.ts`, bootstrap, deployment config. | P1 | Medium: prevents unauthenticated API schema reconnaissance when docs are not intended to be public. | Request UI, JSON spec, and static Swagger assets without credentials; verify 401, then verify valid credentials permit access. | Public endpoint names may still be inferred from client code; this does not replace API authorization. |
| S22 | Secrets in GitHub Secrets; release jobs gated on required jobs and `main`. | Pin actions to commit SHAs; add required reviewers/environment protection for production jobs; give the migration credential least privilege; enable secret scanning; rotate hooks if exposure is suspected. | `.github/workflows/*.yml`, repository settings, Render settings. | P1 | Medium/High: narrows who and what can reach production. | Review workflow permissions; verify production job requires approval; confirm all actions use SHAs. | Compromise of a maintainer account with approval rights remains. |
| S23 | Public key is not treated as secret; HTTPS script delivery. | Restrict the Maps key by HTTP referrer and API; add CSP limiting `script-src`/`connect-src` to required hosts; load via the official loader only; monitor quota. | `frontend/src/context/GoogleMapsContex.tsx`, Next.js headers, Google Cloud console. | P1 | Medium: limits script injection and key abuse. | Browser test that CSP blocks unlisted script hosts; verify key rejects other origins. | A compromise of the provider itself remains outside project control. |

## 6. Security Controls Assessment

| Control | Assessment | Evidence / gap |
|---|---|---|
| Authentication | **Implemented, with gaps** | JWT access/refresh and bcrypt. Tokens share one secret; refresh is not rotated/revoked server-side; invalid tokens map to 400 in some paths; no rate limiting. |
| Authorization and RBAC | **Partial / inadequate for object ownership** | AuthGuard establishes identity. No roles model. Event/category/attendance ownership enforcement is absent on several operations per code and identity documentation. |
| Session management | **Partial** | Client localStorage; access 1 day and refresh 7 days per Render config; refresh endpoint issues access token but reuses refresh token; logout is client-side only; no revocation/session table. |
| Input validation | **Implemented in relevant API paths** | Joi schemas and UUID validation. Validation is not a substitute for authorization or DB uniqueness; schema coverage should be reviewed route-by-route. |
| Output encoding | **Framework default behavior** | React escapes normal text rendering; no explicit output-encoding policy or test evidence for every rendering sink. Inspect for unsafe HTML usage before claiming universal XSS prevention. |
| SQL injection prevention | **Strong for observed query paths** | Repositories use Prisma delegate methods and parameterized ORM filters; no raw SQL was identified in reviewed application code. Reassess if raw queries are added. |
| XSS prevention | **Partial / unverified** | React default escaping helps; user content is stored. No CSP/security-header policy identified in reviewed configuration; third-party Maps script adds supply-chain/browser exposure. |
| CSRF protection | **No dedicated CSRF token found** | Current API auth uses explicit bearer header sourced from localStorage rather than ambient cookies, reducing classic CSRF exposure. CORS is wildcard with credentials true and needs correction. If cookie auth is adopted, add SameSite and CSRF protection appropriate to endpoint design. |
| Secure API communication | **Environment-dependent** | Render production normally provides HTTPS at platform edge per SRS, but repository does not enforce HTTPS redirects/HSTS. Local Compose uses HTTP. Verify deployed edge settings. |
| Secrets management | **Partial** | Environment variables, GitHub Secrets and Render generated JWT secret are configured. No evidence of secret scanning, rotation workflow, managed vault, or access review. |
| Encryption at rest and in transit | **Not fully verified** | HTTPS production is asserted in SRS but edge config not in repository. DB/cache encryption-at-rest is provider-specific and not shown in `render.yaml`. Do not claim without provider evidence. |
| Logging and audit trails | **Partial / risky** | HTTP logs include IP/user-agent/URL/status; debug logs all headers and response body; sanitizer covers only body keys exactly named password/token. No durable business audit trail or central retention is defined. |
| Rate limiting | **Not implemented in reviewed app** | No throttling package/config in backend dependencies/source. Auth endpoint brute force and API resource abuse risk. |
| Dependency security | **Partial** | Lockfiles and GitHub CI build/test exist. No dependency vulnerability scanning, Dependabot configuration, SBOM, license/security gate, or action SHA pinning was identified. Version ranges in package manifests are broad but lockfiles pin installs. |
| Access control for sensitive resources | **Partial** | Authentication is enforced; ownership authorization is missing for several resource mutations. Basic Auth middleware is configured for Swagger, but source mounts `/api-docs...` while routes are registered at `/api/docs...`; protection of the actual docs routes is not demonstrated and should be verified/fixed. |

## 7. Security Recommendations

### P0 — Address before broader use

1. Enforce ownership and self-attendance authorization at the backend service boundary; do not rely on client UI hiding controls.
2. Add login/signup/refresh rate limiting and monitoring.
3. Stop logging raw headers and response bodies; expand redaction and restrict debug logging.
4. Restrict Redis to backend/private network and verify Redis authentication/TLS; remove broad public allow-list exposure.
5. Add attendance uniqueness and define idempotent duplicate behavior.
6. Confirm HTTPS, database encryption-at-rest, and backup access controls with the hosting provider; record evidence rather than assuming them.

### P1 — Harden identity and browser/API boundaries

7. Move refresh sessions to revocable, rotated server-side sessions; shorten access-token lifetime and separate signing keys.
8. Replace wildcard CORS with explicit production origins and review credential handling.
9. Add CSP and security headers; audit user-content rendering and third-party script policy.
10. Add dependency vulnerability scanning, automated update review, secret scanning, and pin GitHub Actions to immutable SHAs.
11. Standardize authentication failures to 401 and ensure the client refreshes only on actual expired/invalid access-token responses.

### P2 — Improve detection and governance

12. Add structured domain audit events for sensitive writes and administrative actions.
13. Define and implement security log retention, access review, and incident credential-rotation procedures.
14. Add security-focused integration tests for IDOR, mass assignment, token replay/revocation, CORS, rate limits, logging redaction, and duplicate attendance.
15. Review public Maps key restrictions, quotas, and allowed APIs; treat it as a public identifier, not a secret.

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
- [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)
- [`render.yaml`](../render.yaml), [`docker-compose.yaml`](../docker-compose.yaml)
- [`frontend/src/lib/api/client.ts`](../frontend/src/lib/api/client.ts)
- [`frontend/src/lib/storage/tokenStorage.ts`](../frontend/src/lib/storage/tokenStorage.ts)
- [`frontend/src/context/GoogleMapsContex.tsx`](../frontend/src/context/GoogleMapsContex.tsx)
- [Backend CI/CD workflow](../.github/workflows/backend.yml) and [frontend CI/CD workflow](../.github/workflows/frontend.yml)
- [`IDENTITY_MANAGEMENT.md`](IDENTITY_MANAGEMENT.md), [`DATA_MODEL.md`](DATA_MODEL.md)
