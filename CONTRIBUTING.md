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

## Keep personal email out of commits

Enable **Keep my email addresses private** and **Block command line pushes that expose my email** in [GitHub email settings](https://github.com/settings/emails) before merging on GitHub. Copy the no-reply address shown there. In each trusted clone, review the hooks, run `git config --local user.email "YOUR_GITHUB_NOREPLY_ADDRESS"` with that address and run `git config --local core.hooksPath .githooks`. Check both identities with `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT`.

Local hooks check staged content and outgoing commit identities. They cannot inspect commits created on GitHub. Verify the selected email before confirming a web merge. Keep private addresses out of commit messages and co-author trailers too.

## Manual acceptance after UI changes

Use only disposable profiles. Run `node tests/manual-fixtures.mjs` with the browser environment above. Open the generated folder and record pass, fail or blocked for each check. Keep real browsing data and screenshots out of reports.

- **Reading.** On a synthetic HTTPS page with a repeated word, cancel a grant and verify capture is unavailable. Grant one host. Select the second occurrence, tag it and add a question. Reload, pause, resume and revoke. Only the selected occurrence should return while access is active.
- **Keyboard.** Extend a selection by word with Option+Shift+Right on macOS or Ctrl+Shift+Right on Windows. Verify the palette appears without saving. Disable single-key shortcuts and use Tab and Enter. Check focus, Escape and screen reader announcements at narrow widths in English and Japanese.
- **PDF.** Drop `examples.pdf` onto the Yomiiro reader. Zoom in, mark BlueExample on page 1 and add a note. The reference must stay inert. Page 2 must have no inherited mark and page 3 should report no selectable text. Reopen `renamed.pdf` to recover the mark and note. Expect a separate document for `changed.pdf`. Check that a web PDF prompts for a saved copy.
- **Review and export.** Filter the library, review one passage and mark it understood. Confirm its tag stays intact. Compare a quote-only preview with the copied text. Verify no extra notes, URLs or file paths appear. Cancel a second export.
- **Recovery.** Create an encrypted backup and restore into a second disposable profile. Check that a wrong password and cancellation leave its data unchanged. Verify the successful restore offline after restarting Chrome.
