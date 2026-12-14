---
name: writing-tests
description: Write and run tests for this repository's VS Code MQTT extension. Use when adding or changing tests.
---

# Writing tests

## Test setup

- Tests are TypeScript integration tests under `src/tests`; `src/tests/commands.test.ts` covers extension commands and `src/tests/webviews.test.ts` covers the MQTT webview.
- Tests use Mocha, Chai, and `vscode-extension-tester` (ExTester) to exercise the extension in VS Code. Shared setup and browser/workspace helpers are under `src/tests/utils`.
- `npm run test-compile` compiles tests into `out/tests`. The ExTester runner executes the compiled files.
- `npm run test` runs the full suite. Its `pretest` hook compiles tests, builds the webview, and starts the local MQTT broker; `posttest` stops the broker.

## Running tests

When working on one test, run it individually first using Mocha's grep filter:

```sh
npm run test -- --grep "saves profile to settings.json"
```

The grep value can be a test-title substring or regular expression. This still runs the normal `pretest` and `posttest` setup/cleanup hooks.

Before starting ExTester, the runner removes the previous `logs/test-output.log`, `test-resources/test.log`, and `test-resources/chromedriver.log` files so they contain only the current run's logs. It leaves other test resources, including screenshots, untouched.

After all tests have been added or modified, run the entire suite:

```sh
npm run test
```

Do this to verify the tests work together and that cleanup is working across the suite—not just for the individually selected test. Workspace hooks live in `src/tests/setup.ts`: one shared workspace is opened in the root `before`, reset in the root `beforeEach`, and cleaned up in the root `afterEach`. Set `E2E_FRESH_WORKSPACE=1` to use the older fresh-workspace-per-test behaviour. For the full CI checks, use `npm run test:ci`.

## Debugging tests

When investigating a test failure or flake, read all three logs:

1. `logs/test-output.log` — ExTester output, test results, and captured stdout/stderr from the runner.
2. `test-resources/test.log` — VS Code test and WebDriver diagnostic trace.
3. `test-resources/chromedriver.log` — ChromeDriver diagnostics.

On GitHub Actions, these are copied into the `test-logs-<os>` artifact when the `TEST_VERBOSE` repository variable is set to `True`.
