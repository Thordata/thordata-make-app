# Changelog

## 0.2.5 - 2026-12-03

- Make the schema lock independent of line endings. The 2026-12-01 test run hit `Schema lock mismatch` on a working copy that still held CRLF files from before `.gitattributes` existed: pulling the attribute does not rewrite files already checked out. Digests are now computed over LF-normalized text, the same rule covers the Zapier artifact digests, and a regression test pins it.
- `npm run verify:artifacts` now builds both profiles first, so it no longer fails with `build/production/app` missing on a fresh checkout.
- Document the credential boundary (test and production keys are not interchangeable) and a usage/billing section: the statistics endpoint covers SERP only, scraper billing has to be reconciled in the console, and the package ships no wallet module.

## 0.2.4 - 2026-11-26

- Document why creating a Thordata Test connection fails with `ECONNABORTED`. The test host accepts connections only from restricted sources: twelve public probe nodes time out on TCP 80 while a China-based network connects in 1-2 s, and the certificate it serves is an expired `*.thordata.net` wildcard. Make runs in the EU region, so the connection is dropped before any Thordata credential is evaluated. No application change can fix this; `docs/SETUP.md` lists the three ways to unblock it.

## 0.2.3 - 2026-11-26

- Ship the app icon. The module picker showed a broken image for the app and for all five modules because the remote apps were created without an icon; the icon is account metadata and is not part of `makecomapp.json`. `assets/icon.svg` is now the single brand source, copied into the release package as `icon.svg`, and the setup, README, and production package documents say to attach it when the app is created or updated.
- A missing icon now fails packaging with an explicit error instead of shipping a package that installs a blank entry.

## 0.2.2 - 2026-11-26

- Replace the last undocumented IML combination in the results path: `length(toBinary(body))` became `length(body)`. `length` is documented for text and arrays, and the results module had never been executed on Make, so this was the same class of latent defect as the quoting bug. A character count is a conservative bound for the 10 MiB byte budget. A regression test asserts the generated app no longer contains `toBinary`.
- State the status-endpoint limitation where users meet it: a nonexistent task ID can be reported as `Running`, so the Task ID field help and the packaged README now say that Running means "not finished or unknown" rather than proof of existence.
- Record the 2026-11-25 real-account results: Run a SERP Query, Make an API Call, and Get a Scraping Task executed successfully on Make cloud; the production SDK catalog endpoint is still pending.

## 0.2.1 - 2026-11-25

- Fix the blocking runtime error reported from the real Make account: generated IML passed JSON payloads as double-quoted literals with backslash-escaped quotes. Make IML does not decode those escapes, so `parseJSON("[\"google\",…]")` failed with `IMLError` in every module that validated an operation list. Inline JSON and regex payloads now use single-quoted IML literals where backslashes and quotes stay literal.
- Keep every generated code file below the Make SDK upload limit (1 MB per file, measured after decompression). Files that would exceed ~900 KB pretty-printed are written minified; the largest code file drops from 1.44 MB to about 520 KB, so the release package can be deployed as generated, including through the official Apps Editor extension.
- Add regression tests for both classes of defect: no IML string may rely on backslash escapes, every `parseJSON` literal must parse, and no generated file may exceed the upload limit.
- Report file sizes and quoting rules in the testing documentation.

## 0.2.0 - 2026-11-21

- Load available text scrapers and parameter fields through native Make RPCs.
- Recheck the configured SDK catalog and fresh schema before every submission.
- Remove the deployed fixed scraper whitelist and preserve backend ordering.
- Reject removed products, incompatible media paths, stale parameters, and malformed discovery data without a legacy fallback.
- Support test-only packaging while production API rollout and test-gate promotion are pending.
- Synchronize the dynamic implementation into a separately built production package on explicit user authorization; retain the previous archives and mark production SDK endpoint rollout as pending.

## 0.1.0 - 2026-11-20

- Added one shared source tree and isolated test/production build profiles.
- Added five Make modules for SERP, scraper submission/status/results, and supported API calls.
- Added schema-derived forms for 34 search engines and seven scraper operations.
- Added English validation/errors and Unicode-preserving data handling.
- Added local regression tests, native manifest checks, deterministic ZIP packaging, and checksums.
- Replaced the initial custom-function architecture with built-in IML after the user selected compatibility with the current Free account.
- Added setup and recovery recipes with explicit pending Make-platform verification.

This is a development release until its Make-platform acceptance evidence is recorded. It has not been published to the Make directory.
