# IML quoting and upload limits: field evidence, 2026-11-25

Source: real-account testing in the Make organisation recorded in the 2026-11-25 bug report. This note records only the defect mechanism and the local fix; the re-run on the Make platform is still pending.

## What failed

Both applications were deployed as private apps (`thordata-test-0ssk5t` v1 and `thordata-k6fz1o` v1). The production connection passed the read-only cloud check, so the network and the credential path were sound. Every scenario execution of `Run a SERP Query` then failed with the same runtime error:

```
IMLError
Function 'contains' finished with error!
Function 'parseJSON' finished with error!
Unexpected token '\', "[\,\,\,\,\"... is not valid JSON
```

Seven manual executions failed identically, one credit each. The failure occurred on the engine whitelist guard, before any HTTP request was sent, so no Thordata credits were consumed.

## Root cause

The generator emitted inline JSON as a **double-quoted** IML literal with backslash-escaped quotes:

```
contains(parseJSON("[\"google\",\"google_ai_mode\",…]"), parameters.engine)
```

Make's IML lexer does not decode those escapes: the runtime received the payload with the backslashes still present, `parseJSON` rejected it, and `contains` propagated the error. Because the same helper produced every operation-list guard, the defect reached every module that validates against a list of accepted values:

| Module | Occurrences in the generated code |
| --- | ---: |
| `runSerpQuery` | 35 |
| `makeApiCall` | 6 |
| `getScrapingResults` | 2 |
| `getScrapingTask` | 1 |

## Fix

Inline payloads that carry quotes or regex backslashes are now emitted as **single-quoted** IML literals, where those characters stay literal:

```
contains(parseJSON('["google","google_ai_mode",…]'), parameters.engine)
```

The same helper covers the status lists (`'["Running","Ready","Failed"]'`), the accepted business codes (`'["0","200"]'`) and the service lists (`'["SERP","Web Scraper Submission","Web Scraper Tasks"]'`). Regular-expression literals moved to the same quoting rule, so a pattern such as `^[A-Za-z0-9_-]{1,200}$` no longer carries `\\` sequences that the runtime would also keep.

## Second blocker: per-file upload limit

The Make SDK rejects code files above 1 MB, measured after decompression (900,000 and 1,000,000 bytes passed; 1,100,000 failed; a 112 KB gzip upload of the same file was still rejected). The pretty-printed `runSerpQuery` code files exceeded that limit, so the release package could not be deployed as generated — including through the official Apps Editor extension.

The build now minifies a generated file when its pretty form exceeds 900 KB. Sizes after the change:

| File | Before | After |
| --- | ---: | ---: |
| `run-serp-query.communication.iml.json` | 1.44 MB | 520 KB |
| `run-serp-query.mappable-params.iml.json` | 1.44 MB | 475 KB |
| `general/common.json` | 1.00 MB | 322 KB |

## Local verification

- `npm test` covers both classes: no generated IML string may contain a backslash-escaped quote, every `parseJSON` literal must parse as JSON, and every generated file must stay below 1,000,000 bytes.
- The generated applications still pass `verify-artifacts`, including environment parity with the minified files.
- A scan of the built `app` directory finds zero backslash-escaped quotes left in any IML string.

## Still pending

The fix is validated locally only. Re-running `Run a SERP Query` and `Get a Scraping Task` in the deployed Make apps is the acceptance step that proves the quoting change on the real engine. Two further findings from the same report are outside the generated code:

- The test environment uses plain HTTP and is unreachable from Make cloud (`ECONNABORTED`), so the test application cannot execute there.
- The test account had no credits, so the submission, status, and download chain could not be exercised (HTTP 200 with business code 402).
