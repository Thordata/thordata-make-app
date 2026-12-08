# Dynamic Scraper Integration Evidence

Historical phase note: this records the initial test-only delivery. The user later authorized production package synchronization; see `docs/PRODUCTION-PACKAGE.md`. The observations below remain the evidence from that earlier phase.

Date: 2026-11-21. Delivery scope: test package only, as explicitly requested by the user after the connectivity limitation was observed.

## Implemented behavior

The released test app contains two native RPCs for the SDK product list and parameter fields. The Create a Scraping Task module re-fetches the configured list and current schema before its single Builder request. It has no embedded scraper whitelist, no stale fallback, and no custom IML function dependency. Public catalog/schema requests do not carry an API key.

The scalar text-scraper adapter preserves the backend order, verifies product/domain/schema identity, rejects unknown or missing required fields, and retains typed input values. Media products and unsupported complex schemas are handled explicitly rather than sent to the text builder.

## Direct test API checks

The SDK catalog returned HTTP 200/code 0 from this machine. Its observed size changed from six to seven during development. All currently configured compatible products had readable, matching parameter schemas. The safe read-only report is `scraper-catalog-test.json`; no Builder requests were made for these checks.

## Native Make checks

The actual generated pre-submission guard expressions were exercised in the existing private Make validation scenario using captured public catalog/schema data. HTTP response bodies were substituted as explicit test inputs, and the Builder request was excluded. This isolates native expression behavior from server reachability.

- A valid current product with string, number, and option parameters passed.
- A synthetic newly configured product ID passed without adding an ID to the application source.
- Omitting a current required field produced the intended English DataError before submission.
- Removing the selected product from the supplied catalog produced the intended selection DataError and no output bundle, including when the catalog became empty.
- Missing properties in Make map output were confirmed to remain null slots. The generator and regression model were corrected accordingly.
- Native regex literals were corrected to preserve a single backslash layer; the earlier double-escaping failure is covered by regression tests.

The positive native screenshot is retained privately as `docs/evidence/raw/dynamic-catalog-native-proof.jpg` and is excluded from release archives.

## Unresolved external connectivity

A real Make cloud GET to the test HTTP SDK catalog timed out after 120 seconds with ECONNABORTED/ConnectionError and returned no output bundle. An HTTPS request to the same test hostname from this machine failed certificate validation with CERT_HAS_EXPIRED. Certificate checks were not disabled, and no production endpoint was used as a substitute.

Consequently, cloud-to-test-server RPC loading and a complete scraping lifecycle are not claimed as verified. The current delivery is the updated test app plus local and native parsing/validation evidence. The user requested that production synchronization be deferred; the previous production archive remains unchanged.

The complete automated regression suite passed 118 tests after the native compatibility fixes. These include catalog/order/new-ID cases, malformed and empty responses, RPC scope/limits, environment isolation, and test-only packaging preservation. Native captured-response cases were executed separately as described above.
