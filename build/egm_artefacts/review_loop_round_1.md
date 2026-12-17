# EGM Review Loop — Round 1 Report

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (`FeatureRange: 1..207`, `DetailedRange: 208..259`)
*   **Date:** 2026-12-17
*   **Reviewer Status:** 6 / 6 completed (`egm-zoom-out`, `egm-design`, `egm-structural`, `egm-implementation-readiness`, `egm-codebase-details`, `egm-style`)
*   **Raw Findings:** 2 Blockers · 17 Majors · 10 Nits (`egm-structural`: 0 findings)
*   **Clean Round?** No (`consecutiveCleanRounds = 0`)
*   **Decision:** Auto-accept all valid fixes (0 contested / 0 churn).

## Deduplicated Fixes Applied in Round 1

| ID | Severity | Reviewers | Fix Applied |
| --- | --- | --- | --- |
| `L1-1` | Blocker | `codebase-details` | Specified double-bounded `.finalize.json`/`.finalize-summary.json` stem derivation (`browserStem` -> `finalizeStem`, matching `finalize.mjs:582-599`). |
| `L1-2` | Blocker | `readiness`, `codebase-details`, `zoom-out` | Inlined the pure 4-line NFC/case-fold normalizer in `catalog.mjs` instead of importing unexported `portableSidecarComponentKey` from `visual-check-paths.mjs`. |
| `L1-3` | Major | `design` | Added claimed-path set for matched `pr` pack roots and `analysis/` dirs to prevent BFS double-indexing and false `portal/unattached-media`. |
| `L1-4` | Major | `design` | Required `containedBy(packRoot, ...)` in addition to Workspace Root containment for PR re-anchoring and rejected missing/relative `receipt.outDir` or `..` escapes. |
| `L1-5` | Major | `design`, `readiness` | Mandated non-blocking `fs/promises` I/O (single read when `<= 320 KiB`) and `503` JSON error on failed `?refresh=1` while preserving last valid snapshot for non-refresh reads. |
| `L1-6` | Major | `design` | Preserved diagram sidecar receipts, `verification`, and sibling `.svg` when `story-attach` `.html` has diagram sidecar receipts. |
| `L1-7` | Major | `design` | Replaced `analysis/*.json` wildcard with explicit 6-file allowlist, mapped `view-context.json` to `analysis-context` receipt, and locked per-category `slug` derivation. |
| `L1-8` | Major | `design` | Enforced `maxEntries: 2000` per file in non-bundle dirs while allowing matched bundles to complete atomically up to 200 files per bundle. |
| `L1-9` | Major | `zoom-out` | Collapsed `files[].role` from 13 bespoke values to 7 consumer-driven roles (`primary`, `view`, `export`, `video`, `data`, `config`, `markdown`). |
| `L1-10` | Major | `readiness` | Added explicit Target Scope & File Boundary table at top of `## Detailed Implementation` and aligned Step 5 with `GATES.md` `OWNS:`. |
| `L1-11` | Major | `readiness` | Locked `catalog.mjs` return shapes, eager initial scan before `listen()`, decoded `routeKey` format, and workspace-relative `diagnostics.skipped[].path`. |
| `L1-12` | Major | `readiness` | Locked `server.mjs` `close()` `2000ms` `.unref()` drain, JSON error bodies (`{ ok: false, error }`), and `HEAD` on `/` and `/api/*`. |
| `L1-13` | Major | `readiness`, `zoom-out`, `codebase-details` | Exported `DIAGRAM_SUBTYPES` from `catalog.mjs` for `ui.mjs` and locked parallel boot fetch, `archify-portal-theme`, `<= 768px` collapse, empty/error states, and `Copy Endpoint URL`. |
| `L1-14` | Major | `readiness` | Added missing `test/portal-server.test.mjs` cases (`.svg` CSP, `nosniff`/`no-store`, TOCTOU `404`, 0-byte/`start > end` `416`, `503` refresh retention, `GET /` smoke check). |
| `L1-15` | Major | `style`, `design`, `zoom-out` | Standardized diagnostics verb to `record`, made `.svg` CSP `script-src 'none'` unconditional, split multi-instruction sentences, split conflated risk row, allowed port-80 portless `Host`, clarified per-segment decoding before `decodeURIComponent`, removed verbatim JS snippets in Step 2, and added `-h` + plain startup line. |
