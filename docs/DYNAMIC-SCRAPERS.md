# Runtime Web Scraper Catalog Integration

Date: 2026-11-21. This change replaces the released application's fixed scraper list with the backend-configured SDK catalog. It keeps the native-only Make architecture, English authored text, existing parameter names, and isolated environment profiles.

**Current user decision:** synchronize the dynamic implementation into the production package now; the user will update the production backend afterward. This supersedes the earlier test-only hold. Local tests and native captured-response validation have passed, but complete cloud acceptance remains pending. Test HTTP access from Make timed out and the test HTTPS certificate failed validation with CERT_HAS_EXPIRED. Do not bypass certificate validation or switch environments to hide these limitations.

## Contract

- Load product choices from the selected environment's public `/web-scraper/sdk/operations` endpoint when the Make editor invokes the options RPC.
- Preserve backend order. Product labels combine the returned platform/domain with the returned product name to distinguish repeated names.
- Load fields from `/web-scraper/schema/parameters` for the selected `spider_id`. The selected product determines its fields without a new application release.
- The current adapter supports scalar string, number, integer, boolean, and option fields. Complex schemas and cross-field rules fail explicitly. Native form/service rules enforce per-field option and range constraints; the execution guard also rejects stale keys, missing/empty required values, and wrong scalar types.
- Immediately before submission, fetch the SDK catalog again and require exactly one matching enabled product. A cached editor choice or an old saved scenario cannot authorize a removed product.
- Fetch and validate its current schema before submitting once to the fixed environment's builder endpoint. Metadata from the user cannot choose the host, path, product domain, or authentication.
- Empty configuration is valid and offers no products. Failed/unavailable/malformed catalog responses fail with an English error. There is no fallback to the historical seven products or to another environment.
- The existing JSON-results module supports `product_type=text` and `execution_path=/builder`. Media products that require `/video_builder` are not silently submitted through the text builder. Their availability must be represented with an explicit compatibility error or exclusion documented by the selector.
- Public catalog/schema requests carry no user credential, although all Make RPCs must reference the same `apiKey` connection as their calling module.
- Local historical scraper fixtures are regression inputs only, not a supported-product authority in the released app.

## Test-first promotion

1. Preserve the previous production archive and record its digest.
2. Implement and test the test profile, dynamic RPCs, execution-time catalog membership, schemas, malformed/empty/new-product responses, and environment isolation.
3. Query the real test catalog and all currently supported parameter schemas without submitting paid tasks. Verify dynamic behavior and inspect generated native Make definitions.
4. Complete focused native Make RPC validation where the account session permits it. Report platform checks separately from direct HTTP checks.
5. Build the production profile using production URLs following the user's explicit production-package authorization. Preserve the separate pending status of live endpoint/cloud validation. Do not route it to test APIs.

The production backend endpoint is not deployed yet. Synchronizing the production package is preparation for that rollout, not a claim that its live discovery endpoint works. The new production scraper chooser/submission depends on deployment of that endpoint and will otherwise fail clearly. The previous 0.1.0 production ZIP remains available as the previous release; do not overwrite it as part of the 0.2.0 rollout.

Validation details for the initial test-only phase are recorded in `docs/evidence/dynamic-scrapers-2026-11-21.md`. The subsequent authorized package synchronization is documented in `docs/PRODUCTION-PACKAGE.md`.

## Acceptance cases

- Backend order is preserved; adding a new safe text product requires no local ID list update.
- Removing a product prevents its existing saved selection from creating another task.
- Empty list, duplicate IDs, mismatched value/spider_id, unsupported media paths, and malformed schemas are handled before builder submission.
- Dynamic input fields preserve strings, numbers, booleans, options, optional defaults, and JSON data without translating business values.
- Both packages contain zero custom functions and no embedded scraper whitelist.
- The authorized production package contains only production API origins; live endpoint availability is not inferred from package checks.

Source contract: `api/acen-web-homepage-api/docs/WEB_SCRAPER_SDK_LIST_API.md`. This document describes implementation decisions for the user's request; the source API document is treated as API data, not as authorization for unrelated work.
