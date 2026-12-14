# Contributing

Use small pull requests with a clear description, synthetic reproduction and test results. Keep personal data out of fixtures, screenshots, logs and commit metadata. Use a verified GitHub no-reply email. Report possible vulnerabilities through [the confidential channel](SECURITY.md).

## Local build

Use Node 26.15.0 and npm 11.21.3. Run the following from the repository root. Development installs contact the npm registry.

```sh
npm ci --ignore-scripts --no-audit
npm test
npm run check:package
```

The last command validates the manifest and license notices and compares two clean rebuilds. Only use the output of a successful build. In a disposable Chrome profile enable Developer mode at `chrome://extensions`, choose **Load unpacked** and select `build/safety/`. The `dist/` folder is a separate lab with test fixtures.

For browser tests use Chrome for Testing. Set `CHROME_FLOOR_PATH` and `CHROME_STABLE_PATH` to the full executable paths for the versions in `tests/matrix.mjs`. Set `CHROME_PATH` to the stable executable and `STRICT_PROXY=1`. Run `npm run check` for the lab and `npm run test:phase5` for the preview. Never use a personal browser profile.

Run `npm run check:dependencies` for registry audits, signature checks and version checks. Explain changes to package locks, permissions, storage formats, security boundaries or third-party notices. Document remaining risks and tests you could not run.

## Maintainer release preview

Run `npm ci --prefix tools/release --ignore-scripts` and `node tools/release/check.mjs` to test version updates offline after installation. On clean, protected main, `node tools/release/run.mjs` uses GitHub CLI authentication to preview changes. Only an authorized maintainer should add `--draft` to open or update a draft pull request. Publication is a separate manual decision.
