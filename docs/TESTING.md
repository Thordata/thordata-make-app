# Testing

## Local checks

Run `npm run check`, `npm test`, and `npm run package:all` from the make directory on a clean checkout. `npm test` builds both profiles before running the suite, because the release-manifest and packaging cases inspect real build output. Packaging also needs Python 3.11 or newer on `PATH`. Reference tests execute local JavaScript models in a restricted VM; these helpers are used by smoke tools and are not shipped in the application. Generated-native-expression checks validate the application's actual definition structure. Neither is an implementation of Make's IML engine.

Coverage includes profiles, locked SERP schemas, runtime scraper catalogs/RPCs, source language, protected inputs, Unicode fixtures, ambiguous submission outcomes, status/download validation, redaction, API-call isolation, native manifests, archive contents, and reproducibility. Historical seven-product fixtures remain regression cases. Regression tests were first observed failing before fixes were applied.

Use `node tools/probe-public.mjs` for credential-free schema reachability only. It does not submit work or overwrite locked schemas. Current reachability observations are in the platform evidence document.

Use `node tools/check-scraper-catalog.mjs test --record` for the new test-only catalog and every currently compatible parameter schema. This command never submits a task. Test packaging uses `npm run package:test`; production generation/promotion must wait for the test gate. Do not treat local HTTP access as proof of Make cloud reachability.

## Platform constraints that shaped the generator

Two limits found on the real account in November 2025 are enforced by local tests, because violating either one makes the whole application fail after deployment:

- **IML string quoting.** Make does not decode backslash escapes inside double-quoted IML literals, so `parseJSON("[\"google\"]")` fails with `IMLError`. Inline JSON and regex payloads use single-quoted literals; `tests/iml-quoting.test.mjs` rejects any generated string that still contains a backslash-escaped quote and requires every `parseJSON` literal to parse.
- **Per-file upload limit.** The Make SDK rejects code files at or above 1 MB after decompression. A generated file whose pretty form exceeds 900 KB is written minified; the same test asserts every generated file stays below 1,000,000 bytes.

Neither check proves the application runs on Make. A deployed-module execution remains the only acceptance evidence for expression behaviour, and the 2026-11-25 report is the reason: the previous quoting passed every local and JSON check while failing on the first real execution. See `docs/evidence/iml-quoting-2026-11-25.md`.

## Line endings and credentials

The schema lock compares LF-normalized digests, and every `sha256`-based check in this package normalizes CRLF first. A Windows working copy that was created before `.gitattributes` existed used to fail `npm run check` with `Schema lock mismatch`; that is now impossible, and the recorded digests do not depend on how the checkout was materialized. `.gitattributes` still pins the files to LF so the archived bytes stay stable.

Test and production API keys are not interchangeable. A production key authenticates against `api.thordata.com` and fails against the test host, so test-environment evidence always needs its own test key; the 2026-12-01 report hit exactly that boundary.

## Explicit API smoke checks

Supply `THORDATA_TEST_API_KEY` or `THORDATA_PRODUCTION_API_KEY` securely in the process environment. Do not paste keys into command arguments or committed files.

```powershell
npm run smoke:test
npm run smoke:production
npm run smoke:test -- --task-id task-id-from-a-prior-submission
npm run smoke:test -- --query "workflow automation" --allow-billable
```

The default checks only the read-only connection endpoint. A query requires `--allow-billable`; production billable checks additionally require the user's applicable authorization. The smoke tool does not retry and never prints a credential, full downloaded data, or sensitive URL. It reports platformValidated=false because a direct API call is not a Make scenario test.

## Make acceptance

Confirm no custom functions are present and validate each package using only its matching environment's connections and endpoints. The user has authorized production package synchronization; the new production SDK catalog must be deployed before its live discovery and full cloud acceptance can be completed. Exercise all currently configured compatible scraper operations with minimal limits when each environment is ready.

Check failed credentials, zero balance, Running/Ready/Failed routing, result retrieval, query Unicode, output Unicode, sanitized execution logs, and retry configuration. Record actual execution identifiers privately; retain only redacted evidence summaries in this repository.

Do not mark scenario blueprints verified until they are exported, imported into a fresh scenario, mapped to the correct environment's connections, and executed. Do not convert unavailable credentials or service failures into a passing check.

## Confirmed native runtime behaviors

The Free-account probes successfully exercised requestless validation, temporary state, inactive branches, false/zero preservation, quoted regular expressions, lazy conditionals, country encoding, JSON redaction, and an exact Unicode data round-trip. Details are recorded in `docs/evidence/native-runtime.md`. These tests use a private probe module, not a declaration that every generated module has already passed live acceptance.

## Current live API outcome

After the user recharged both accounts, Google search succeeded in both environments. Production completed and downloaded all seven scraper types, with Explore succeeding after its input was changed to the documented example URL. Test submissions succeeded, but the final read-only check showed six Running tasks and one failed Amazon task; polling also encountered transport errors. See `docs/evidence/recharge-retest-2026-11-21.md`. These direct HTTP checks did not validate the new production SDK catalog endpoint. Production packaging is now authorized; server rollout and cloud acceptance remain pending.
