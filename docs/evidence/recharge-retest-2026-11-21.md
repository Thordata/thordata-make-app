# API Retest After Account Recharge

Date: 2026-11-21. Final existing-task status check: 10:30 China Standard Time.

Both environment credentials were read from the user-authorized external file. No credential value or credential-bearing download address is included in this report. This retest calls Thordata directly and does not represent Make cloud end-to-end acceptance.

## Results

| Capability | Test environment | Production environment |
| --- | --- | --- |
| Google search, num=1 | Success, one organic result | Success, one organic result |
| Company information | Submitted; final check Running | Ready; one record downloaded |
| Job listing | Submitted; final check Running | Ready; one record downloaded |
| YouTube keyword, one post | Submitted; final check Running | Ready; one record downloaded |
| YouTube Explore | Submitted; final check Running | Ready; ten records downloaded using corrected documented URL |
| Facebook profile | Submitted; final check Running | Ready; one record downloaded |
| Twitter/X profile | Submitted; final check Running | Ready; one record downloaded |
| Amazon category, one page | Failed; service detail: 520 Other Errors - Other undefined errors | Ready; 27 records downloaded |

The previous insufficient-balance responses no longer occur in these attempts. Test Google also no longer returns the previous business code 400.

Production completed all seven scraper operations, with 42 downloaded records and no record-level errors reported by the harness. The first Explore request used `/feed/explore` and reached terminal Failed with a hashtag-parameter extraction error. One new production task used the existing Dify documentation example `/feed/storefront?bp=ogUCKAU%3D` and succeeded. The reusable minimal-input fixture now uses that documented URL. This was a deliberate corrected-input attempt after a known terminal failure, not a retry of an unknown submission.

Test submitted all seven tasks successfully. Five status-polling runs encountered transport failures after observing Running; the Twitter/X check reached its five-minute wait budget while still Running. A final read-only batch query returned Running for all six non-Amazon tasks and Failed for Amazon. The task-list endpoint contained only the completed Amazon failure among the current test tasks. This is consistent with pending/missing results, but does not identify the precise backend cause. Investigate test task execution and result persistence using the retained task IDs.

## Scope and remaining limitations

- Two search requests and fifteen scraper submissions were made across the initial run and the corrected production Explore attempt.
- No uncertain or still-running task was resubmitted. Local waiting does not cancel upstream tasks.
- Existing task IDs remain in the ignored local JSONL journals for follow-up; they are omitted from the public summary files.
- The test SDK catalog and current scalar parameter schemas remain readable directly from this machine.
- Test HTTPS still fails certificate validation with CERT_HAS_EXPIRED. Certificate validation was not bypassed.
- The Make cloud connectivity limitation is separate from account balance; cloud deployment/acceptance was not retried in this run.
- Neither application package was rebuilt or synchronized. The user's production-package hold remains in effect.

## Evidence

- `recharge-retest-2026-11-21.json`: aggregate result with the corrected production Explore attempt identified.
- `api-smoke.json`: initial full retest, preserving the original Explore failure.
- `explore-corrected-2026-11-21.json`: corrected-input success.
- `recharge-pending-status-2026-11-21.json`: final read-only test task states.
- `recharge-diagnostics-2026-11-21.json`: sanitized service task-list details.
- `api-smoke-before-recharge-2026-11-21.json`: preserved previous balance-blocked evidence.
