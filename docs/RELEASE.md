# Release Procedure

1. Keep shared source changes on the existing main checkout and verify only task-owned files.
2. Run source checks and tests.
3. Generate and validate the test app first. Use the same shared implementation and SERP schema lock for the authorized production package; scraper scope comes from the runtime SDK catalog. Preserve earlier release archives.
4. Verify native manifests, environment isolation, function references, and English authored content.
5. Package each authorized environment independently and compare SHA-256 values from identical-input builds. Production package synchronization is authorized for 0.2.0; production endpoint deployment remains a separate readiness requirement.
6. Deploy each extracted archive to its own private Make app and record real platform evidence.
7. Finish recovery scenario exports and refresh the release package if validated blueprints become available.

Archive checksums are written to `dist/SHA256SUMS`. Release manifests record environment, version, catalog digests, file hashes, source revision/dirty state, and platform/blueprint validation status. Generated packages have no Make deployment token or account-specific binding.

Publishing, inviting external organizations, and submitting the Make directory review are separate operations. The current release is a local development deliverable until cloud acceptance is complete; a structurally valid manifest does not imply Make approval.
