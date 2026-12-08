# API Contract

## Profiles

`config/test.json` and `config/production.json` are the only endpoint profiles. They are parsed strictly and compiled into different native app projects. Test search uses `/request_testasdadsa`; production uses `/request`. Runtime host selection is never exposed to users.

## Authentication and encoding

- SERP and scraper submission: Bearer header and form URL encoding.
- Task status/download address: sign header and form URL encoding.
- Public schemas: no credentials.
- File retrieval: only the validated service-provided download address, with inherited authentication removed.

SERP headers set platform=make, Origin=make, and api-source=sdk. Scraper POST forms set api_source=sdk and source_platform=make. A schema-defined product parameter named platform, such as Google Play's device platform, is body data and is preserved independently of the transport header.

Connection/schema success uses code 0. Scraper task envelope success uses code 200. SERP normalization supports direct JSON and supported data/result envelopes. HTTP 200 with a documented business error fails with a normalized English message.

## Schema policy

The SERP catalog remains locked to 34 engines. Web Scraper uses the runtime `/web-scraper/sdk/operations` catalog: backend changes are observed on the next editor RPC or execution-time lookup, without a package release. Historical seven-product fixtures are local regression data and are not a released support list. There is no stale-list or cross-environment fallback.

The text-results module accepts enabled `text` products on `/builder`, loads current scalar parameter schemas, and verifies membership/identity again before submission. Video/audio products are excluded from this module's choices. Unsupported complex schemas and cross-field rules fail explicitly; field-specific option/range constraints are enforced by the native form and service. See `docs/DYNAMIC-SCRAPERS.md` for the test-first rollout contract.

Some upstream schemas mark a field required while also placing it in a required_any_of group. The Make app intentionally applies group requiredness to those fields so documented alternatives can be selected. For example, the Maps place identifier satisfies its alternative-query group. Both generated forms and runtime validation follow this policy; live API compatibility remains part of engine acceptance.

Only visible fields/defaults become normal form inputs. Advanced JSON can supply documented hidden parameters while protected controls remain locked. Numeric, boolean, array, select, JSON-object, and positive-integer rules are validated before requests.

## Data and error rules

Input and response business strings/keys preserve Unicode. Known connection/download secret values are redacted. Ordinary business URLs are not removed just because a query parameter resembles a credential. Actual task-download transport fields are redacted separately.

Submission responses without a valid successful envelope/task ID produce submission_unknown semantics. The app never repeats a builder call internally. Make-managed transport retries and scenario-level retry configuration must be checked during platform acceptance; application code alone cannot prove platform-wide exactly-once behavior.

Task IDs use the existing client contract `[A-Za-z0-9_-]{1,200}`. Status rows must match the requested ID exactly once. Downloads require the active profile's exact origin/path and matching task ID, and disallow unexpected or duplicate query keys. Both GET and non-GET redirect following are disabled in native request definitions.

## Usage and billing

The connection check calls `GET /mcp/serp/statistics` read-only, so creating a connection never consumes credits.

SERP usage is observable through the same statistics endpoint (`count`, `credit`, `credit_success`, `credit_fail`, `amount`) for a date range. That covers searches only. Scraper tasks are billed per submitted task and the numbers returned by the SERP statistics row do not describe them: an `amount` of `0` next to a SERP search is not evidence that a scraper task was free. Reconcile scraper usage in the Thordata console (Statistics, Tasks, or the wallet ledger) rather than inferring it from this package.

The package deliberately ships no wallet, invoice, or balance module. A scraping task is submitted at most once per module invocation; after an unknown submission outcome, inspect the task list before submitting again.

## Implementation sources

The endpoint/schema baseline comes from the existing n8n integration and its test package. The native manifest is validated against the official Make Apps Editor schema in `tools/vendor/makecomapp.schema.json`. The source URL is recorded in `tools/vendor/README.md`.
