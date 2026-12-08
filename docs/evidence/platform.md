# Platform Evidence

Date: 2026-11-20, updated 2026-11-25.

## Real Make executions, 2026-11-25

Both private applications were deployed from the generated packages (`thordata-test-0ssk5t` and `thordata-k6fz1o`, version 1). The production connection passed the cloud check against `https://api.thordata.com`.

The 0.2.0 deployment failed every execution with `IMLError` on the engine whitelist; see `iml-quoting-2026-11-25.md`. After the 0.2.1 quoting fix was deployed, scenario `8794186` (team 3765689) recorded:

| Time | Modules | Result | Detail |
| --- | ---: | --- | --- |
| 17:26 | 1 | Success | Run a SERP Query, Chinese query preserved, 8 organic results, `credits: 1` |
| 17:35 | 2 | Success | SERP + Make an API Call (`SERP` service, `/request`, form body with Chinese text) |
| 17:56 | 3 | Success | SERP + API Call + Get a Scraping Task |

Three of the five modules therefore executed successfully on Make cloud against production. The remaining two were not executed for reasons unrelated to the application code:

- Get Scraping Results: the editor repeatedly reloaded the draft before it could run; a minimal scenario is still required for both the Ready and Running paths.
- Create a Scraping Task: the production SDK catalog endpoint still returns 404 and the test environment is unreachable from Make cloud, so no product can be selected.

Two limits of the deployed behaviour were confirmed: an HTTP 200 with business code 402 maps to the English insufficient-credits error, and a syntactically valid but nonexistent task ID is reported by the service as `Running`. The module does not claim the task exists, and the shipped documentation and field help say so.

## Observed locally

- Existing repository main checkout used; no new branch or worktree created.
- Native manifest format checked against the official Make Apps Editor source/schema.
- Node.js v25.7.0 and Python 3.11.15 available.
- No Make developer token or Thordata test/production API key was found in the relevant process environment variable names. No credential values were printed.
- The user signed in to Make. A private Thordata Test app was created successfully. Its private deployment binding is kept locally.
- The account's IML Functions page explicitly displayed: Custom IML functions are available on paid plans. The user chose a native-only implementation instead of upgrading.
- A temporary private module successfully ran native IML probes without Thordata API requests. This test component is not part of either release. See `native-runtime.md` for exact behaviors and the negative validation case.
- The user authorized both environment-specific Thordata keys from a dedicated local credential file. Read-only connection checks passed in both environments. Keys are never included in source, output, or packages.
- Direct HTTP production Google search returned one organic record. Test Google returned business code 400 without a confirmed cause. All seven scraper submissions in each environment returned code 402 (insufficient_balance); no tasks were created. See `api-smoke.json` and `../IMPLEMENTATION-STATUS.md`.

Credential-free public API probes from this machine returned:

| Environment | Endpoint | Observation |
| --- | --- | --- |
| Test | SERP schema | HTTP 200, code 0, 34 engines |
| Test | Scraper schema operations | HTTP 200, code 0, 111 operations |
| Test | SDK operations | HTTP 200, code 0, six operations |
| Production | SERP schema | HTTP 200, code 0, 34 engines |
| Production | Scraper schema operations | HTTP 200, code 0, 104 operations |
| Production | SDK operations | Request did not complete successfully in this probe |

These observations supersede the earlier research-only 403 result for the reachable endpoints. They do not establish availability from Make cloud. The differing discovery catalogs do not automatically change the locked seven-product release scope.

## Still requiring account-based validation

- Actual private test/production app identities and deployment bindings.
- Full generated-module execution on the Free account beyond the separately proven native primitives and the three modules that ran on 2026-11-25.
- Same-key authentication across connection/search/submission/status/download; submission and download are still unexecuted because of the missing catalog endpoint, the unreachable test host, and the zero test balance.
- Native app-wide timeout behavior and actual plan response-size limits.
- All-module, all-engine, and seven-scraper scenario acceptance.
- English UI and complete Unicode result mapping in Make.
- Sensitive-data sanitization in the real Make execution inspector.
- Actual scenario Blueprint exports/imports and recovery runs.

No directory publication or review submission is claimed by this evidence record. Cloud deployment and execution are claimed only for the three modules listed in the 2026-11-25 section.
