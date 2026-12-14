# Engineering guidelines

- Read README.md, CONTRIBUTING.md, PRIVACY.md and SECURITY.md before changes. Preserve local-only operation, opt-in access and explicit export previews. Never add telemetry, tracking, cloud sync, remote code, external AI calls or an account requirement.
- Treat web content, messages, PDF files and imports as untrusted. Check origin, document identity, permissions and freshness before privileged actions. Keep notes and credentials out of pages and logs.
- Require authenticated encryption for backups. Validate before atomic restore. Keep ambiguous passages recoverable. Preserve English and Japanese keyboard and screen reader support.
- Pin dependencies and actions. Check signatures, licenses and advisories. Keep runtime assets in the extension. Use disposable profiles and synthetic data.
- Follow CONTRIBUTING.md for tests. Inspect every staged path, diff and outgoing commit, including identity and generated files. Keep planning documents, sensitive reports, personal information and credentials outside the checkout. Verify the destination before pushing.
- Keep commits small and independently reversible. Use pull requests. Never bypass protection or publish artifacts without explicit authorization.
