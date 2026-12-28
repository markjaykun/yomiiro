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

To check an upgrade, build the candidate first. With the same disposable Chrome test setup, run `node tests/upgrade.mjs /path/to/previous/build/safety` using a trusted unpacked Yomiiro build from a previous version. The test reuses a temporary extension path and browser profile across a restart. It verifies that saved records survive unchanged and follow-ups still omit unselected notes and explanations.

Run `npm run check:dependencies` for registry audits, signature checks and version checks. Explain changes to package locks, permissions, storage formats, security boundaries or third-party notices. Document remaining risks and tests you could not run.

## Checks and change history

Run development checks locally. On public pull requests targeting main, a time-limited GitHub-hosted Linux job runs unit, packaging and release-tool checks with read-only repository access. It uses no release credentials. Keep browser and accessibility testing on disposable local profiles.

Use a Conventional Commit title such as `fix: keep a PDF note after zooming`. Explain user-visible changes in the PR. Release Please proposes entries in [CHANGELOG.md](CHANGELOG.md) from merged commits. Review the generated notes for accuracy and remove private examples before merging. Leave older entries intact.

## Preparing a release PR

Run `npm ci --prefix tools/release --ignore-scripts` and `node tools/release/check.mjs` for an offline simulation after installation. Use a full clone. Each merged version manifest starts a new changelog interval. Drafts use plain version headings and link individual commits so notes work before the tag exists. Run the repository scripts to apply this format. The draft label identifies the starting version so earlier merges can retain their labels without blocking new drafts. On clean, protected main, `node tools/release/run.mjs` uses GitHub CLI authentication to preview changes. Add `--public` for a public repository. A maintainer can append `--draft` to create or update a draft.

For hosted preparation, the owner selects **Actions → Prepare release PR → Run workflow** on main. The workflow checks the repository identity, visibility and protected head before writing. It uses a short-lived GitHub App token. The owner reviews the changelog and version files, marks the PR ready, approves and merges it. Preparation stops at the draft PR. Use the hosted bot for releases that should publish automatically.

### One-time GitHub App setup

1. Create a dedicated GitHub App without webhooks. Grant repository read/write for Contents, Pull requests and Issues (for labels). Install only on Yomiiro. Grant no protection bypass.
2. Restrict the **release-draft** environment to the main branch. Set its variable `RELEASE_APP_CLIENT_ID` and environment secret `RELEASE_APP_PRIVATE_KEY`. Keep the key out of source control, chat, job logs and contributor workflows.
3. Keep the default Actions token read-only. Review changes to workflows and release scripts before dispatch. If the environment cannot be restricted to main, use the local preview and draft commands instead.

## Publishing a GitHub Release

Keep the bot's title `chore(main): release X.Y.Z` and review the five release files. When the owner merges the same-repository release bot PR into protected main, **Publish GitHub release** runs automatically. Ordinary merges, manually authored PRs and closed unmerged drafts do not publish. Use a merge commit or squash merge so the version changes appear together.

1. The read-only job checks out the merge SHA, runs unit tests, verifies the extension inventory and compares two clean rebuilds. It checks the version increase, changelog heading and root ZIP manifest.
2. A separate job uses the repository token with Contents write access. It creates `vX.Y.Z` at the merge commit and publishes the newest changelog entry with `yomiiro-X.Y.Z.zip` and `yomiiro-X.Y.Z.zip.sha256`. It downloads both assets to compare their bytes. This job needs no App key or Store credentials.
3. For manual Chrome Web Store submission, download both assets from [GitHub Releases](https://github.com/markjaykun/yomiiro/releases). Run `shasum -a 256 -c yomiiro-X.Y.Z.zip.sha256` in their directory with the actual version. After it passes, upload only the versioned extension ZIP to the existing listing. GitHub's source archives contain the repository.

For a transient failure, rerun the original workflow. Rerun all jobs if the temporary artifact has expired. A matching published release is verified again. If a draft, mismatched tag or incompatible assets remain, inspect the release and merge SHA before retrying. The workflow never moves an existing tag or overwrites published assets.

## Keep personal email out of commits

Enable **Keep my email addresses private** and **Block command line pushes that expose my email** in [GitHub email settings](https://github.com/settings/emails) before merging on GitHub. Copy the no-reply address shown there. In each trusted clone, review the hooks, run `git config --local user.email "YOUR_GITHUB_NOREPLY_ADDRESS"` with that address and run `git config --local core.hooksPath .githooks`. Check both identities with `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT`.

Local hooks check staged content and outgoing commit identities. They cannot inspect commits created on GitHub. Verify the selected email before confirming a web merge. Keep private addresses out of commit messages and co-author trailers too.

## Manual acceptance after UI changes

Use only disposable profiles. Run `node tests/manual-fixtures.mjs` with the browser environment above. Open the generated folder and record pass, fail or blocked for each check. Keep real browsing data and screenshots out of reports.

- **Reading.** On a synthetic HTTPS page with a repeated word, cancel a grant and verify capture is unavailable. Grant one host. Select the second occurrence, tag it and add a question. Reload, pause, resume and revoke. Only the selected occurrence should return while access is active.
- **Keyboard.** Extend a selection by word with Option+Shift+Right on macOS or Ctrl+Shift+Right on Windows. Verify the palette appears without saving. Disable single-key shortcuts and use Tab and Enter. Check focus, Escape and screen reader announcements at narrow widths in English and Japanese.
- **PDF.** Drop `examples.pdf` onto the Yomiiro reader. Zoom in, mark BlueExample on page 1 and add a note. The reference must stay inert. Page 2 must have no inherited mark and page 3 should report no selectable text. Reopen `renamed.pdf` on page 3 and return to page 1 to recover the mark and note. Expect a separate document for `changed.pdf`.
- **Web PDFs.** Open a public synthetic HTTPS PDF without a saved site grant. Use the toolbar to reopen it directly, then return to the original tab. Enable automatic opening for that origin, reload, and check it opens once. Pause, exclude or revoke access and check that automatic opening stops. A redirect or sign-in response should offer the file picker.
- **Touch.** On a touchscreen computer, tap a PDF word, check the selection, then tap a tag. Verify that scrolling and adjusting web selection handles do not save a mark on their own.
- **Review and export.** Filter the library, review one passage and mark it understood. Confirm its tag stays intact. Compare a quote-only preview with the copied text. Verify no extra notes, URLs or file paths appear. Cancel a second export.
- **Recovery.** Create an encrypted backup and restore into a second disposable profile. Check that a wrong password and cancellation leave its data unchanged. Verify the successful restore offline after restarting Chrome.
