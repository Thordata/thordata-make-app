# Local Deployment Bindings

Each application must be paired to a different real private Make app. Keep any account-specific binding in an ignored `test.local.json` or `production.local.json` file in this directory, or use the official editor's local origin configuration in a disposable extracted copy.

Do not commit Make developer tokens, Thordata API keys, private connection IDs, or account-specific origins. Release manifests intentionally have no origin until the installer pairs the project through Make Apps Editor.

The target Make API zone and the Thordata API origin are different settings. Changing the deployment zone must not modify the application's fixed Thordata endpoints.
