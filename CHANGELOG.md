# Changelog

Changes are listed newest first. A version in this file does not by itself indicate a published Chrome Web Store build.

## 0.3.1 (2026-12-28)


### Bug Fixes

* make saved questions easier to find, review and resume ([a688811](https://github.com/markjaykun/yomiiro/commit/a6888112a72fd84df7af85ced07f0eeb04955a48))

## 0.3.0 (2026-12-28)


### Features

* bind local explanations to saved passages and preserve them in encrypted backups ([d4a2240](https://github.com/markjaykun/yomiiro/commit/d4a224028b677c3eeeaf563dee7fdc31cb05205f))
* resume an editable question with opt-in sharing of one prior explanation ([bc377e3](https://github.com/markjaykun/yomiiro/commit/bc377e34232d26402e409926fab4e091b502cb4c))
* save and review explanations from library, web and PDF highlights ([d188cb7](https://github.com/markjaykun/yomiiro/commit/d188cb76c91d0e0ad23759c54b687a040af9b5da))
* save explanations and resume learning from a highlighted passage ([8b4ef4b](https://github.com/markjaykun/yomiiro/commit/8b4ef4bc1bc024321610e2883ee1da2db9faab4b))
* search explanations and filter remaining questions independently of review status ([2ced9f4](https://github.com/markjaykun/yomiiro/commit/2ced9f405fc04334552b7305425f7d6e958aeb56))

## 0.2.0 (2026-12-27)


### Features

* build quote-only study prompts and validate assistant homepages ([68fca30](https://github.com/markjaykun/yomiiro/commit/68fca3001293e324accfd3ecb73bf82305e76abe))
* keep custom question drafts and add scoped preview and copy shortcuts ([3172b87](https://github.com/markjaykun/yomiiro/commit/3172b87d3698dd79329a103e7835be32ee80950b))
* prepare private, user-controlled AI prompts from saved highlights ([6605c87](https://github.com/markjaykun/yomiiro/commit/6605c87d6ec966d3fb2a40be9f246d5f87907b34))
* prepare questions from saved web and PDF passages ([a7e8bab](https://github.com/markjaykun/yomiiro/commit/a7e8babf7509d97f920db9ca449624b623f3220d))
* preview and copy study questions from selected library highlights ([d5b4721](https://github.com/markjaykun/yomiiro/commit/d5b4721c2be3fefff03859cb2b16067ab8c1d074))


### Bug Fixes

* clarify the assistant destination and verify isolated tab navigation ([89a79ca](https://github.com/markjaykun/yomiiro/commit/89a79ca6536a28a30b1e45d444110c12c371e1ff))

## 0.1.5 (2026-12-24)


### Bug Fixes

* refresh PDF pixels on zoom, resize and display density changes ([b235841](https://github.com/markjaykun/yomiiro/commit/b2358414c47db2268567d88cbd655cd019025c2b))
* render PDFs at display density while keeping selection coordinates stable ([bd6127c](https://github.com/markjaykun/yomiiro/commit/bd6127cbad25f8dd00a03a250d360570d8aa280e))
* sharpen PDF pages at fit width and on zoom ([79b2a45](https://github.com/markjaykun/yomiiro/commit/79b2a450fad4daa4bf10f60010a8688cfccb92d5))

## 0.1.4 (2026-12-22)


### Features

* offer highlight actions after touch selection on permitted pages ([39e6d92](https://github.com/markjaykun/yomiiro/commit/39e6d92e67bbdcaa2f198d5c50d75355c7ee61e3))
* open HTTPS PDFs directly, resume saved pages and support touch highlighting ([15ca576](https://github.com/markjaykun/yomiiro/commit/15ca576df1efcbdcfae7ba23d1e56a4c06660b61))
* open the active HTTPS PDF directly in the local reader ([20d6664](https://github.com/markjaykun/yomiiro/commit/20d66641144b683e08467110a46b0beac7edd448))
* opt in to automatic foreground PDF opening per HTTPS origin ([9b8ca99](https://github.com/markjaykun/yomiiro/commit/9b8ca99855c766fcd24b0d756b847d18b0abd5ac))
* resume saved PDFs at the last page without recording unmarked files ([3537af0](https://github.com/markjaykun/yomiiro/commit/3537af0a439c71617d0c15d38df792f6875c557a))
* select PDF words by touch or pen and tap a tag to highlight ([aa808ad](https://github.com/markjaykun/yomiiro/commit/aa808ad68b93ef28bb797bc5660fc34ae30ff215))


### Bug Fixes

* read PDFs up to 1000 pages within the existing size limit ([daf8464](https://github.com/markjaykun/yomiiro/commit/daf8464d87c04ef09d01cb2119269150c491ce3b))

## 0.1.3 (2026-12-20)


### Bug Fixes

* allow local PDFs up to 100 MiB and warn on large files ([70a5186](https://github.com/markjaykun/yomiiro/commit/70a51865a12d8121308df20e23b84a91faf28e8a))
* detect extensionless web PDFs by document type ([d702de9](https://github.com/markjaykun/yomiiro/commit/d702de98c742acc4c5d9884e5a1ec22013a2f248))
* prevent overlapping full-file reads when switching PDFs ([c3451b4](https://github.com/markjaykun/yomiiro/commit/c3451b47838a74f36fe2669afb3d4a0300b24783))
* recognize extensionless PDFs and support files up to 100 MiB and 300 pages ([f537f2b](https://github.com/markjaykun/yomiiro/commit/f537f2bf91d574745929769d20c98e28db0fff4f))
* support PDFs through page 300 and explain page limit errors ([68f6374](https://github.com/markjaykun/yomiiro/commit/68f6374fdd57c85b7d8f1d5c87dbdc9aa50aa804))

## 0.1.2 (2026-12-19)


### Bug Fixes

* allow long articles within the existing text and DOM budgets ([c714e03](https://github.com/markjaykun/yomiiro/commit/c714e0350a7ad9b438ce5c62afacf40fb748f257))
* give recovery steps for highlight and snapshot failures ([7282a70](https://github.com/markjaykun/yomiiro/commit/7282a70bfcee315f3f7ac53b6f4b0545f8a6ab8d))
* preserve exact highlights on long web articles ([511de6d](https://github.com/markjaykun/yomiiro/commit/511de6dfa36dd3f0e872d218a5e3546d561c0b94))

## 0.1.1 (2026-12-16)


### Features

* add library filters and daily review ([0aaba9a](https://github.com/markjaykun/yomiiro/commit/0aaba9a52e3445d53cd066da416e23d14568337a))
* centralize bilingual interface copy and reflow checks ([01a4e48](https://github.com/markjaykun/yomiiro/commit/01a4e483dde8f221d042152d66d224ccb08a6fb6))
* highlight directly on aligned PDF pages ([1757b35](https://github.com/markjaykun/yomiiro/commit/1757b35fb35d260c3262690290b2ce3257125564))
* improve PDF reading, export and recovery ([de36841](https://github.com/markjaykun/yomiiro/commit/de36841794128aeb9da6011d2c4a76d05317ccd0))
* introduce page-first PDF viewing and local tab handoff ([2a2cb7b](https://github.com/markjaykun/yomiiro/commit/2a2cb7b4c58e9df693f3607f2e807e0ffdddd9fc))
* prepare the extension for public release ([514dff4](https://github.com/markjaykun/yomiiro/commit/514dff413c9bf2c22ff757839330c1ea0021cb31))
* refresh page capture and the reading panel ([1d662fe](https://github.com/markjaykun/yomiiro/commit/1d662feab4b0e1d0037e676900ac8739b848e781))


### Bug Fixes

* offer inline tags for native Option-Shift word selections ([a51cf49](https://github.com/markjaykun/yomiiro/commit/a51cf49bdc5d0038af803c7d3fa6369d4abf6f91))
* start each draft from the last merged manifest without requiring tags ([b29fdbf](https://github.com/markjaykun/yomiiro/commit/b29fdbfd059e26585434a77684c60ae7084ddaa0))
* verify release versions separately from pinned manifest security fields ([b91ebba](https://github.com/markjaykun/yomiiro/commit/b91ebba912a40290a044215d5e5da0825b996183))

## 0.1.0 — Development baseline (unreleased)

This is the starting point for testing from source. Use a disposable browser profile and synthetic documents.

- **Highlight on the web.** Grant a site access, select a passage and choose a tag. The reader distinguishes repeated phrases and asks you to reconnect a mark when its location is uncertain.
- **Read saved PDFs.** Select text on the rendered page, zoom and revisit notes by page. When text cannot be aligned, compare the extracted text with the page image. Scans have no OCR.
- **Organize and review.** Search notes, filter by tag or collection and review up to five passages at a time. Changing review status preserves the highlight color.
- **Control what you share.** Preview the exact Markdown, JSON or study prompt before copying or saving it. Yomiiro makes no AI requests. These exports are readable.
- **Recover your library.** Create a password-encrypted backup and inspect it before restoring. The active library remains in the browser profile.
- **Use English or Japanese.** Navigate by keyboard, turn off single-key shortcuts and select words with Option+Shift on macOS or Ctrl+Shift on Windows.
