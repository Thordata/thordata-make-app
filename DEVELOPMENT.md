# Thordata Make App Development and Implementation Plan

> **Runtime catalog revision, 2026-11-21:** The user's new SDK operations endpoint replaces every fixed-seven scraper scope statement in this original plan. Scraper options and scalar parameter forms now load through native RPCs, and fresh catalog/schema identity checks precede each submission. Historical snapshots are regression fixtures only. After the initial test implementation, the user explicitly authorized production package synchronization ahead of their production API update. API rollout and complete cloud acceptance remain pending. See `docs/DYNAMIC-SCRAPERS.md` and `docs/PRODUCTION-PACKAGE.md`.

> **For agentic workers:** Use the `executing-plans` skill to implement this plan task by task in the existing checkout. Track work with the checkboxes below. Work on `main`; do not create a worktree or another branch. Implementation is authorized; publication is a separate step.

> **Native-only revision, 2026-11-20:** The user's Make Free account blocks custom IML function creation. The user explicitly chose a version without custom functions. This supersedes every optional custom-function dependency below: both deployed manifests must have an empty function component map, and all communication expressions must use documented built-ins. Local JavaScript remains build/test tooling only. Validate request-less guards, regex expressions, JSON conversion, and output mapping in the actual Free account before declaring native execution verified. Do not change product scope, endpoint isolation, language requirements, or data preservation to bypass this constraint.

**Goal:** Deliver two independently deployable Make Custom App packages for Thordata SERP and Web Scraper: one using test APIs and one using production APIs, with English application code and complete Unicode data preservation.

**Architecture:** One shared source tree generates two applications with fixed endpoint profiles and independent Make identities. Make JSON/IML communication definitions call Thordata directly; local build tools generate forms, request mappings, output interfaces, and release archives. Scraping uses separate submission, status, and result modules so long-running tasks can resume across scenario executions.

**Tech stack:** Make Custom Apps, Make Apps Editor, JSON/IML, JavaScript ESM for local tooling, Node.js 22 or newer for the build/test toolchain, Node's built-in test runner, and Python 3.11 or newer with the standard-library `zipfile` module for archive creation. These are local development dependencies, not a Node.js or Python runtime inside Make.

**Date:** 2026-11-20.

**Status:** Native-only local code and two-package builds are implemented. Native expression probes passed on the Free account. Complete deployed-module and scraper end-to-end acceptance remains pending; see docs/IMPLEMENTATION-STATUS.md.

## 1. Requirements and scope

| ID | Requirement | Acceptance evidence |
| --- | --- | --- |
| R1 | Develop only under `make` | Repository diff and release paths |
| R2 | Use the existing `main` branch without a new worktree | Branch and worktree status |
| R3 | English application source, comments, interface text, and authored errors | Source/artifact language checks and manual text review |
| R4 | Preserve Chinese and other Unicode in user inputs and retrieved data | Round-trip regression tests and Make execution evidence |
| R5 | Support SERP and Web Scraper | Five working modules with recorded test scenarios |
| R6 | Deliver a test API package and a production API package | Two extracted app trees, two ZIP archives, checksums, manifests |
| R7 | Prevent accidental cross-environment requests | Profile tests, generated-artifact scans, download validation, separate deployment bindings |
| R8 | Reuse existing integration behavior where applicable | Contract tests based on the n8n/SDK protocol and schemas |
| R9 | Preserve task IDs and avoid duplicate submissions | Submission uncertainty and recovery tests |
| R10 | Make the application usable without writing HTTP requests | Engine/product forms, API Key connection, output mapping, English setup guide |

Version 0.1.0 targets the 34 SERP engines and seven scraper operations already represented in the repository. They are a versioned supported set, not a promise that every future upstream product will work automatically. A smaller subset is used during initial implementation, but the two final packages must have the same complete supported set.

Dataset purchasing, proxy management, Web Unlocker, billing, arbitrary scraper execution, automatic SERP pagination, and a one-step blocking scraper are outside this release. Official directory submission follows application completion as a separate publishing step.

## 2. Language and data boundaries

### 2.1 English-only authored content

English is required for source files, comments, filenames, exported identifiers, package metadata, Make labels/descriptions, field hints, validation messages, error messages, sample interface labels, release notes, and new documentation. The user requirement overrides the workspace preference for Chinese comments.

Normalized schema labels and help text must be English. Request schema endpoints with `lang=en` where supported, then validate the result; a locale query alone is not proof of an English schema. Translation belongs in a reviewed build-time overlay, not an LLM call during scenario execution.

Do not hide Chinese application text behind `\uXXXX`, HTML entities, escaped JavaScript strings, or `String.fromCodePoint`. Language validation must inspect decoded text as well as source bytes. A character scan detects Han text; a human review additionally checks that other authored prose is English.

### 2.2 Unicode business data

The following are data, not application prose: search queries, target URLs, titles, descriptions, company names, user-provided JSON values/keys, and downloaded records. Preserve them without translation, trimming of meaningful result text, Unicode normalization, transliteration, or filtering. JSON escaping is acceptable only if decoding restores the same string. Request transport must use UTF-8 correctly.

Data tests should cover Han characters, mixed English/Chinese, supplementary-plane characters, emoji, quotes, line breaks, and non-Latin object keys. Use explicitly designated fixture files rather than Chinese literals in implementation source. These fixtures are not shipped in either application package.

Authored error summaries remain English even if an upstream error message is Chinese. Classify using documented status/code fields and retain only safe structured diagnostics; do not concatenate arbitrary upstream prose into an application error. Business records returned by a successful operation retain their original language.

The existing Chinese `RESEARCH.md` remains a historical internal reference and is excluded from both release archives. This document and all new package-facing documentation are English.

## 3. Repository and artifact layout

All paths in the following layout are relative to the explicit root `make`.

```text
make/
  AGENTS.md
  RESEARCH.md
  DEVELOPMENT.md
  README.md
  CHANGELOG.md
  .gitignore
  package.json
  package-lock.json
  config/
    test.json
    production.json
    release.json
  schemas/
    serp.schema.json
    web-scraper.schema.json
    schema-lock.json
    labels.en.json
  src/
    catalog/engines.json
    catalog/scrapers.json
    contract/connection.json
    contract/modules.json
    contract/errors.json
    interface/serp.json
    interface/scrapers.json
    make-template/
  tools/
    profiles.mjs
    schema.mjs
    generate.mjs
    build.mjs
    validate.mjs
    check-language.mjs
    package.py
    verify-artifacts.mjs
    smoke.mjs
  tests/
    profiles.test.mjs
    schema.test.mjs
    connection.test.mjs
    serp.test.mjs
    scraper-submit.test.mjs
    scraper-status.test.mjs
    scraper-results.test.mjs
    universal.test.mjs
    unicode.test.mjs
    artifacts.test.mjs
    fixtures/protocol/
    fixtures/unicode/
    fixtures/invalid/
  blueprints/
    serp-to-sheet.template.json
    scraper-submit.template.json
    scraper-collect.template.json
  deployments/
    README.md
    test.local.json
    production.local.json
  docs/
    SETUP.md
    API-CONTRACT.md
    TESTING.md
    RELEASE.md
    evidence/
  build/
    test/app/
    production/app/
  dist/
    thordata-make-test-0.1.0/
    thordata-make-production-0.1.0/
    thordata-make-test-0.1.0.zip
    thordata-make-production-0.1.0.zip
    SHA256SUMS
```

`src/make-template` contains the official Make Apps Editor export structure captured during the first platform task. Preserve its actual metadata filenames and component directories; do not invent a manifest format. Native communication/parameter/interface files use the names exported by Make, such as `<module-name>.communication.iml.json`.

The build tools transform the shared definitions and profile into those native component files. Generated app code lives under `build/<environment>/app`; do not maintain two hand-edited copies of business logic. Changes made in Make during debugging must be brought back into the shared source and regenerated.

Ignore dependencies, build outputs, archives, local deployment bindings, credentials, and raw live-run evidence. Keep reviewed, redacted evidence summaries and fixtures under version control. Release files are retained locally under `dist`; committing them is not required to deliver them to the user.

## 4. Two-package contract

| Property | Test | Production |
| --- | --- | --- |
| Build profile | `test` | `production` |
| Display name | `Thordata Test` | `Thordata` |
| Proposed app slug stem | `thordata-test` | `thordata` |
| Connection label | `Thordata Test API Key` | `Thordata API Key` |
| Archive | `thordata-make-test-0.1.0.zip` | `thordata-make-production-0.1.0.zip` |
| API hosts | Test hosts only | Production hosts only |
| Release channel | Internal/private testing | Production/private until publication |

Make assigns or validates the actual app identifiers, potentially with a suffix. Capture the real identifiers in separate local deployment bindings; do not assume the proposed slug is available. Component logical names stay identical across the two apps, while their owning app identities and saved connections remain separate.

A package means a ZIP containing an official local Make app project plus English installation instructions, environment-specific blueprints, and a release manifest. It is not an npm runtime package or a claimed one-click ZIP import. Installation uses the supported Make Apps Editor deployment flow from the extracted project. End users normally install the deployed app through its invitation link.

Each extracted release contains:

```text
app/makecomapp.json
app/<official exported components>
blueprints/<environment-specific scenario templates>
README.md
CHANGELOG.md
release-manifest.json
```

Release manifests record environment, package version, supported engine/scraper IDs, schema digests, logical module IDs, file checksums, source commit, and whether source changes were present. They must not claim a clean commit fully describes a dirty source tree. Keep volatile build timestamps out of reproducibility comparisons or derive them from a fixed release timestamp.

Version 0.1.0 is the local package release version. Make's own application/version identifiers are separate deployment metadata and must follow its actual editor/API format.

## 5. Endpoint profiles

The test values below are supported by the existing n8n test package and MCP `config.test.yaml`. The ordinary MCP `config.yaml` mixes a test dataset endpoint with production SERP/scraper endpoints, so it must not be used as the source of the test profile.

| Profile field | Test value | Production value |
| --- | --- | --- |
| `apiOrigin` | `http://api-dev-test.thordata.com` | `https://api.thordata.com` |
| `scraperOrigin` | `http://serp-dev-test.thordata.com` | `https://scraperapi.thordata.com` |
| `serpPath` | `/request_testasdadsa` | `/request` |
| `serpSchemaPath` | `/serp/playground/schema` | `/serp/playground/schema` |
| `scraperOperationsPath` | `/web-scraper/schema/operations` | `/web-scraper/schema/operations` |
| `scraperParametersPath` | `/web-scraper/schema/parameters` | `/web-scraper/schema/parameters` |
| `sdkOperationsPath` | `/web-scraper/sdk/operations` | `/web-scraper/sdk/operations` |
| `builderPath` | `/builder` | `/builder` |
| `taskStatusPath` | `/api/web-scraper-api/tasks-status` | `/api/web-scraper-api/tasks-status` |
| `taskDownloadPath` | `/api/web-scraper-api/tasks-download` | `/api/web-scraper-api/tasks-download` |
| `downloadPath` | `/download` | `/download` |
| `connectionCheckPath` | `/mcp/serp/statistics` | `/mcp/serp/statistics` |

Schema requests append supported locale/query parameters. Status and download address requests use `apiOrigin`; SERP, builder, and file download use `scraperOrigin`.

The historical test endpoints use HTTP. Record this explicitly in the test setup guide and validate Make cloud reachability before deployment. Production requires HTTPS. If test HTTPS becomes available, update and verify the test profile explicitly; never silently rewrite HTTP to HTTPS or redirect test requests to production.

Endpoint isolation applies to connections, schemas, RPCs, modules, generic API calls, returned download addresses, and blueprint references. No fallback host list, editable origin, runtime environment selector, or response-controlled hostname is permitted. Public schema retrieval is a build-time step; both release builds use the same reviewed schema lock.

Profile failures are fatal: unknown environment, missing endpoint, unsupported protocol, production host in the test profile, test host in the production profile, or a production HTTP URL. Compare normalized URL origins, not substring matches.

## 6. Source markers and protocol conventions

SERP requests use `POST`, form URL encoding, `Authorization: Bearer <apiKey>`, `platform: make`, `Origin: make`, and `api-source: sdk`. Force structured output with `isjson=1` and `json=1` in the Make integration. A user cannot override these controls through advanced parameters.

Web Scraper submission, status, and download-address POSTs include top-level form fields `api_source=sdk` and `source_platform=make`. Do not move them into headers or into `spider_parameters`. Use each environment's API host to distinguish test traffic; do not invent an upstream `make-test` platform value without an API contract.

Builder submission uses Bearer authentication. Status and download-address requests require the `sign` header. Keep authentication per request family rather than adding all secrets to every request through Base. Public schema requests carry no user credentials.

HTTP success and business success are separate checks. Schema and the proposed connection-check API use `code=0`; builder/status/download-address examples use `code=200`. SERP and file responses require their own envelope checks. A blanket global `body.code == 200` rule is incorrect.

## 7. Connection design

There is one connection type per app with one required `apiKey` password field. Users may create multiple connection instances. Make deployment credentials are developer credentials and are not requested in the product connection form.

The proposed validation call is a read-only GET to `apiOrigin + connectionCheckPath`, with Bearer authentication and `start_date`, `end_date`, and `timezone` generated by the app. Use the same current UTC calendar date for both dates and an explicit UTC timezone value accepted by the service. Accept a valid zero-usage account; do not require a positive balance to save a connection.

The local backend accepts both public account API Keys and SERP Tokens at this endpoint, but the scraper task API has a different authentication implementation. Connection validation proves credential identity only. The setup guide should recommend an account API Key for combined usage and explain product access failures separately.

Before release, test this matrix in both environments and record actual outcomes:

| Credential case | Connection check | SERP | Submit | Status | Results |
| --- | --- | --- | --- | --- | --- |
| Account API Key | Required observation | Required observation | Required observation | Required observation | Required observation |
| SERP Token | Required observation | Required observation | Required observation | Required observation | Required observation |
| Invalid/expired key | Must fail | Must fail | Must fail | Must fail | Must fail |
| Valid key without quota | Must not be rejected solely for zero usage quota | Clear quota error when applicable | Clear quota error when applicable | Read access checked independently | Read access checked independently |

Do not fabricate compatibility from repository comments. If a SERP Token cannot complete scraping, expose the limitation clearly while retaining a usable account-key path. If no currently supported credential works across both products, resolve that API contract before declaring the app complete; do not introduce a hidden second key.

If the read-only statistics endpoint is unavailable, first verify environment routing and service behavior. Do not fall back to a billable search or an unauthenticated schema request. A dedicated validation endpoint is a possible backend dependency, not an endpoint this plan claims already exists.

## 8. Module contracts

Use stable logical names from the first working build. All module display names are generic English action names; select engines and scraper products inside the module.

### 8.1 `runSerpQuery` - Run a SERP Query

**Type:** Action, one output bundle per query.

Inputs: `engine` as a supported select; an engine-specific nested parameter collection; optional `extra_parameters_json` as a JSON object. The engine is selected at configuration time in version 0.1.0 so its form and output schema are deterministic. Ordinary parameter values remain mappable.

Use the schema's actual query field and validation rules. Engines such as Lens, Flights, Scholar Author, and product/detail engines must not receive a synthetic required `q`. Ignore hidden defaults. Preserve false and zero when meaningful; omit absent optional values instead of sending empty strings indiscriminately.

Validate required fields, `required_any_of`, and `mutually_exclusive` before the network request. Serialize `cr` and `lr` arrays with `|`; normalize country codes as in the existing integration; serialize other lists and object fields according to their schema. Apply visible defaults, mapped values, allowed extra parameters, and then protected controls. Reject unsafe object keys and attempts to supply credentials or endpoints.

For Location/UULE, use an upstream supplied encoded option where available. Otherwise implement and verify the established encoder within supported Make IML. Never produce an unverified code for non-Latin locations or silently discard the requested location.

Output contract:

```json
{
  "engine": "google",
  "query": "workflow automation",
  "task_id": "example-task-id",
  "result": {
    "organic": []
  }
}
```

`task_id` is omitted when absent upstream. `query` is the selected schema query value or null if there is none. Preserve the complete structured result and add supported interface fields based on recorded responses. Do not promise a universal organic-result shape for all engines. No implicit pagination or automatic billable retry.

### 8.2 `createScrapingTask` - Create a Scraping Task

**Type:** Action, submit once and return immediately.

Inputs: a fixed supported scraper selection, scraper-specific form, and `include_errors` defaulting to true. Do not expose free-form scraper IDs, API hosts, source markers, or filenames.

| Product option | `spider_id` | Required fields | Optional fields |
| --- | --- | --- | --- |
| LinkedIn Company Information | `linkedin_company_information_by-url` | `url` | None |
| LinkedIn Job Listing | `linkedin_job_listings_information_by-job-url` | `job_url` | None |
| YouTube Video Keyword | `youtube_video-post_by-keyword` | `keyword` | `num_of_posts` |
| YouTube Video Explore | `youtube_video-post_by-explore` | `url` | `all_tabs` |
| Facebook Profile | `facebook_profile_by-profiles-url` | `url` | None |
| Twitter/X Profile | `twitter_profile_by-profileurl` | `url` | None |
| Amazon Product Category | `amazon_product_by-category-url` | `url`, `page_turning` | `sort_by` |

Resolve `spider_name` from the approved catalog, never from a user-controlled hostname. Encode `spider_parameters` as a JSON array containing exactly one input object. Set `file_name` to the literal upstream template `{{TasksID}}`; verify the emitted Make expression preserves it instead of evaluating it as a Make variable. `spider_errors` is the string representation of the selected boolean.

Require valid HTTP(S) target URLs without embedded credentials or whitespace. Validate positive integers for `page_turning` and an explicitly supplied `num_of_posts`. Leave absent `num_of_posts` unset. Map the user-facing False option to the current upstream wire value `flase` for `all_tabs`; use reviewed schema options for Amazon sorting, with Best Sellers as the default.

Output:

```json
{
  "task_id": "example-task-id",
  "spider_id": "linkedin_company_information_by-url",
  "status": "submitted"
}
```

Require a successful business envelope and a valid nonempty task ID. If the server may have accepted the submission but the response is lost or invalid, return an English `submission_unknown` error. Do not execute another builder request automatically.

### 8.3 `getScrapingTask` - Get a Scraping Task

**Type:** Action, one read-only status lookup.

Input: `task_id`, validated against `^[A-Za-z0-9_-]{1,200}$`, consistent with the existing client contract. Apply the same check to returned submission IDs and result-module inputs. Send it in `tasks_ids` to the status endpoint. Match the returned row by task ID, not by array position, and reject duplicate/missing matches or unknown status values.

Output:

```json
{
  "task_id": "example-task-id",
  "status": "Running"
}
```

Allow exactly Running, Ready, and Failed. Failed is a task state exposed for scenario routing, not a successful scrape. Malformed/authentication/transport responses are module errors. Do not claim a task exists merely because Running is returned: the current backend may return Running for a task without a result.

### 8.4 `getScrapingResults` - Get Scraping Results

**Type:** Action, a bounded sequence of status lookup, download-address lookup, and file retrieval. It never creates a task.

Input: `task_id`. A configurable, non-mapped `result_schema` selector may identify one of the seven product schemas for typed mapping; default to Generic. It affects interface presentation only and must not be reported as verified upstream product metadata. Selecting Generic must always preserve complete records.

On Running, raise `task_not_ready`; on Failed, raise `scrape_failed`. On Ready, request `tasks_id=<task_id>&type=json`. Validate the returned task ID and download address before issuing the GET. Accept only the active profile's exact download origin/path, one matching `task_id`, `type=json`, and the expected optional `api_key`; reject duplicate/unexpected query keys, userinfo, fragments, other hosts, and redirects to another origin.

Download addresses may embed a credential different from the connection key. Use the approved service-provided query only for the internal download, redact both known secrets, and never expose the address as a normal output field. Clear inherited Bearer/sign headers for the file request if they are not required by that download protocol.

Parse a JSON object as a one-record array and a JSON array as records. Reject malformed JSON, unexpected scalar results, and error envelopes. Preserve all business data keys and Unicode. Do not strip a field solely because its name resembles a secret; remove actual transport credential fields and known credential values without deleting legitimate business data by a broad substring rule.

Required output:

```json
{
  "task_id": "example-task-id",
  "task_status": "Ready",
  "record_count": 1,
  "records": [
    {
      "name": "Example Company"
    }
  ]
}
```

`task_status` describes upstream readiness, not record quality. Empty arrays remain successful empty data. Preserve record-level errors in the records when requested. Do not add completed/partial/empty classification unless the exact rules are implemented and tested in Make; it is not required for this first stable output contract. Complete schema-specific normalization can be added without renaming the fields above.

Do not silently truncate large responses. Establish a tested response-size budget during platform validation and fail clearly if it is exceeded. File streaming and arbitrarily large dataset downloads are outside this release.

### 8.5 `makeApiCall` - Make an API Call

**Type:** Universal, exactly one per app.

Inputs: fixed service family (`SERP`, `Web Scraper Submission`, or `Web Scraper Tasks`), a relative API path, supported method, optional headers/query/body, and request encoding. Family determines the fixed host, authentication, and source-marker policy. No user-configurable host or credential fields.

SERP defaults to the active profile's search path; never rewrite a user-requested relative path silently. Scope task-family paths to `/api/web-scraper-api/` and submission to `/builder`; do not turn this two-product app into a proxy/account-management connector.

Reject full URLs, protocol-relative URLs, backslashes, path traversal and encoded traversal, unsupported fragments, and reserved header/query/body overrides. Validate by the same normalization rules used for the final request URL. Connection authentication and source markers win over user-supplied request data. Do not follow redirects outside the selected profile origin.

Output `body`, a reviewed safe subset of response `headers`, and `statusCode`. Apply transport/business envelope errors where defined by the family. Raw body data may contain Chinese; authored module errors stay English. Generic POSTs that can create work must not be configured for blind retries.

## 9. Schema generation and native Make compatibility

Use one locked, reviewed schema bundle for both builds. The 34-engine baseline is read from the existing n8n schema snapshot. Scrapers are an explicit seven-operation catalog checked against the scraper schema snapshot. Treat the SDK operations endpoint as a discovery aid; its `resource=web_scraper_sdk` envelope is different from `resource=web_scraper` and needs a separate parser if adopted.

Normalize upstream schemas into the following internal shape:

```json
{
  "id": "google",
  "label": "Google Search",
  "query_field": "q",
  "fields": [
    {
      "name": "q",
      "label": "Search Query",
      "type": "text",
      "required": true,
      "visible": true
    }
  ],
  "validation_rules": []
}
```

The generator produces conditional/nested forms, protected parameter mapping, metadata, and interfaces using the official exported layout. Required conversions include string to text, numeric validation, boolean preservation, scalar selects, multi-select serialization, and object JSON fields. Build-time Node code must never appear as a runtime dependency in a Make communication file.

Start with built-in IML. Prove dynamic key mapping, JSON object parsing/merging, UULE encoding, URL validation, safe response shaping, and nested forms in a private Make app before choosing the final native expressions. Local unit tests cannot execute the Make IML engine and are not substitutes for that proof.

If a required transformation cannot be expressed reliably with built-in IML, use a narrowly scoped custom IML function only after the target account has that capability. Keep function code within Make's documented size/time limits and validate the same function in the Make editor. Do not remove parameter validation or environment protection to avoid this prerequisite. A missing capability delays the affected feature; it does not justify claiming a reduced app meets the full release contract.

## 10. Errors, timeouts, and retry policy

| Internal code | English message | Behavior |
| --- | --- | --- |
| `invalid_parameters` | `Invalid parameters. Check the required fields and allowed values.` | No request |
| `authentication_failed` | `Authentication failed. Check your API key.` | Connection/module failure |
| `permission_denied` | `This API key does not have access to the requested product.` | No automatic retry |
| `insufficient_balance` | `The account does not have enough credits for this operation.` | No automatic retry |
| `rate_limited` | `The service rate limit was reached.` | Only suggest retry for reads; do not automatically retry submission |
| `submission_unknown` | `The submission outcome is unknown. Check your task list before submitting again.` | Never resubmit automatically |
| `task_not_ready` | `The task is still running. Retry result retrieval later.` | Preserve task ID |
| `scrape_failed` | `The scraping task failed. Check the task details.` | Preserve task ID |
| `protocol_error` | `The service returned an unexpected response.` | Preserve safe diagnostics |
| `download_url_invalid` | `The service returned an invalid download address.` | No download request |
| `response_too_large` | `The result exceeds the supported response size.` | No silent truncation |

Use documented Make error categories for runtime configuration and English messages from this catalog. Internal codes are not invented Make error types. Never infer billing/permission errors from HTTP status alone when the service provides a specific business code.

Initial request budgets are 120 seconds for SERP and 40 seconds for connection checks, submission, status, and download-address lookup. A result download can use up to 60 seconds if the Make runtime supports it; confirm the cumulative multi-request module budget during the platform task. These are implementation targets, not verified deployment limits. All values must remain within Make's documented maximum of 300 seconds.

Version 0.1.0 contains no indefinite repeat loop. Read-only retries are controlled by the recovery scenario with a deadline. Do not attach unconditional scenario retries to task creation or paid search. A timeout after a request is sent does not prove that the upstream service did no work.

## 11. Example scenarios and recovery

Provide three exported, tested templates per environment, generated from shared template sources:

1. **SERP to a spreadsheet:** scheduled query, optional Iterator for selected result arrays, then a spreadsheet row mapping. Include an English query example and document Unicode support.
2. **Submit a scraping task:** receive one input, create the task, store `environment`, `task_id`, selected product, creation time, business reference, and processing state in a Data Store. Never store the API key or credentialed download URL.
3. **Collect scraping results:** read pending rows, query status, skip Running, fetch Ready records, and record Failed/expired tasks. Route all states explicitly so a filter does not silently lose pending work.

Use separate Data Stores/connections for test and production. Persist environment with each row and reject a mismatch before fetching a task. Make-generated connection/Data Store IDs are mapped during installation and do not ship as private account bindings.

Set a documented default collection deadline of 24 hours and a suggested polling schedule of five minutes, subject to the user's Make plan. These are template policy choices, not upstream task expiry guarantees. Tasks exceeding the deadline move to manual review without a new submission.

Use the task ID plus a stable record ID or recorded array index as a downstream idempotency key. Prefer destination upsert. If the destination only supports append, document the remaining crash window and do not claim exactly-once delivery. Treat the post-submission/pre-persistence failure window explicitly: preserve execution history and inspect the task list before retrying the submission scenario.

## 12. Build and packaging interface

The following commands are the required tool interface to implement. They are not available yet. Run them from `make` after creating the toolchain.

```powershell
npm ci
npm run check
npm test
npm run build:test
npm run build:production
npm run verify:artifacts
npm run package:all
```

| Script | Required behavior |
| --- | --- |
| `check` | Parse source JSON, validate contracts, scan authored language and local file references |
| `test` | Run deterministic Node unit/contract tests without network or credentials |
| `build:test` | Generate only `build/test/app` using `config/test.json` |
| `build:production` | Generate only `build/production/app` using `config/production.json` |
| `verify:artifacts` | Check both generated app trees for profiles, parity, language, interfaces, secrets, and references |
| `package:all` | Verify artifacts, create both extracted release directories, ZIPs, and SHA256SUMS, then verify archive contents |
| `smoke:test` | Explicit test-environment integration checks using an environment-supplied credential |
| `smoke:production` | Explicit production checks; require a separate enable flag for billable operations |

Neither build nor packaging contacts Make or Thordata. Schema refresh is a separate intentional operation that updates the reviewed lock file. Both packages use the same source and schema content; environment-dependent URLs, identity/labels, deployment references, and environment instructions are the allowed differences.

The archive writer uses sorted paths, fixed timestamps/permissions, UTF-8, and a file allowlist. Exclude local `.env` files, credentials, deployment bindings, logs, private source maps, tests, raw snapshots containing untranslated authoring text, `RESEARCH.md`, and dependencies. Only include the schema/config data actually required by the generated app. Do not change official manifest fields blindly when removing account bindings; verify re-pairing/deployment from a fresh extracted copy in the Make Apps Editor.

Packaging must not label an archive platform-validated until its extracted application has been deployed to the correct private Make app and executed successfully. Keep local-contract and Make-platform evidence as separate release states.

## 13. Test matrix

| Area | Required cases | Expected result |
| --- | --- | --- |
| Profiles | Exact production/test hosts; unusual test search path; missing/unknown profile | No cross-environment default; invalid configuration fails |
| Build parity | Same schema hashes and logical modules; compare normalized definitions | Only approved environment differences |
| Language | Literal Han comment/label; decoded escaped label; English label | Invalid authored text fails; English passes |
| Unicode | Han query/records/keys; emoji; newline/quotes; supplementary characters | Exact decoded input/output equality |
| Connection | Invalid/expired key; zero usage; read-only endpoint failure | Correct English failure; no billable fallback |
| SERP schema | All 34 IDs; hidden fields; alternate query fields; required/any-of/exclusive rules | Stable supported set and correct validation |
| SERP encoding | false/zero; cr/lr; object fields; extras; protected overrides; location | Correct form values; protected fields preserved |
| Submission | Seven products; all_tabs false; invalid URL; omitted limit; ambiguous timeout | One builder attempt at most |
| Status | Running/Ready/Failed; missing/duplicate task; unknown state | Match by task ID; reject invalid envelope |
| Results | Running; failed; valid array/object; empty; bad JSON; HTTP-200 error; oversized response | Correct retrieval/no retrieval and preserved data |
| Downloads | Different environment host; lookalike host; changed task ID; duplicate query; redirect | Reject before sending credentials elsewhere |
| Universal | Relative path; absolute/network path; encoded traversal; header override | Fixed host/authentication and correct encoding |
| Sanitization | Connection key; download key; query URL; nested transport errors | No leaked credential in outputs, logs, or English errors |
| Recovery | Pending after one poll; deadline expiry; persistence failure; downstream retry | No silent loss or automatic resubmission |
| Archives | Missing module; wrong host in RPC; Chinese generated hint; secret fixture; altered file checksum | Release check fails |
| Make platform | Create connection; switch all form branches; map outputs; run every module | Recorded real execution, separate from local tests |

Tests should exercise behavior, not compare generated files to snapshots that merely reproduce the implementation. Wire-contract fixtures and negative cases must be independent of generator output. Use mock responses for failures that would otherwise consume credits or require unreliable external conditions.

## 14. Ordered implementation tasks

Each task has an explicit output and gate. Code changes start with focused regression/contract cases, then the smallest implementation, then the specified checks. Commit only task-owned paths if a commit is requested; do not stage the sibling `zapier` work. The initial work is sequential in the current checkout.

### Task 1: Validate platform and endpoint prerequisites

**Files:** Create `docs/API-CONTRACT.md`, `docs/TESTING.md`, `docs/evidence/platform.md`, and `deployments/README.md`; capture the official application export in `src/make-template`.

- [ ] Verify the branch is main and record the existing worktree path.
- [ ] Create a private test app using the official editor; record its actual identity separately from proposed names.
- [ ] Clone the app with Make Apps Editor and record the real manifest/component layout.
- [ ] Prove one password connection, nested select form, urlencoded request, JSON-string body field, output collection, and sensitive-log sanitization in Make.
- [ ] Validate test-host reachability from Make and document HTTP/HTTPS behavior without switching hosts.
- [ ] Record the two-product credential matrix using explicit test inputs and minimal record limits.
- [ ] Prove runtime transformations listed in section 9; identify any required custom IML capability and resolve it before implementing dependent modules.
- [ ] Record the Make module cumulative timeout and practical response-size budget.

**Gate:** Native format and critical runtime expressions are demonstrated. Any API/platform dependency has an explicit resolution, not a speculative implementation. A production credential unavailable at this stage is recorded as an unperformed production check; it does not block local development but remains a final-release validation requirement.

### Task 2: Establish the local toolchain and profile boundary

**Files:** Create `package.json`, local lockfile, `.gitignore`, `config/test.json`, `config/production.json`, `config/release.json`, `tools/profiles.mjs`, `tests/profiles.test.mjs`.

- [ ] Write cases asserting the exact endpoint table, including `/request_testasdadsa`.
- [ ] Add negative cases for unknown profile, missing host, cross-environment host, and HTTP production URLs.
- [ ] Run `node --test tests/profiles.test.mjs` and observe failures before the profile loader exists.
- [ ] Implement strict profile parsing with separate immutable origins and explicit paths; no process-environment fallback to production.
- [ ] Run the same tests and require all cases to pass.
- [ ] Define the script interface in section 12; keep all dependencies local to make.

**Gate:** Loading a profile cannot silently select another environment.

### Task 3: Normalize and lock supported schemas

**Files:** Create `schemas/*`, `src/catalog/engines.json`, `src/catalog/scrapers.json`, `tools/schema.mjs`, `tests/schema.test.mjs`.

- [ ] Import the existing English SERP snapshot and seven-operation scraper snapshot as source data, preserving provenance.
- [ ] Test visible-field filtering, false/zero, invalid defaults, required groups, alternate query fields, and all supported type conversions.
- [ ] Test that an unknown engine/product and an incompatible envelope fail rather than expand the supported set automatically.
- [ ] Implement normalization and English label overlays; generate a deterministic schema lock with content hashes.
- [ ] Run `node --test tests/schema.test.mjs` and review the complete 34/7 catalog and field differences.

**Gate:** Both builds can consume the same reviewed schema bundle without network access.

### Task 4: Build the native application generator

**Files:** Create `tools/generate.mjs`, `tools/build.mjs`, `tools/validate.mjs`; populate native templates and `src/contract/modules.json`; create `tests/artifacts.test.mjs`.

- [ ] Test generation of distinct app labels/profiles with identical logical module names.
- [ ] Test required native components and references using the exported structure from Task 1.
- [ ] Implement generation into build/test/app and build/production/app without hand-edited duplicate business logic.
- [ ] Preserve valid official manifest semantics and separate local remote-app bindings.
- [ ] Run both build commands and compare normalized content; test that a deliberately incorrect profile reference fails validation.

**Gate:** Two structurally valid app projects are produced from one source tree; this gate does not yet claim all modules execute.

### Task 5: Implement and validate connections

**Files:** Create `src/contract/connection.json`, the native connection components, `tests/connection.test.mjs`; update `docs/SETUP.md` and credential evidence.

- [ ] Test environment-specific validation URLs, dates/timezone, password parameters, and sensitive-header handling.
- [ ] Test invalid/expired credentials, empty usage results, and read-only service failures without fallback.
- [ ] Generate native connection communication and metadata using the proven expressions.
- [ ] Run `node --test tests/connection.test.mjs`.
- [ ] Deploy the test connection and exercise valid and invalid credentials in Make.

**Gate:** Saving a connection performs no search or task submission and gives an English error for invalid credentials.

### Task 6: Implement SERP

**Files:** Populate the native runSerpQuery component, `src/interface/serp.json`, and request/response fixtures; create `tests/serp.test.mjs`.

- [ ] Write wire-contract cases for google/bing/yandex/duckduckgo and specialized non-q engines.
- [ ] Add required/exclusive rules, field omission, multiselect/object encoding, protected extras, Unicode, and result-envelope cases.
- [ ] Implement generated forms and communication with the profile's exact search path.
- [ ] Verify advanced JSON parsing and form serialization against actual wire fixtures, including literal braces and quotes inside user-provided query values.
- [ ] Run `node --test tests/serp.test.mjs` and validate all 34 generated form branches.
- [ ] Record Make execution for representative engine families and output mapping; track remaining engine coverage explicitly before final release.

**Gate:** Every supported engine has a valid schema-derived form and serializer; errors do not silently become empty results.

### Task 7: Implement scraper submission and status

**Files:** Populate createScrapingTask/getScrapingTask components and product forms; create `tests/scraper-submit.test.mjs` and `tests/scraper-status.test.mjs`.

- [ ] Test each product's exact field names, fixed domain, serialized one-item array, and source markers.
- [ ] Test the literal `{{TasksID}}` filename, optional defaults, and all_tabs False wire value.
- [ ] Test submission uncertainty and ensure only one builder request can occur.
- [ ] Test task-ID matching, known states, missing/duplicate rows, authentication and business errors.
- [ ] Implement the two native modules and run `node --test tests/scraper-submit.test.mjs tests/scraper-status.test.mjs`.
- [ ] Execute a URL-based and keyword-based task in the test app, then expand to all seven operations with minimal input sizes.

**Gate:** Task creation returns an ID immediately; status retrieval never creates another task.

### Task 8: Implement results and the Universal module

**Files:** Populate getScrapingResults/makeApiCall components, `src/interface/scrapers.json`; create `tests/scraper-results.test.mjs` and `tests/universal.test.mjs`.

- [ ] Write the negative download-address cases in section 13 before implementing retrieval.
- [ ] Test Ready/Running/Failed branching, business-error envelopes, empty/one/many records, and complete Unicode data preservation.
- [ ] Implement bounded status/address/file requests, profile-specific URL validation, and sanitized output interfaces.
- [ ] Test Universal module host/path/authentication protection and safe response headers for every family.
- [ ] Run `node --test tests/scraper-results.test.mjs tests/universal.test.mjs`.
- [ ] Validate actual downloaded record mapping and Universal requests in the private Make app.

**Gate:** Neither direct nor service-returned URLs can cause cross-environment requests; no credentialed URL appears in output.

### Task 9: Implement language and Unicode checks

**Files:** Create `tools/check-language.mjs`, `tests/unicode.test.mjs`, multilingual fixtures, and invalid-authored-text fixtures.

- [ ] Test rejection of literal and escaped Han in comments, labels, hints, and error strings.
- [ ] Test that intentional business-data fixtures preserve Chinese queries, response strings, and keys through encoding/decoding.
- [ ] Implement authored-content scanning and decoded artifact scanning with explicit fixture separation; do not ignore arbitrary source files.
- [ ] Validate schema-derived interface prose, release instructions, and generated artifacts in addition to handwritten code.
- [ ] Run `node --test tests/unicode.test.mjs` and `npm run check`.
- [ ] Manually inspect the app interface in Make for English-only authored text and successful Chinese data mapping.

**Gate:** English-only code and Unicode data preservation are independently proven.

### Task 10: Create and exercise recovery templates

**Files:** Create the three shared blueprint templates, generated per-environment copies, and recovery instructions in `docs/SETUP.md` and `docs/TESTING.md`.

- [ ] Build the three scenarios in Make using the actual app modules; export them rather than inventing a blueprint schema.
- [ ] Remove private connection/store bindings and document installation mappings.
- [ ] Exercise Running across multiple executions, Ready collection, Failed routing, deadline expiry, and downstream retry.
- [ ] Verify environment mismatch rejection and no automatic resubmission after an ambiguous failure.
- [ ] Import fresh copies and verify setup instructions are sufficient.

**Gate:** Long-running tasks survive scenario executions and the templates have a documented delivery/idempotency model.

### Task 11: Package and verify both deliverables

**Files:** Create `tools/package.py`, `tools/verify-artifacts.mjs`, release manifests, `README.md`, `CHANGELOG.md`, and `docs/RELEASE.md`; extend `tests/artifacts.test.mjs`.

- [ ] Test omission of secrets/private bindings/tests/research and rejection of unexpected archive entries.
- [ ] Test profile isolation across connection, module, RPC, download policy, and template files.
- [ ] Implement sorted deterministic ZIP creation, extracted release directories, and SHA256SUMS.
- [ ] Run `npm run check`, `npm test`, both builds, and `npm run package:all`.
- [ ] Build twice from identical inputs and compare normalized artifacts and archive checksums.
- [ ] Extract both ZIPs to separate directories under make and use Make Apps Editor to pair/deploy each to its correct private app.

**Gate:** Both archives are real deployable projects with identical feature coverage and environment-specific configuration.

### Task 12: Complete platform acceptance and handoff

**Files:** Create `tools/smoke.mjs`, sanitized acceptance summaries under `docs/evidence`, and final installation/release instructions.

- [ ] Run test-environment live checks with a test credential and minimum-cost inputs.
- [ ] Verify production connection and module behavior with an authorized production credential; record actual charges/requests where observable.
- [ ] Cover every module and all seven scraper operations; complete the declared engine coverage matrix rather than silently omitting specialized engines.
- [ ] Verify English interface text, Chinese input/output preservation, and absence of credentials in Make logs.
- [ ] Record verified versus unperformed checks accurately, including any service availability or quota limitation.
- [ ] Deliver both ZIPs, checksums, extracted app folders, and setup instructions under make.

**Gate:** Do not mark the application fully complete until the required local checks and both environment-specific Make acceptance checks pass. If external access is unavailable, deliver the completed local work with a precise validation limitation; do not represent it as a platform-verified release.

## 15. Requirement coverage and final acceptance

| Requirement | Implementation tasks |
| --- | --- |
| R1, R2: directory and branch | Task 1, all task file scopes, Task 12 |
| R3: English authored content | Tasks 3, 5, 9, 11, 12 |
| R4: Unicode preservation | Tasks 6, 8, 9, 12 |
| R5: two products and five modules | Tasks 5 through 8, Task 12 |
| R6: two delivered packages | Tasks 2, 4, 11, 12 |
| R7: environment isolation | Tasks 2, 4, 8, 10, 11 |
| R8: existing protocol compatibility | Tasks 1, 3, 6 through 8 |
| R9: task identity and safe recovery | Tasks 7, 8, 10 |
| R10: usable forms and mapping | Tasks 4 through 8, 10, 12 |

- [ ] All task files are inside make and the repository remains on main.
- [ ] No new worktree or development branch was created.
- [ ] Both ZIPs and extracted app trees exist and checksums verify.
- [ ] Test and production applications use different real app identities and connections.
- [ ] Test requests use the exact historical test search path; production uses /request.
- [ ] All active endpoints, RPCs, downloads, and examples stay within their environment.
- [ ] Both packages support the same 34 engines and seven scraper operations.
- [ ] All five modules execute with documented inputs/outputs.
- [ ] Authored code, comments, interface text, errors, and shipped documentation are English.
- [ ] Retrieved Chinese data and Chinese queries round-trip unchanged.
- [ ] Credentials, private bindings, and raw download URLs are absent from artifacts and visible outputs.
- [ ] Submission uncertainty does not trigger duplicate task creation.
- [ ] Recovery templates are imported and executed successfully.
- [ ] Local tests, actual Make scenarios, and any remaining limitations are reported separately.
- [ ] Publication/invitation sharing/directory review are treated as separate operations after development.

## 16. References and verified facts

Repository sources inspected for this plan:

- [Production endpoint constants](n8n/n8n-nodes-thordata/endpoints.ts)
- [Test endpoint constants](n8n/n8n-nodes-thordata-testenv/endpoints.ts)
- [Complete MCP test profile](mcp/thordata-mcp-test/configs/config.test.yaml)
- [SERP schema snapshot](n8n/n8n-nodes-thordata/nodes/Thordata/serp-schema.snapshot.json)
- [SERP request construction](n8n/n8n-nodes-thordata/nodes/Thordata/request.ts)
- [SERP response normalization](n8n/n8n-nodes-thordata/nodes/Thordata/response.ts)
- [Scraper lifecycle](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-execute.ts)
- [Download validation](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-request.ts)
- [Credential resolution](api/acen-web-homepage-api/controller/mcpAuth.go)
- [Statistics endpoint](api/acen-web-homepage-api/controller/mcpSerp.go)

Official Make documentation:

- [Clone an app to a local workspace](https://developers.make.com/custom-apps-documentation/get-started/choose-how-to-build-your-custom-app/apps-sdk/local-development-for-apps/clone-make-app-to-local-workspace)
- [Deploy a local app](https://developers.make.com/custom-apps-documentation/get-started/make-apps-editor/apps-sdk/local-development-for-apps/deploy-changes-from-local-app-to-make-app)
- [Request encoding, authentication headers, and repeated requests](https://developers.make.com/custom-apps-documentation/component-blocks/api/making-requests)
- [Connections](https://developers.make.com/custom-apps-documentation/best-practices/connections)
- [Dynamic fields](https://developers.make.com/custom-apps-documentation/app-components/rpcs/dynamic-fields-rpc)
- [Custom IML functions and availability](https://developers.make.com/custom-apps-documentation/app-components/iml-functions)
- [Base and timeout configuration](https://developers.make.com/custom-apps-documentation/app-components/base)
- [Universal module and relative paths](https://developers.make.com/custom-apps-documentation/app-components/modules/universal-module)
- [Review prerequisites and scraper naming](https://developers.make.com/custom-apps-documentation/app-review/prerequisites)
- [App visibility and publishing lifecycle](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)

This development contract supersedes conflicting suggestions in the earlier research document, especially the now-explicit two-package layout, English-only authored content, and required first-release output fields. Live API reachability, actual credential compatibility, and Make execution remain implementation validation tasks; this document does not claim they have already passed.
