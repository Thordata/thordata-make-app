# Make App Development Rules

These instructions apply to all files under this directory.

## Workspace

- Work in `make` on the existing `main` branch.
- Do not create a worktree or another development branch for this task.
- Keep application source, build tools, tests, documentation, and both release packages inside this directory.
- Read sibling integrations as references. Do not modify them as part of this task.
- Preserve unrelated changes, including work in the sibling `zapier` directory.

## Language

- Write all application source, comments, identifiers, configuration labels, help text, validation messages, and application-authored error messages in English.
- Write new developer documentation and package documentation in English.
- This explicit requirement overrides any general workspace rule requesting Chinese code comments.
- Preserve Unicode in user input and retrieved business data, including Chinese search queries, titles, descriptions, object keys, and records.
- Do not translate, strip, transliterate, or ASCII-filter retrieved business data.
- Do not use Unicode escapes or runtime character construction to conceal non-English application text.
- Multilingual regression data is allowed only as clearly identified input/output fixtures; it must not become application interface text.
- The existing Chinese `RESEARCH.md` is historical research, not application source, and must not be included in release packages.

## Two Environments

- Use only Make's built-in IML expressions in the deployed apps. Custom IML function components are forbidden; the user explicitly selected a version compatible with the current Free account.
- Local build/smoke/reference JavaScript is not deployed code. Do not claim its unit tests execute Make's native expression engine.
- Maintain one shared implementation and two explicit build profiles: `test` and `production`.
- Produce separate Make application packages and separate remote application identities.
- Keep endpoint selection fixed at build time. Never expose a free-form API host or environment switch in a connection or module.
- Never fall back from test endpoints to production endpoints, or from production to test.
- Use the exact endpoint map in `DEVELOPMENT.md`; do not infer the test search path from the production path.
- Keep credentials, connection IDs, account-specific deployment bindings, and live execution records out of source control and release packages.

## Execution

- Follow `DEVELOPMENT.md` and record platform validation evidence before claiming Make compatibility.
- Complete implementation tasks in the existing checkout. Documentation-only requests do not authorize starting implementation.
- Run shell commands with the standard toolchain (`npm`, `node`, `git`). No command wrapper is required.
- Use focused checks within this directory. Never treat local JSON validation as proof that a Make scenario runs.
- Never automatically resubmit a scraping task after an unknown submission outcome.
- Do not publish an app, submit a review, push commits, or run paid production scenarios without applicable user authorization.
