# Native Make Runtime Evidence

Date: 2026-11-20. Account plan: Free. Application visibility: private.

The following probes ran as actual operations in a private Make scenario, without custom IML functions or Thordata HTTP requests.

| Probe | Actual result |
| --- | --- |
| Requestless `response.valid` with condition false | DataError with the exact authored English rejection message; no output bundles |
| Requestless `response.temp` persisted into a later step | The later output contained the stored marker |
| A false branch with `response.temp` | The inactive branch did not overwrite the marker |
| `ifempty(false, true)` | false |
| `ifempty(0, 99)` | 0 |
| Anchored quoted regex via replace | Valid task identifier matched |
| Lazy `if(true, 'ok', parseJSON('not-json'))` | ok; the inactive invalid parser was not evaluated |
| Country regex with canonical country values | Canonical values preserved |
| Country regex with lowercase two-letter codes | Normalized to canonical country values |
| JSON serialization, literal split/join replacement, and parsing | Known values redacted and unrelated values preserved |
| A JSON parameter containing Han keys/text, mixed languages, emoji, quotes, newlines, and a supplementary-plane character | Output JSON was exactly equal to the original input after createJSON/parseJSON |

Early scenario runs had a disconnected module and therefore did not execute it. Those runs are excluded from evidence. After correcting the actual exported scenario graph, each successful probe showed one operation with an output bundle, and the negative guard showed one failed operation with DataError. Requestless validation is effective; no extra read-only HTTP validation request is required.

The private application/scenario identifiers are recorded in ignored local deployment metadata. A screenshot of the Unicode result is retained under `docs/evidence/raw/native-unicode-proof.jpg`, outside release archives and source control.

These checks establish the listed native expression behaviors on the Free account. They do not substitute for all five deployed-module executions, every search engine, all scraper lifecycles, or recovery-template acceptance.
