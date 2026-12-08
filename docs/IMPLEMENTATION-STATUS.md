# Implementation Status

Updated: 2026-11-25. Repository branch: main. No new worktree.

## 0.2.1 - runtime defect found on the real account

The 0.2.0 packages deployed successfully, but every module failed at execution before sending any request:

```
IMLError: Function 'contains' finished with error! Function 'parseJSON' finished with error!
Unexpected token '\', "[\,\,\,\,\"... is not valid JSON
```

Cause: inline JSON was emitted as a double-quoted IML literal with backslash-escaped quotes (`parseJSON("[\"google\",…]")`). Make does not decode those escapes, so the payload reached the runtime with the backslashes intact. Every operation-list guard was affected: 35 occurrences in `runSerpQuery`, 6 in `makeApiCall`, 2 in `getScrapingResults`, 1 in `getScrapingTask`.

0.2.1 emits inline JSON and regex payloads as single-quoted IML literals, and minifies any generated file whose pretty form exceeds 900 KB so the package stays under the Make 1 MB per-file upload limit (the largest file drops from 1.44 MB to about 520 KB). Two regression tests now fail if either rule is broken. See `docs/evidence/iml-quoting-2026-11-25.md`.

Local state: 120 tests pass, both profiles build, artifact and parity checks pass, and the built app contains no backslash-escaped quotes.

## 0.2.1 verified on the real account (2026-11-25)

0.2.1 was deployed to both private apps and executed in scenario `8794186`. Three modules now succeed on Make cloud against the production API: Run a SERP Query (Chinese query, eight organic results), Make an API Call, and Get a Scraping Task. The 1 MB upload limit is gone from the deployment path: the release package deploys as generated, without the external minification the 0.2.0 attempt needed. Evidence: `docs/evidence/platform.md`.

Two modules remain unexecuted, for reasons outside the application code:

- Get Scraping Results — the editor discarded the draft before a run; the Ready and Running paths still need a minimal scenario.
- Create a Scraping Task — the production SDK catalog endpoint is still 404 and the test host is unreachable from Make cloud, so no product can be selected. The catalog source stays `sdk/operations`; switching it to the live `schema/operations` endpoint is a one-line configuration change if the backend slips.

## 0.2.2 - unverified expression and documentation

The results path had never executed, and it contained the only remaining use of an undocumented IML combination: `length(toBinary(body))` as the 10 MiB response guard. `length` is documented for text and arrays, so the guard now uses `length(body)`; a character count is a conservative bound for a byte budget because UTF-8 never spends fewer bytes than characters. A regression test asserts the built app no longer contains `toBinary`.

The status endpoint's known limitation is now stated where users meet it: an ID that does not exist can be reported as `Running`, so the Task ID help text and the packaged README say that Running means "not finished or unknown" rather than proof of existence.

## Implemented locally

- One shared implementation with isolated test and production API profiles.
- Five native Make modules and one API Key connection per package.
- Locked forms for 34 SERP engines and live RPC-based product/parameter forms for backend-configured text scrapers.
- Zero custom IML function components or JavaScript assets in either deployed app.
- English application text, comments, validation messages, and packaged documentation.
- Unicode-preserving business data handling and known-secret redaction.
- Deterministic release archives, extracted app folders, checksum manifests, official native-manifest validation, and environment-parity checks.
- Source, reference, wire-contract, generator, and artifact regression tests.

## Verified in the real Make Free account

A private test app and an inactive validation scenario exist. The probe executed actual operations that verified requestless guard failure, conditional temporary state, lazy conditionals, regular expressions, false/zero values, country normalization, JSON redaction, and an exact Chinese/Unicode round-trip.

These were focused probe executions. The full five-module apps have not been completely deployed and exercised in both cloud environments. Real deployment identities remain separate from unbound release packages.

## Verified through direct Thordata HTTP requests

The user supplied both environment-specific credentials from a dedicated external file. After the user recharged both accounts, the 2026-11-21 direct HTTP retest produced these results:

| Environment | Google search | Seven scraper operations |
| --- | --- | --- |
| Test | Success with one organic result | All submitted; final check: six Running, Amazon Failed with a 520 service detail |
| Production | Success with one organic result | All seven completed and downloaded, including Explore with the corrected documented URL; 42 records |

The previous balance failures and test search code 400 no longer occur in these attempts. Test task status queries remain intermittently unreliable and six tasks had no ready results at the final check. No still-running task was resubmitted. The first production Explore task failed because its example URL did not yield required hashtag parameters; a documented replacement URL succeeded.

See `docs/evidence/recharge-retest-2026-11-21.md` for the full scope, corrected-input attempt, and safe evidence links. These direct requests use local reference serializers and are not Make scenario execution evidence.

## Remaining acceptance work

1. Execute the two modules that have never run: Get Scraping Results (Ready and Running paths in a minimal scenario) and Create a Scraping Task (blocked until the production SDK catalog endpoint exists).
2. Restore a Make-reachable HTTPS endpoint for the test environment, or accept production-only cloud testing; the test HTTP origin times out from Make cloud and its HTTPS certificate validation fails.
3. Run all five real modules and complete the supported-engine/scraper coverage matrix.
4. Create, export, import, and execute the three recovery/search Blueprint templates. Both packages currently include setup recipes, not claimed validated Blueprint JSON.
5. Confirm large-response budgets, Make execution-log sanitization, and destination recovery under the actual plan.

Three modules are cloud-verified as of 2026-11-25; the remaining acceptance gaps are the two unexecuted modules above. The test account also had no credits during that run, so submission and download still need a funded account.

The local application deliverables are available, but full end-to-end acceptance and directory publication are not claimed. No production deployment, app publication, or Git push was performed.

## Dynamic catalog rollout

Version 0.2.0 replaces the fixed scraper list. Test-side direct HTTP catalog/schema validation passes, including observation of a list change from six to seven entries. Generated native guards cover new IDs, deleted selections, malformed responses, required fields, and stale input. Production endpoint rollout is pending; no test endpoint is used by the production profile. The prior production archive is preserved while the test gate is evaluated.

The initial rollout was test-only because Make cloud access to the test HTTP catalog timed out and test HTTPS certificate validation failed. The user has now explicitly authorized synchronizing the dynamic implementation into the 0.2.0 production package before deploying the new production backend endpoint. This updates the local production deliverable, not the server or the installed cloud app. Captured-response native checks and direct API checks remain separate from full cloud acceptance.
