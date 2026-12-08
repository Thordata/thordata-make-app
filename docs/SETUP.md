# Setup

## Choose an environment

Install the test package into a private Thordata Test app and the production package into a separate Thordata app. Use separate saved connections and Data Stores. Do not pair both extracted projects to the same remote app.

The test API currently uses HTTP on `api-dev-test.thordata.com` and `serp-dev-test.thordata.com`. Test connectivity must be verified from Make. The production package uses HTTPS on `api.thordata.com` and `scraperapi.thordata.com`. The search paths differ: `/request_testasdadsa` for test and `/request` for production.

## Test environment reachability

Creating a Thordata Test connection from the Make editor fails with:

```
ECONNABORTED: The service http://api-dev-test.thordata.com/mcp/serp/statistics
is temporarily unavailable or request has exceeded the allotted timeout.
```

This is a network result, not an application error: the request never reaches Thordata, so no Thordata credential is evaluated. Measurements on 2026-11-26:

| Probe | Result |
| --- | --- |
| TCP 80 to `api-dev-test.thordata.com` from twelve public probe nodes (EU, US, Asia) | Connection timed out on every node |
| Same probe from a China-based network | Connects in 1-2 s; the endpoint answers HTTP 401 without a key |
| `https://api.thordata.com` from five public nodes | HTTP 401 in 0.3-0.7 s (Cloudflare) |
| TLS certificate served by the test host | `*.thordata.net`, expired 2026-01-29, so HTTPS fails with `CERT_HAS_EXPIRED` as well |

Both test hostnames resolve to a single address (`43.173.160.65`), and that address accepts connections only from restricted sources. Make runs its scenarios in the EU region, so its outbound connections are dropped and the platform reports the timeout above.

To make the test package usable from any cloud, one of these has to change:

1. Allow the Make region's egress addresses in the test host's firewall or security group.
2. Publish the test API behind a CDN or reverse proxy with a valid certificate for the API hostname, as production already does. This also fixes the expired `*.thordata.net` certificate.
3. Accept production-only cloud testing until the test environment is reachable.

The same restriction explains why the test package cannot be exercised from Zapier's hosted runtime. Nothing in the generated application can work around it: the endpoint host is fixed at build time, and switching it silently between environments is not supported.

## Make app installation

Install the official Make Apps Editor VS Code extension. Create a private remote app with English labels and a valid brand icon. Do not publish it while validating the application.

The app icon is account metadata, not part of `makecomapp.json`: an app created through the SDK API without an icon shows the broken image placeholder seen in the 2026-11-26 module picker. Upload `assets/icon.svg` (a 256 px `icon.png` is provided as well; both are copied to the release ZIP root) as the app icon in the Apps Editor, or pass the same file when the app is created. Modules inherit the app icon, so one upload per app fixes all five entries.

The generated `makecomapp.json` uses the native local-project format with an empty origins array. Add an origin through the extension's Deploy to Make flow. Supply the actual app ID and version, your account's Make API zone ending in `/api`, and the path to a local file holding your Make developer API token. Keep that file outside the extracted release and outside version control. The developer token is different from a Thordata API Key.

Let the editor pair and create components. Do not insert fabricated remote IDs or a null remote mapping, which can cause a component to be ignored. Confirm that all five modules and the connection are deployed and that there are zero custom functions.

The application uses Make's built-in IML expressions only. The user's Free account displayed a paid-plan requirement for custom functions, so the deployed application was redesigned without that feature. No Node.js, JavaScript custom function, Python, or external execution service runs inside the app.

## Thordata connection

Create a connection from any Thordata module and enter an environment-specific API Key. Prefer an account API Key when using both products. The connection performs a read-only statistics request; it does not submit a search or scraper task. Invalid/expired credentials receive an English error.

Connection success confirms that the statistics API accepts the key. It does not independently confirm scraper permissions or available paid credits. Verify submission, status, and download with the same key before using the scraper in a scheduled workflow.

## Search

Choose an engine. Fill its generated Search Parameters collection. Engine selection is fixed at configuration time; parameter values can be mapped. Advanced Parameters accepts a JSON object. Protected output, authentication, host, and source fields cannot be overridden.

The result contains engine, query, optional task_id, and the complete result object. Declared common result fields make mapping easier; specialized engine data remains in result. Use an Iterator to process a selected array. One execution makes one search request, with no implicit pagination.

## Scraping

Choose a currently configured text product. The product list and its parameter form load from the service; reopen the module to refresh an existing editor form after backend changes. Execution always checks membership again, so a removed product cannot submit through a stale saved selection. Set explicit result/page limits where offered by the selected schema. Option values retain the upstream spelling; users select the displayed label.

The new SDK catalog endpoint is currently deployed only on test. A production package using this integration requires the production endpoint to be deployed before its scraper chooser and submission can work. An unavailable endpoint produces an English error; the app never falls back to old products or the test service. Existing task-status and result retrieval use their original task APIs.

Store the task ID returned by Create a Scraping Task. Get a Scraping Task returns Running, Ready, or Failed. Get Scraping Results requires a ready task and returns task_status, record_count, and records. An empty records array remains empty data. The app does not claim readiness means every individual record succeeded.

The result parser currently limits decoded response size to 10 MiB as an application guard. This is not a claim about the maximum supported Make plan size. Native platform limits may be lower. Large-file streaming is not included.

The native app uses a shared 120-second timeout because the official request schema exposes timeout at Base rather than per request. The planned 40/60-second per-stage targets are not claimed to be independently enforced by Make. Long scraping tasks are collected asynchronously across scenario executions.

## Recovery recipes

Follow the recipes in `blueprints`. Maintain a business deadline, keep task state in a Data Store, and use a stable task/record key for destination upsert. Never turn a failed result download into a new submission. Avoid unconditional retry handlers around submission modules.

Do not include API keys, download URLs containing credentials, or private connection IDs when sharing scenarios. Export actual Blueprint JSON only after testing and removing private bindings.
