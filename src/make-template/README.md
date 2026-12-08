# Native Make source structure

The manifest and component filenames follow the official Make Apps Editor source and JSON schema. This template was verified against upstream source; it is not represented as an export from a live Make account.

- [Manifest schema](https://github.com/integromat/vscode-apps-sdk/blob/master/syntaxes/local-development/schemas/makecomapp.schema.json)
- [Native component code definitions](https://github.com/integromat/vscode-apps-sdk/blob/master/src/services/component-code-def.ts)
- [Local filename generation](https://github.com/integromat/vscode-apps-sdk/blob/master/src/local-development/local-file-paths.ts)
- [Local component creation](https://github.com/integromat/vscode-apps-sdk/blob/master/src/local-development/create-local-module.ts)

The generated project is unbound: `origins` is empty. Create the private remote app, add its real origin using Make Apps Editor, and deploy the components. The app uses built-in IML expressions only and declares no custom function components. Live platform acceptance remains separate from local validation.

The generator expands locked schemas into conditional request definitions. Additional SERP JSON accepts known visible and hidden schema keys, without injecting hidden defaults. Unknown extra keys are rejected. Location encoding uses ASCII input only; other locations require an explicitly encoded UULE value. JSON syntax errors use Make's own parser errors, so an invalid submission response may require checking the task list even when Make reports a parsing error.

Google Search additionally guarantees the reviewed API-supported `num` parameter in Additional Parameters: it must be an integer of at least 1 and has no default. This explicit exception does not add `num` to engines whose schemas do not support it.
