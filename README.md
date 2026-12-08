# Thordata for Make

Structured search results and asynchronous web scraping tasks, running inside your Make scenarios. One source tree builds separate test and production applications.

The application includes 34 search engines, a runtime-configured text scraper catalog, one API Key connection, and five modules:

| Module | Purpose |
| --- | --- |
| Run a SERP Query | Execute one structured search with an engine-specific form |
| Create a Scraping Task | Submit one scraping input and return its task ID |
| Get a Scraping Task | Read Running, Ready, or Failed without submitting new work |
| Get Scraping Results | Download ready JSON records and preserve their original language |
| Make an API Call | Call the supported API families with the saved connection |

All application text and code comments are English. Search queries and retrieved records preserve Unicode, including Chinese. No translation service is involved.

## What this gives a Make scenario

Thordata is compliance-first web data infrastructure, and this app puts it behind Make's own modules — the native build needs no paid custom-function feature, just one API Key connection.

- **Live search results as structured rows.** Run a SERP Query draws on 34 search engines and returns rows a scenario can map directly, instead of markup for the scenario to parse. Priced from [0.70 USD per 1,000 responses](https://www.thordata.com/pricing/serpapi?op=cianna&from=techpilot).
- **Scraping that outlives a single execution.** Create a Scraping Task returns a task ID and the job keeps running server-side, so a scenario can submit in one run and collect in another. The text operations available are served at runtime by the [Web Scraper API](https://www.thordata.com/products/web-scraper?op=cianna&from=blog).
- **The page behind the result.** When a workflow needs the full page rather than the listing, the [Webpage API](https://www.thordata.com/products/webpage?op=cianna&from=Fahd) turns a public URL into clean content for the next module.
- **A real network underneath.** Collection runs out of [100M+ residential IPs across 190+ countries](https://www.thordata.com/products/residential-proxies?op=cianna&from=techpilot) at 99.9% uptime, so a scheduled scenario keeps producing data when a page layout changes.
- **The same data outside Make.** Where a job belongs in code rather than a scenario, the [hosted MCP server](https://www.thordata.com/products/serp-api/mcp-server?op=cianna&from=mcp) serves the same search data to MCP clients.

Common patterns: tracking keyword positions on a schedule, monitoring competitor listings and prices, checking local results across a set of cities, and collecting public pages into a dataset or warehouse.

New accounts get 500 free credits on sign-up, no credit card required. The [SERP API product page](https://www.thordata.com/products/serp-api?op=cianna&from=blog) covers what the endpoint returns.

This app is built for public web data. It is not intended for accessing private or authenticated content, or for activity that conflicts with a site's terms.

## Development

For building from source, work in the repository's make directory on main. These commands are for the source checkout, not an extracted installation package. Use Node.js 22 or newer and Python 3.11 or newer:

```powershell
npm ci
npm run check
npm test
npm run package:test
npm run package:production
```

The user has authorized the 0.2.0 production package to be synchronized with the dynamic test implementation. The packages are generated separately under `dist`:

- `thordata-make-test-0.2.5.zip`
- `thordata-make-production-0.2.5.zip`; the previous 0.1.0 production ZIP remains preserved.

Each has an extracted application directory and a SHA-256 checksum in `dist/SHA256SUMS`. Packages contain official Make Apps Editor local-project metadata with no private account binding. They are not npm packages or one-click ZIP imports.

Version 0.2.1 fixes the runtime defect that made every 0.2.0 module fail on the real account: inline JSON is now emitted with single-quoted IML literals, because Make does not decode backslash escapes inside double-quoted literals. It also minifies the few generated files that exceeded the Make 1 MB per-file upload limit, so the package can be deployed as generated. See `docs/evidence/iml-quoting-2026-11-25.md`.

Version 0.2.2 replaces the one remaining undocumented expression in the results path and documents that a nonexistent task ID can still be reported as Running. After the 0.2.1 deployment, Run a SERP Query, Make an API Call, and Get a Scraping Task executed successfully on Make cloud; Get Scraping Results and Create a Scraping Task have not run yet.

Version 0.2.3 adds the shipped app icon (`icon.svg` in the package root). The apps deployed before it were created without an icon, which is why the module picker showed a broken image placeholder for the app and its five modules.

Web Scraper choices and fields come from the active environment's SDK catalog and parameter endpoints. Backend ordering is preserved, and membership is checked again before each submission. No fixed seven-product fallback is shipped. The production package targets `https://api.thordata.com/web-scraper/sdk/operations`; the user will deploy that backend endpoint separately. Package synchronization does not establish endpoint availability or cloud acceptance. See `docs/PRODUCTION-PACKAGE.md`.

## Install

1. Extract the correct package.
2. Create a private app in your Make account: Thordata Test for the test package, Thordata for production. Attach `icon.svg` (or the 256 px `icon.png`, both in the package root) as the app icon; the icon is account metadata rather than project code, and an app created without one displays the broken image placeholder in the module picker.
3. Use the native-only application build. It has no custom IML function components and does not require the paid custom-function feature.
4. Open the extracted app directory in VS Code with the official Make Apps Editor extension.
5. Right-click `makecomapp.json`, choose Deploy to Make, and add the correct origin using the actual app ID, Make API zone, and a locally stored Make API token.
6. Pair/deploy the components, then create a Thordata API Key connection in a scenario.

Test and production have independent app identities, saved connections, and API hosts. There is no runtime environment switch and no fallback between environments. Use the account API Key appropriate for the selected environment; a SERP-only token may not authorize scraper status/download operations.

See `docs/SETUP.md`, `docs/API-CONTRACT.md`, and `docs/TESTING.md` for details. `DEVELOPMENT.md` records the full development contract and pending platform gates.

## Scraping workflow

Create a task once, store the returned task ID, then check its status in later scenario executions. Download results only when Ready. Keep a deadline and record Failed/expired tasks. Do not retry task creation merely because the submission response was lost; the service may already have accepted the work.

The `blueprints` directory currently contains scenario recipes. Actual importable scenario blueprints require creation/export and validation in the target Make account. Recipes are not presented as tested Blueprint JSON files.

## Validation status

Local tests cover reference transformations, generated native expression structure, source/schema checks, manifest structure, environment isolation, Unicode preservation, and reproducible archives. Local JavaScript reference helpers are not shipped in the application. These checks do not execute Make's IML evaluator or prove cloud deployment.

Real Make execution, credential compatibility, and production paid-operation checks remain explicit platform acceptance items until recorded in `docs/evidence/platform.md`. Do not describe the packages as Make-verified before those checks are complete.

The Free-account native-expression probes and Unicode round-trip have passed. Following the account recharge, direct Google search succeeded in both environments and all seven production scraper types completed and downloaded results. Test submissions succeeded, but six tasks remained Running and Amazon failed at the final check. The full deployed-module and recovery-template acceptance remains incomplete; see `docs/IMPLEMENTATION-STATUS.md` and `docs/evidence/recharge-retest-2026-11-21.md`. No package was synchronized as part of that retest.
