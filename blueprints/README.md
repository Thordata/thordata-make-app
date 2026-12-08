# Scenario Recipes

These are setup recipes, not importable Make Blueprint JSON files. Real exports require the target Make account and must be validated after import. Each environment uses its own app, connections, and Data Stores.

## SERP to a spreadsheet

Schedule -> Run a SERP Query -> Iterator over the chosen result array -> destination upsert. Map title, URL, and other relevant fields from the declared interface or complete result. Use a stable query/date/URL key to avoid duplicate rows on retries.

## Submit a scraping task

Input -> Create a Scraping Task -> Data Store insert. Persist environment, task_id, scraper selection, submitted_at, business reference, state=pending, and an expires_at business deadline. Do not persist keys or downloaded addresses.

If submission succeeds but persistence fails, inspect execution history and the upstream task list before running creation again. Automatic resubmission is unsafe because upstream acceptance may already have occurred.

## Collect scraping results

Run every five minutes if the Make plan permits it. Read pending rows, reject environment mismatches, and query status. Keep Running rows pending. On Ready, get results and upsert each record using task ID plus stable record ID/index, then mark delivered. On Failed, record the failure state. Move rows older than the default 24-hour business deadline to manual review without creating new tasks.

The deadline is a workflow policy, not an upstream expiration guarantee. Destination append-only operations cannot guarantee exactly-once delivery across a crash; document that limitation or use upsert.
