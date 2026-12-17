# EGM Review Loop — Round 2 Report

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (`FeatureRange: 1..213`, `DetailedRange: 214..268`)
*   **Date:** 2026-12-17
*   **Reviewer Status:** 6 / 6 completed (`egm-zoom-out`, `egm-design`, `egm-structural`, `egm-implementation-readiness`, `egm-codebase-details`, `egm-style`)
*   **Raw Findings:** 0 Blockers · 6 Majors · 7 Nits (`egm-structural`: 0 findings; `egm-implementation-readiness`: 0 findings; `egm-zoom-out`: 0 Blockers/Majors, 1 Nit)
*   **Clean Round?** No (`consecutiveCleanRounds = 0`)
*   **Decision:** Auto-accept all valid fixes (0 contested / 0 churn).

## Deduplicated Fixes Applied in Round 2

| ID | Severity | Reviewers | Fix Applied |
| --- | --- | --- | --- |
| `L2-1` | Major | `codebase-details` | Wrapped `openLoopbackUrl` in `try/catch` in `cli.mjs` so `TypeError` on port `80` (empty `URL.port`) is non-fatal alongside `unsupported`/`failed`. |
| `L2-2` | Major | `codebase-details` | Clarified `archify.mjs` `soleCommandHelp` intercepts sole `archify portal --help` (printing canonical `usage()`, exit `0`), while `commandPortal` handles `-h` / direct `--help` via `usage()`. |
| `L2-3` | Major | `design` | Replaced conflicting single-list precedence with two-phase directory classification: claim `pr` > `analysis` bundles first, then classify remaining unclaimed files (`stories` > `explainer` > `diagrams`). |
| `L2-4` | Major | `design` | Added `maxHtmlReads: 5000` cap for non-indexed HTML marker scans and `1000`-entry cap on `diagnostics.skipped[]` (setting `truncated: true` on overflow). |
| `L2-5` | Nit | `design`, `codebase-details`, `zoom-out` | Specified `Refresh Catalog` re-fetching `/api/diagnostics.json`, bundle-relative POSIX `files[].name`/`receipts[].name`, `200` return for invalid/non-`bytes` `Range`, passing `sidecarStemFromComponent` `options` into `boundedSidecarStem`, and lifted line 113 above code-snippet weeds. |
| `L2-6` | Major | `style` | Split >25-word sentences on lines 113, 117, 130, 232–234, 244, 249–250; fixed active voice on line 169, wording on lines 117/127/211, and relocated Step 5 companion-doc note to its own bullet. |
