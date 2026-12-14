# Analytics Model — FourCast EMS

This document defines an implementation-ready product analytics model for the Event Management System. It is based on the SRS and current frontend/backend flows. **Analytics collection is not implemented in the repository:** no analytics SDK, event endpoint, event table, warehouse, dashboard or external analytics service was found. Metrics and events below are proposed unless explicitly marked as derivable from current PostgreSQL records.

## 1. Analytics Architecture Overview

### Purpose

Measure account activation, event discovery and creation, attendance conversion, category usage, recommendation engagement, and reliability of key user journeys. The goal is to assess requirements and product outcomes, not to collect credentials, user-generated text, or precise location for behavioral profiling.

### Current state

- Frontend feature hooks call API services and TanStack Query. They currently update UI/cache but do not emit analytics events.
- Backend controllers/services create and retrieve account, event, category and attendance records. HTTP middleware logs operational request metadata, but those logs are not a product analytics pipeline.
- PostgreSQL contains current business entities and timestamps. It does not contain historical page views, search actions, form starts, recommendation impressions, or funnel-step events.
- Redis caches recommendations; it is not an analytics store. No external analytics service was found in package manifests or deployment configuration.
- SRS documents functional requirements and success conditions, but there is no configured dashboard/reporting layer.

### Proposed collection architecture

A privacy-minimized first-party event collector should receive allow-listed client interaction events and selected server-confirmed outcome events. Client events represent views/attempts; backend events should be authoritative for successful registration, event/category changes, and attendance changes. A shared `event_id` can deduplicate client/server reports only when both refer to the same action; do not infer success from a button click.

Recommended initial flow: frontend instrumentation and backend domain hooks → validated `/analytics/events` endpoint or server-side event publisher → append-only analytics store/table with bounded retention → scheduled/daily aggregation → dashboard. No specific vendor, warehouse, queue, or managed service is selected by this document. For the initial scale, a PostgreSQL analytics table may be adequate, but separating analytics storage from transactional queries should be revisited as volume grows.

## 2. Functional Metrics Catalog

The dimensions below are either directly supported by current data or proposed. `actor_id` should be a pseudonymous internal identifier, not email/name. A user role dimension is **not supported** by the current data model: there is no role column, and “attendee”/“organizer” are use-case labels, not persisted roles. Organization/team dimension is not present. Do not collect these dimensions until the domain model supports them and the purpose is approved.

| ID | Metric | Description / business purpose | Formula | Unit | Event or data source | Dimensions | Requirement | Frequency / aggregation | Target or expected value |
|---|---|---|---|---|---|---|---|---|---|
| M01 | Registration completion rate | Measures signup friction. | distinct sessions with `registration_succeeded` / distinct sessions with `registration_started` | % | Proposed client start + server success events, joined by `session_id` | time period, client version; proposed pseudonymous session | FR-AUTH-1 | Daily; cohort conversion | Not defined |
| M02 | Login success rate | Measures authentication journey success. | unique login attempts with `login_succeeded` / unique `login_attempted` attempts | % | Proposed login attempt/success/failure events joined by `attempt_id` | time, failure class (allow-listed) | FR-AUTH-2 | Daily; ratio | Not defined |
| M03 | First-event activation rate | Measures whether newly registered accounts create an event. | new users with first event created within 3 minutes / new registered users | % | `users.createdAt` + `events.createdAt` can support coarse calculation; instrumentation improves journey timing | account-age cohort, time; actor pseudonym | FR-AUTH-1, FR-EVT-1, NFR-18 | Daily/weekly cohort | SRS NFR-18 says onboarding under 3 minutes; target population/formula needs product agreement |
| M04 | Time to first event | Identifies onboarding delay. | median(`event_created.occurred_at` − `registration_started.occurred_at`) for the same session | seconds | Proposed client registration-start + server event-created events; DB timestamps approximate only the interval after the user row is created | cohort, time | FR-AUTH-1, FR-EVT-1, NFR-18 | Weekly; median and p90 | NFR-18: under 3 minutes; use the defined start and end events |
| M05 | Event creation success rate | Measures reliability/usability of organizer creation flow. | unique create `attempt_id`s with `event_created` / unique `event_create_submitted` attempt IDs | % | Proposed submit + server `event_created`; DB row count alone cannot show failed attempts | time, category-present, location-present, client version | FR-EVT-1 | Daily; ratio | Not defined |
| M06 | Event edit completion rate | Measures successful management of events. | unique update `attempt_id`s with `event_updated` / unique `event_update_submitted` attempt IDs | % | Proposed submit + server `event_updated` | time, changed-field group (not values) | FR-EVT-5 | Weekly; ratio | Not defined |
| M07 | Event list engagement | Measures event discovery usage. | distinct list views and event-card opens per active session | count / ratio | Proposed `event_list_viewed`, `event_detail_opened` | time, page-size band, category filter (ID or coarse category) | FR-EVT-2 | Daily/weekly; counts and opens/views | Not defined |
| M08 | Search/filter utilization | Measures discoverability feature adoption. | list sessions with search/filter/sort applied / list sessions | % | Proposed search/filter event; current API query logs are not a reliable product event source | time, filter type, sort field/order; omit raw query | FR-EVT-3 | Weekly; ratio by filter type | Not defined |
| M09 | Event detail conversion to attendance | Measures event interest conversion. | unique sessions with attendance success for the opened event / unique sessions with a detail view for that event | % | Proposed detail and server attendance success events, joined by `session_id` and event pseudonym | time, category, location-present; event pseudonym | FR-EVT-4, FR-ATT-1 | Weekly; funnel conversion | Not defined |
| M10 | Attendance registration volume | Measures participation activity. | successful attendance create operations | registrations | Attendance rows can provide current/history counts while rows remain; proposed domain events preserve history after deletion | time, event category, event ID pseudonym | FR-ATT-1 | Daily/weekly; count | Not defined |
| M11 | Attendance cancellation rate | Helps assess event commitment and registration quality. | cancellations / registrations in cohort, with defined observation window | % | Attendance rows are deleted on cancellation; proposed `attendance_cancelled` event required for historical denominator | time, category, days-to-event band | FR-ATT-3 | Weekly; cohort ratio | Not defined |
| M12 | Category adoption | Measures use of classification in events. | events with non-null categoryId / all created events | % | Current PostgreSQL Event/Category data | time, category ID; category name only if approved | FR-CAT-1, FR-CAT-2, FR-EVT-1 | Weekly; ratio and counts | Not defined |
| M13 | Map location completion rate | Measures map-assisted event setup. | event create successes with coordinates / event create successes | % | Current Event latitude/longitude presence can approximate; proposed map-picker success event identifies the feature path | time, coordinates-present; no raw coordinates in analytics | FR-EVT-7 | Weekly; ratio | Not defined |
| M14 | Recommendation engagement rate | Measures relevance of similar-event feature. | unique impression IDs with an open / unique impression IDs displayed | % | Proposed per-item impression and open events; API request/cache logs alone do not prove items were shown | time, rank band, category; event IDs pseudonymized | FR-REC-1 | Weekly; ratio by rank band | Not defined |
| M15 | Events per active organizer | Measures how frequently active organizers use event creation. | events created in period / distinct organizers who created at least one event in that period | events per organizer | Current `Event.createdAt` and `Event.createdById`; deleted events are not retained, so this is a current-record approximation unless creation events are added | time, category (optional); no direct user identifiers in reports | FR-EVT-1 | Weekly/monthly; average with median for skew | Not defined |

**Target interpretation:** M04 relates to the SRS NFR-18 onboarding target. Confirm its timing boundary and population before treating it as a KPI. NFR-7 is a performance requirement measured operationally; it belongs in [Monitoring Model O14](MONITORING_ALERTING_MODEL.md#2-operational-metrics-catalog), not this product metrics catalog. No target or baseline is defined for the other product metrics.

## 3. Functional Requirements Mapping

| Functional requirement | Feature | Metrics | Business value | Success measurement |
|---|---|---|---|---|
| FR-AUTH-1 | Account registration | M01, M03, M04 | Reduce signup friction and activate organizers/attendees. | Registration completion and time from registration to first event. |
| FR-AUTH-2 | Login | M02 | Ensure users can reliably return to the service. | Successful login share; segment failures only by safe failure class. |
| FR-EVT-1 | Create event | M03, M04, M05, M13, M15 | Get organizers to publish usable event listings. | First-event activation, create completion, location-coordinate completion, events per active organizer. |
| FR-EVT-2 | Browse events | M07 | Help users discover available events. | List-to-detail activity and sessions with event interaction. |
| FR-EVT-3 | Search/filter/sort | M08 | Improve discovery of relevant listings. | Adoption by filter type and downstream detail opens. |
| FR-EVT-4 | View event details | M07, M09 | Provide information needed to decide to attend. | Detail views and conversion to attendance registration. |
| FR-EVT-5 | Edit event | M06 | Enable organizers to keep event information current. | Successful updates / update submissions. |
| FR-EVT-6 | Delete event | No dedicated catalog metric | Measure removals only if operational/product need is confirmed. | Proposed deletion count; do not infer satisfaction from deletes. |
| FR-EVT-7 | Map-based location | M13 | Measure adoption and reliability of location selection. | Successful event creations with coordinates; proposed picker completion event. |
| FR-CAT-1 | Create category | M12 | Evaluate whether organizers classify events. | Category creation count and categorized-event share. |
| FR-CAT-2 | List/view/edit categories | M12 | Understand whether category metadata supports discovery. | Category views/edits would require proposed instrumentation; adoption metric uses event data. |
| FR-CAT-3 | Delete unused category | No dedicated catalog metric | Monitor operation outcome only if needed. | Proposed success/failure count; current DB state cannot preserve deleted-category history. |
| FR-ATT-1 | Register attendance | M09, M10 | Measure conversion from interest to participation. | Detail-to-registration conversion and registration count. |
| FR-ATT-2 | View attendances | No dedicated catalog metric | Understand participant-list/history usage if needed. | Proposed view events; avoid collecting other attendee identifiers into analytics. |
| FR-ATT-3 | Update/cancel attendance | M11 | Assess cancellations and registration reliability. | Cancellation cohorts; requires append-only cancellation events because DB row is deleted. |
| FR-REC-1 | Similar events | M14 | Evaluate recommendation usefulness. | Impression-to-open rate by rank band. |
| FR-REC-2 | Recommendation caching | Operational metric O14 in Monitoring Model | Caching affects performance, not a user-facing product outcome by itself. | Monitor cache hit/miss and warm-request latency against NFR-7; do not count this as product adoption. |

## 4. Analytics Event Model

### 4.1 Common event envelope (proposed)

Every event should include: `event_id` (random UUID for deduplication), `event_name` (allow-listed), `occurred_at` (UTC), `schema_version`, `source` (`web` or `api`), `session_id` (random, short-lived), optional pseudonymous `actor_id`, and approved properties from the catalog below. Generate an `attempt_id` for form/login attempts that need to be joined to an outcome; validate it as correlation metadata, not as an authorization or idempotency token. Server-confirmed outcomes may carry a validated session/attempt context from the initiating request. Derive environment/app version from trusted deployment metadata, not arbitrary client input.

Do not collect email, name, password, access/refresh tokens, raw search text, event title/description, exact address, or latitude/longitude. Use event/category pseudonyms or coarse category IDs when analysis requires them. Role and organization are unsupported by the current schema; do not infer them from behavior.

### 4.2 Proposed event catalog

| Event | Trigger | Source component | Properties / required dimensions | Metrics |
|---|---|---|---|---|
| `registration_started` | User opens registration flow or begins submission (define one consistent trigger). | Frontend auth page/form | event_id, time, session_id, client version | M01 |
| `registration_succeeded` | Backend user row and token response successfully created. | AuthService/domain event | pseudonymous actor_id, time, session_id | M01, M03, M04 |
| `login_attempted` | Login form submitted. | Frontend auth form | event_id, attempt_id, time, session_id | M02 |
| `login_succeeded` | Credentials verified and token issuance succeeds. | AuthService | attempt_id, actor_id, time, session_id | M02 |
| `login_failed` | Login fails. | AuthService | attempt_id, safe failure class only; never email/password | M02 |
| `event_list_viewed` | Event list result is successfully displayed. | Frontend event page/hook | session_id, result-count band, page-size band, filter types | M07, M08 |
| `event_search_used` | Search/filter/sort is applied and results rendered. | Frontend event filters | filter type, sort field/order; omit raw query | M08 |
| `event_detail_opened` | Event detail successfully rendered. | Frontend event detail | pseudonymous event ID, category ID/coarse category, session_id | M07, M09 |
| `event_create_submitted` | User submits event form. | Frontend event form | `attempt_id`, session_id, category-present, location-present; no form text | M05 |
| `event_created` | Backend persists new event successfully. | EventService/domain event | `attempt_id`, actor_id, session_id from validated analytics context, pseudonymous event ID, category ID, coordinates-present, time | M03–M05, M12, M13; Funnel A |
| `event_update_submitted` | User submits event changes. | Frontend event form | `attempt_id`, session_id, changed-field group; no values | M06 |
| `event_updated` | Backend update succeeds. | EventService/domain event | `attempt_id`, actor_id, event pseudonym, changed-field group; no values | M06 |
| `category_created` | Backend category create succeeds. | CategoryService/domain event | actor_id, pseudonymous category ID, time | M12 |
| `map_location_selected` | User confirms map result and form receives valid address/coordinates. | LocationPicker frontend | success flag, provider error class; never exact coordinates/address | M13 |
| `attendance_registered` | Backend attendance row is successfully created. | AttendanceService/domain event | actor_id, session_id from validated analytics context, event pseudonym/category, time | M09, M10; Funnel B |
| `attendance_registration_submitted` | User submits the attendance action before the API result is known. | Frontend attendance mutation | session_id, event pseudonym; no submitted user ID | Funnel B |
| `attendance_cancelled` | Backend successfully deletes/cancels attendance. | AttendanceService/domain event | actor_id, event pseudonym/category, days-to-event band | M11 |
| `recommendation_impression` | A recommendation card is visibly rendered; emit one event per item, not per API response. | Frontend SimilarEvents | random `impression_id`, source and recommended event pseudonyms, rank band, coarse category | M14 |
| `recommendation_opened` | User opens a recommended event. | Frontend recommendation card | matching `impression_id`, source/recommended event pseudonyms, rank band | M14 |

For outcome events (`*_succeeded`, `event_created`, `attendance_registered`), the backend is authoritative. Client-generated attempt/view events describe UX progression only. Server and client events need a shared event ID only when they represent the same action; otherwise count them as separate funnel steps. Cache hit/miss and latency must be collected through operational instrumentation (see Monitoring Model O13–O14), not the product analytics event collector.

## 5. Funnel Analysis

Funnels are proposed because there is no current event collector. Define a sessionization window before comparing results; the illustrative formulas below count unique sessions per reporting cohort.

### Funnel A — Registration to first event (FR-AUTH-1, FR-EVT-1, NFR-18)

**Objective:** measure whether a newly registered user can reach first-event activation and whether the SRS three-minute onboarding target is met.

```mermaid
flowchart LR
    A[registration_started] --> B[registration_succeeded]
    B --> C[event_create_submitted]
    C --> D[event_created]
```

- **Entry:** `registration_started`.
- **Steps:** registration started → registration succeeded → event creation submitted → event created.
- **Exit/conversion:** first `event_created` attributed to the newly registered actor/session.
- **Conversion:** unique sessions reaching `event_created` within three minutes of `registration_started` / unique sessions with `registration_started`.
- **Drop-off at step n:** unique sessions reaching step n but not n+1 / unique sessions reaching step n.
- **Dimensions:** time cohort, client version, category-present/location-present; short-lived `session_id` for joining. Do not require a user identifier for the funnel. No role/organization dimension.
- **Interpretation:** high registration completion but low first-event conversion indicates post-signup discovery/form friction. Compare median/p90 from the registration-start event to the first successful event creation with NFR-18.

### Funnel B — Event discovery to attendance registration (FR-EVT-2/3/4, FR-ATT-1)

**Objective:** understand whether users can find an event and register interest.

```mermaid
flowchart LR
    A[event_list_viewed] --> B[event_detail_opened]
    B --> C[attendance registration submitted]
    C --> D[attendance_registered]
    A -. optional .-> S[event_search_used]
    S -. returns to list .-> A
```

- **Entry:** successful `event_list_viewed`.
- **Steps:** list displayed → event detail opened → attendance submission → server-confirmed attendance registration. Search/filter is an optional branch, not a required step.
- **Exit/conversion:** `attendance_registered` for the opened event.
- **Conversion:** unique sessions with `attendance_registered` after a detail view / unique sessions with `event_list_viewed`.
- **Drop-off:** sessions reaching each step but not the next / sessions reaching that step.
- **Dimensions:** time, filter type, coarse category, result-count band, event pseudonym. Avoid precise location and raw search terms.
- **Interpretation:** low list-to-detail may indicate relevance/UX issues; detail-to-registration drop-off may indicate insufficient event information or registration friction. Segment only where counts protect privacy.

## 6. Analytics Data Processing

| Stage | Proposed behavior |
|---|---|
| Event collection | Emit UI events at meaningful user-visible transitions and server events only after successful domain operations. Prefer a first-party API or server publisher. Do not use request logs as a substitute for product events. |
| Event validation | Validate event name against allow-list, schema version, timestamp bounds, property types, size limits and allowed dimensions. Strip unknown properties; reject tokens, emails, raw content, coordinates and other unapproved payload fields. |
| Duplicate handling | Require UUID `event_id`; store with unique constraint; repeated delivery is idempotently ignored. Apply dedupe window and source attribution; do not dedupe distinct user actions merely because payloads match. |
| Aggregation | Build daily/weekly counts, ratios, medians/percentiles, cohorts and funnel step conversion. Preserve numerator/denominator definitions and time zone (UTC). Use server-confirmed events for successful outcomes. |
| Historical retention | No current analytics retention policy exists. Before launch, obtain privacy/product approval and set a justified maximum retention period, deletion/anonymization policy, access controls and backup expiry. Do not retain raw event streams indefinitely by default. |
| Reporting / visualization | No dashboard is currently configured. Proposed initial dashboards: activation funnel, discovery-to-attendance funnel, feature adoption, recommendation engagement/cache performance. Provide low-volume suppression and role-based access if user-level drilldown is ever approved. |

Analytics should be isolated from request-serving hot paths or use bounded asynchronous delivery. If events are stored in the transactional database initially, use a separate table/schema, retention job, query limits, and operational alerts so analytics cannot impair core writes.

## 7. Recommendations

| Priority | Recommendation | Reason |
|---|---|---|
| P0 | Approve analytics purpose, privacy basis, event properties, retention, access and deletion policy before collecting user-level data. | No policy or retention period is defined. |
| P1 | Instrument server-confirmed registration/event/category/attendance outcomes plus client view/attempt events. | Current PostgreSQL snapshots cannot represent failed attempts, views, deleted attendance history or funnels. |
| P1 | Add validated allow-listed event envelope, UUID deduplication, schema versioning, payload limits and sensitive-field rejection. | Prevents duplicate counts, schema drift and accidental collection of secrets/PII. |
| P1 | Add a minimal dashboard for activation, discovery-to-attendance and recommendation engagement. | No current reporting/presentation layer exists. |
| P1 | Add instrumentation for Redis cache hit/miss and recommendation latency tied to NFR-7. | Current implementation does not expose cache effectiveness metrics. |
| P2 | Establish baseline periods before setting targets for metrics without SRS targets. | No usage history or target thresholds exist. |
| P2 | Review analytics storage volume and isolate aggregation from transactional request paths. | Avoids analytics queries affecting PostgreSQL-backed product behavior. |
| P2 | Do not add role/organization dimensions until those entities/attributes exist and the need is approved. | Current model has no persisted role or organization. |
| P3 | Consider external analytics or warehouse only after evaluating privacy, data residency, access controls, cost and export/deletion support. | No vendor is currently selected or configured. |

## 8. Source References

- Requirements and NFR targets: [`SRS.md`](SRS.md)
- Current domain data: [`DATA_MODEL.md`](DATA_MODEL.md), [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)
- Event hooks: [`frontend/src/hooks/api/useEvents.ts`](../frontend/src/hooks/api/useEvents.ts)
- Attendance hooks: [`frontend/src/hooks/api/useAttendance.ts`](../frontend/src/hooks/api/useAttendance.ts)
- Auth hooks: [`frontend/src/hooks/api/useAuth.ts`](../frontend/src/hooks/api/useAuth.ts)
- Category hooks: [`frontend/src/hooks/api/useCategories.ts`](../frontend/src/hooks/api/useCategories.ts)
- Recommendation and cache implementation: [`backend/src/modules/event/recommendation/event-recommendation.service.ts`](../backend/src/modules/event/recommendation/event-recommendation.service.ts), [`backend/src/modules/cache/cache.service.ts`](../backend/src/modules/cache/cache.service.ts)
- Operational HTTP logging (not product analytics): [`backend/src/middlewares/logging.middleware.ts`](../backend/src/middlewares/logging.middleware.ts)
