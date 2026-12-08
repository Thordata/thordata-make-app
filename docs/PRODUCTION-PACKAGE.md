# Production Package Synchronization

Date: 2026-11-21, updated 2026-11-26. Package version: 0.2.5.

The user explicitly authorized synchronizing the existing dynamic Web Scraper integration into the production package and will update the production backend afterward. This replaces the earlier hold on production packaging. It does not authorize deployment of the backend or publication of the Make app.

## Production behavior

- Product choices use `GET https://api.thordata.com/web-scraper/sdk/operations` through the native `listScrapers` RPC.
- Product fields use `GET https://api.thordata.com/web-scraper/schema/parameters` with the selected spider ID and `lang=en` through `scraperFields`.
- Submission rechecks the current SDK catalog and schema, then sends one request to `https://scraperapi.thordata.com/builder`.
- Enabled text products on `/builder` are loaded in backend order. No fixed seven-product whitelist or stale-list fallback is present in the deployed app.
- Unknown, removed, malformed, or incompatible selections are rejected before submission.
- Runtime requests use production origins only. The app never falls back to test services.
- The package contains zero custom functions, English authored content, and no credentials or private origin bindings.

## Rollout dependency

Deploy the production SDK catalog endpoint before using the new scraper chooser and submission module. An unavailable endpoint produces an explicit error; package verification does not prove the endpoint is online. The scalar parameter adapter supports string, number, integer, boolean, and option fields. Media products, complex fields, and cross-field rules remain outside the current adapter.

Earlier direct production tests completed seven scraper types after the account recharge, but those calls did not exercise the new production SDK catalog or the complete Make cloud app. Those acceptance items remain pending.

## Build and install

Run `npm run package:production` from the source make directory. It builds and verifies only production, generates the extracted project and ZIP under `dist`, and preserves earlier release archives. `dist/SHA256SUMS` records the archive digest.

Extract `thordata-make-production-0.2.5.zip`, open its `app` directory with the Make Apps Editor, and pair it with the intended production Make app. Keep Make developer tokens and Thordata API keys outside the package. This is a native app project, not a one-click scenario Blueprint import.

The package root also carries `icon.svg` and a 256 px `icon.png`. Attach one of them as the app icon when the remote app is created or updated: the icon is account metadata, so it does not travel with the deployed code, and an app created without one shows the broken image placeholder in the module picker (observed on 2026-11-26).

0.2.1 replaced the 0.2.0 package, whose modules failed at execution on the real account because of IML quote escaping; after that deployment, SERP, Make an API Call, and Get a Scraping Task ran successfully on Make cloud. 0.2.2 removed the last undocumented expression from the results path and documented the status-endpoint limitation. 0.2.3 adds the shipped app icon. 0.2.5 makes the schema lock independent of line endings, so a stale Windows checkout can no longer block the release gates. 0.2.4 documents why the test environment cannot be reached from Make cloud or any other public network. See `docs/evidence/iml-quoting-2026-11-25.md`, `docs/evidence/platform.md`, and the reachability section in `docs/SETUP.md`.
