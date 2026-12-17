# Consolidated EGM Review Report (Round 2)

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (lines 1..222)
*   **Semantic Split:** `FeatureRange = 1..184`, `DetailedRange = 185..222` (boundary: line 185 `## Detailed Implementation`)
*   **Date:** 2026-12-17
*   **Stages Executed:** Stage 5 (`zoom_out_report.md`), Stage 6 (`comprehension_report.md`), Stage 7 (`critic_report.md`), Stage 8 (`intermediate_zoom_out_report.md`), Stage 9 (`implementation_readiness_report.md`)
*   **Summary Counts:** **5 🔴 Blockers** · **9 🟡 Majors** · **3 🟢 Nits** · **1 Rejected/Pruned Proposal** (consolidated from 64 raw findings across 10 Goldfish reviewers)

---

## Executive Verdict

The single-root, read-only loopback Option 1 architecture survives scrutiny cleanly with zero architectural dead-ends. However, Round 2's codebase and implementation-readiness audit uncovered **five concrete blockers** that will break first-attempt coding if followed literally:

1. Story HTML detection checks `#`-prefixed CSS selectors that never exist in emitted HTML (`CB-1`).
2. Bounded `.~archify-<sha256>` sidecar matching cites only `DELIVERY_SIDECAR_SUFFIXES`, missing visual/browser/finalize suffix sets and NFC/case-folded stems (`CB-2`, `IR-3`, `ZO-1`).
3. PR pack attachment omits `views[].html`/`snapshot`, `primaryUrl` precedence, object-shaped `svgs`, and absolute-path re-anchoring (`CB-3`).
4. CLI `--json` error handling contradicts `reportArtifactArgumentFailure` and leaves `EADDRINUSE` unhandled (`IR-1`, `CB-4`, `ZO-2`).
5. `FeatureRange` omits the mandatory `## Risks & Mitigations` section (`DES-1`, `STR-1`).

Resolve `R1`–`R14` before starting implementation.

---

## 🔴 Blockers (Must Resolve Before Coding)

### `R1` — Fix Story HTML Marker Detection and Use Sequential Bounded Head/Tail Reads
*   **Sources:** `CB-1`, `DES-3`, `IC-1`, `IZO-2`
*   **Scope:** Lines 108–112, 196
*   **Action:** Change story HTML detection to match actual emitted attributes `id="story-stage-meta"` and `id="archify-story-payload"` (keeping the normalized `storyMarker` catalog enum `"#story-stage-meta" | "#archify-story-payload" | null` distinct). Replace the 10 MiB full-buffer read with sequential bounded head + tail slice reads (e.g., first 64 KiB + last 256 KiB via `fh.read`). Reject overlapping-chunk full-file streaming and custom async concurrency pools (`IZO-2`).

### `R2` — Match Bounded `.~archify-<sha256>` Sidecars Across All Receipt Families and NFC/Case-Folded Stems
*   **Sources:** `CB-2`, `IR-3`, `ZO-1`
*   **Scope:** Lines 79–81, 104, 196, 207
*   **Action:** Specify matching each receipt family against its real suffix set: `DELIVERY_SIDECAR_SUFFIXES` (`delivery-paths.mjs`), `['.browser-check.json']`, `VISUAL_SIDECAR_SUFFIXES` (`archify/bin/visual-check-constants.mjs`), and `['.finalize.json', '.finalize-summary.json']`. Evaluate both the raw stem and the portable NFC/case-folded stem (`visual-check-paths.mjs:31–37`).

### `R3` — Complete PR Pack Attachment Schema, `primaryUrl`, and Absolute Path Re-Anchoring
*   **Sources:** `CB-3`
*   **Scope:** Lines 113, 126, 196, 207
*   **Action:** List all real `pr-pack.receipt.json` paths (`receipt.markdown.path`, `receipt.views[].html`, `receipt.views[].snapshot`, `Object.values(receipt.views[].svgs || {})`, `Object.values(receipt.story?.svgs || {})`, `receipt.assets[].path`). Define `primaryUrl` precedence (first existing `views[].html` -> `pr-pack.md` -> `pr-pack.receipt.json`). Specify re-anchoring absolute receipt paths relative to `receipt.outDir` inside `packRoot` before `containedBy(root, file)` verification.

### `R4` — Align CLI `--json` Argument-Failure Envelope, Bind-Error Handling, and Flag Bounds
*   **Sources:** `IR-1`, `CB-4`, `ZO-2`, `DES-7` (partial)
*   **Scope:** Lines 92–95, 195, 202, 208
*   **Action:** Adopt `reportArtifactArgumentFailure`'s existing JSON receipt envelope (`{ schemaVersion: 1, ok: false, command: "portal", stage: "arguments", error, diagnostics }`, exit `2`) for argument failures under `--json`. Catch bind errors (`EADDRINUSE`/`EACCES`) inside the portal CLI entry (exit `1`, printing an explicit `--json` object on `stdout` or plain error on `stderr`). Lock flag validation bounds: `--port` integer `0..65535`, `--max-depth` integer `>= 0`, both `--flag value` and `--flag=value`, reject unknown flags, reject >1 positional arg, and require an existing directory for `[dir]`.

### `R5` — Add Mandatory `## Risks & Mitigations` Section
*   **Sources:** `DES-1`, `STR-1`
*   **Scope:** `FeatureRange` (after `## Alternatives Considered`, line 184)
*   **Action:** Add a concise `## Risks & Mitigations` H2 enumerating the single-user trusted-workspace boundary, same-origin HTML execution trade-off, `Host`/`Sec-Fetch-Site` guards, symlink containment, traversal/index caps, head+tail story scan bounds, and refresh failure behavior.

---

## 🟡 Majors (Resolve to Remove Implementer Ambiguity and Spec Drift)

### `R6` — Lock Module Exports, In-Process Dispatch, and CLI Entry Path
*   **Sources:** `IR-2`, `ZO-5`, `IZO-7`
*   **Scope:** Lines 74–88, 90, 195–198, 202
*   **Action:** Specify exact exported signatures (`commandPortal(args)`, `scanWorkspace`/`createCatalogStore`, `startPortalServer`, `renderPortalHtml()`) and in-process lazy import from `archify/bin/archify.mjs`. Colocate the CLI entry at `archify/portal/cli.mjs` (matching `archify/story/cli.mjs` and `archify/pr/cli.mjs` per `IZO-7`) or explicitly justify `archify/bin/portal.mjs` as a standalone executable.

### `R7` — Require Existing Regular Files on Containment Checks
*   **Sources:** `IR-5`
*   **Scope:** Lines 137, 196–197
*   **Action:** Specify that `catalog.mjs` and `server.mjs` require `resolved.status === 'resolved' && resolved.location.kind === 'existing'`, `containedBy(root, resolved.location.path).status === 'match'`, and `stat.isFile() === true`, returning `404` otherwise.

### `R8` — Allowlist Exact Code Analysis Config/Map JSON Files and Lock Classifier Edge Cases
*   **Sources:** `DES-5`, `COMP-3`, `IR-4`
*   **Scope:** Lines 112–129, 196, 207
*   **Action:** Replace `"present config/map JSON"` in `<out>/` with an explicit allowlist (`archify.config.json`, `analysis-baseline.json`, `overlay-map.json`, `baseline.json`). Define `story-media` qualification and primary selection order (`.mp4` > `.webm` > `-dark.svg` > `-light.svg` > `-still-*.svg` > lexicographical POSIX), `story-stage` precedence if both markers appear, `item.id` (`"${category}/${slug}"`), `counts` keys (`{ total, diagrams, explainer, analysis, stories, pr }`), and ignoring unattached standalone `.html` files.

### `R9` — Decouple Directory-Visit Safety Ceiling from 2000 Allowlisted Index Cap
*   **Sources:** `IC-2`, `DES-4`, `IZO-3`, `STY7-2`
*   **Scope:** Lines 102, 177
*   **Action:** Keep CLI flags unchanged (`--max-depth` only). Use one internal directory-visit safety ceiling alongside the `2000` allowlisted-file index cap, traverse sequentially in sorted order, enforce the cap at directory boundaries (bundle-atomic with zero rollback machinery), and unify `2000` number formatting.

### `R10` — Use One Uniform `fs.createReadStream` Range Responder and Lock `?refresh=1` Recovery
*   **Sources:** `DES-6`, `ZO-3`, `IC-3`, `IZO-5`
*   **Scope:** Lines 121, 138–139
*   **Action:** Remove the extension-gated `Range` branch and route all indexed artifact files through one uniform `fs.createReadStream` responder (`HEAD`, `200`, `206`, `416`, always sending `Accept-Ranges: bytes` and `Content-Length`). Clamp `end = Math.min(end, size - 1)` when `start < size`, return `416` only when `size === 0`, `start >= size`, or `start > end`, and fall back to `200` on suffix and multi-range headers. Clear `inFlightScan` in `finally` and retain the last valid snapshot on refresh error.

### `R11` — Add Cross-Site `?refresh=1` Guard and Evaluate Static Standalone `.svg` CSP
*   **Sources:** `DES-2`, `IZO-4`
*   **Scope:** Lines 131–145
*   **Action:** Reject cross-site `GET /api/catalog.json?refresh=1` when `Sec-Fetch-Site` is present and not `'same-origin'`/`'none'` (`403`). Optionally send a static `Content-Security-Policy` header on standalone `.svg` endpoints only if verified not to break exported SVGs. Do **not** add per-request CSP nonce machinery to `/`.

### `R12` — Consolidate Compact `catalog.json` Schema in `§3` and Sync Companion Specs
*   **Sources:** `STR-2`, `STR-3`, `IZO-6`, `CB-6`, `IR-6` (partial), `DES-7` (partial)
*   **Scope:** Lines 44, 102, 118–129, 139, 144, 197, 217
*   **Action:** Place a compact `GET /api/catalog.json` object sketch (`items[]`, `files[]`, `receipts[]`, `counts`), per-segment `encodeURIComponent` URL encoding, and the 9-extension MIME map in `§3`/`§4` without duplicating full spec tables (`IZO-6`). Sync `archify-portal-catalog-contract.md`, `archify-portal-ui-contract.md`, and `archify-portal-endpoints-design.md` (12 ignored dirs, uniform `Range`, `/` or `⌘K`, inline `<details>` trays).

### `R13` — Clarify Self-Containment Gaps and Step 5 Git-Tracking Prerequisite
*   **Sources:** `COMP-1`, `COMP-2`, `COMP-4`, `CB-5`, `IR-6` (partial), `STR-4`, `STY7-3`, `DES-7` (partial)
*   **Scope:** Lines 104, 179, 191, 202, 210–213, 221–222
*   **Action:** Note in Step 5 that new `archify/` runtime files must be Git-tracked (`git add`) before `pnpm run test:full` so `scripts/stage-clean-skill.mjs` includes them in `test/skill-installation.test.mjs`. Replace bare `gate-check.mjs` with the explicit `unlazy` verifier invocation. Briefly explain `GATES.md`, prototype files, and `path-semantics.mjs` probe-file helpers (without naming the forbidden identifier). Remove undefined `(Variant A)` and `(Pure Variant B)` from Alternative F.

### `R14` — Fix Remaining ASD-STE100 Sentence-Length, Subject-Verb, and Passive-Voice Violations
*   **Sources:** `STY7-1`, `STY7-4`, `STY9-1`, `STY9-2`, `STY9-3`
*   **Scope:** Lines 20, 21, 23, 32, 52, 207, 208, 212–213
*   **Action:** Change `Write` to `Writes` on lines 20, 21, 23; split sentences over 25 words on lines 32, 52, 207, and 208 into short active bullets; rewrite lines 212–213 in active voice (`Remove this file after you create ...`).

---

## 🟢 Nits (Polish)

### `R15` — Remove Hardcoded `line 308` and Implementation Weeds from Architecture Sections
*   **Sources:** `ZO-4`, `COMP-6`, `STR-6`
*   **Scope:** Lines 70–88, 92, 104, 112, 121, 139, 202
*   **Action:** Replace `line 308` with `dispatchCommand`'s `--json` argument-failure allowlist; prefix all ASCII diagram paths with `archify/`; state behavioral invariants instead of internal variable/callback syntax.

### `R16` — Balance `Technical Plan` Headings and Standardize Step 0–5 Headings
*   **Sources:** `STR-5`, `STY9-4`, `STY9-5`, `STY9-6`, `STY9-7`
*   **Scope:** Lines 90–141, 189–221
*   **Action:** Add module attribution to `### 3.` and add `#### Traversal and Containment Rules` above line 102; split line 196; promote `pnpm run test:full` to its own numbered step; standardize Step 0–5 imperative headings; replace `prototype hygiene` with `prototype file removal` and `Sync` with `Update`.

### `R17` — Minor Inline Clarifications and Copy Polish
*   **Sources:** `COMP-5`, `COMP-7`, `STY7-5`, `STY7-6`, `STY7-7`, `STY7-8`, `STY7-9`
*   **Scope:** Lines 11, 19, 22, 38, 62, 95, 104, 110, 120–121, 144, 159, 171
*   **Action:** Add brief inline clarifications for bounded `.~archify-<sha256>` stems, `archify start` (`serve.mjs`), `story stage`/`story attach`, and `/` keyboard search focus; align Overview category names with `GLOSSARY.md`; replace `&` with `and`, drop `purely`, use `Exit with code 1`, add `theme toggle` noun, and use active voice on line 171.

---

## Rejected / Pruned Proposals

### `R18` — Reject `fs.stat('.archify')` Auto-Refresh Heuristic (`IZO-1` on `IC-4`)
*   **Rationale:** Partial auto-refresh only detects top-level `.archify/` changes and contradicts locked Q3 manual `?refresh=1`. Keep explicit `?refresh=1` in v1.

---

## Traceability Matrix (64 Raw Findings -> 18 Consolidated Items)

| Stage | Raw ID | Severity | Mapped Item | Notes |
| --- | --- | --- | --- | --- |
| Stage 5 | `ZO-1` | Major | `R2` | Reuse `VISUAL_SIDECAR_SUFFIXES` |
| Stage 5 | `ZO-2` | Major | `R4` | Adopt `reportArtifactArgumentFailure` envelope |
| Stage 5 | `ZO-3` | Nit | `R10` | Uniform `Range` responder |
| Stage 5 | `ZO-4` | Nit | `R15` | Remove `line 308` & callback weeds |
| Stage 5 | `ZO-5` | Nit | `R6` | Colocate `archify/portal/cli.mjs` |
| Stage 5 | `IC-1` | Major | `R1` | Head/tail read (streaming pruned by `IZO-2`) |
| Stage 5 | `IC-2` | Major | `R9` | Decouple walk ceiling from 2000 index cap |
| Stage 5 | `IC-3` | Nit | `R10` | Uniform `fs.createReadStream` responder |
| Stage 5 | `IC-4` | Nit | `R18` | Rejected by `IZO-1` (YAGNI / Q3) |
| Stage 6 | `COMP-1` | Major | `R13` | Explain `GATES.md` & `gate-check.mjs` |
| Stage 6 | `COMP-2` | Major | `R13` | Clarify `path-semantics.mjs` probe helpers |
| Stage 6 | `COMP-3` | Major | `R8` | Clarify `story-media`, config JSON, standalone HTML |
| Stage 6 | `COMP-4` | Major | `R13` | Introduce prototype files & remove Variant A/B |
| Stage 6 | `COMP-5` | Nit | `R17` | Inline note on bounded `.~archify-<sha256>` stems |
| Stage 6 | `COMP-6` | Nit | `R15` | Replace raw `line 308` reference |
| Stage 6 | `COMP-7` | Nit | `R17` | Clarify `archify start`, story modes, `/` shortcut |
| Stage 7 | `DES-1` | Blocker | `R5` | Add `## Risks & Mitigations` |
| Stage 7 | `DES-2` | Major | `R11` | `Sec-Fetch-Site` + static `.svg` CSP (no `/` nonces per `IZO-4`) |
| Stage 7 | `DES-3` | Major | `R1` | Exact markers + head/tail read (no pool per `IZO-2`) |
| Stage 7 | `DES-4` | Major | `R9` | Split ceiling + directory-boundary atomicity (`IZO-3`) |
| Stage 7 | `DES-5` | Major | `R8` | Explicit Code Analysis config/map JSON allowlist |
| Stage 7 | `DES-6` | Major | `R10` | RFC 9110 end clamping + `Accept-Ranges` + `finally` cleanup |
| Stage 7 | `DES-7` | Nit | `R4`, `R12`, `R13` | Flag bounds, URL encoding, spec sync, variant labels |
| Stage 7 | `STR-1` | Blocker | `R5` | Add `## Risks & Mitigations` |
| Stage 7 | `STR-2` | Major | `R12` | Compact `catalog.json` schema in `§3` |
| Stage 7 | `STR-3` | Major | `R12` | Reconcile companion spec drift |
| Stage 7 | `STR-4` | Major | `R13` | Remove `(Variant A)` / `(Pure Variant B)` |
| Stage 7 | `STR-5` | Nit | `R16` | Balance `§2` H4 and `§3` module attribution |
| Stage 7 | `STR-6` | Nit | `R15` | Consistent `archify/` prefixes & hook name |
| Stage 7 | `STY7-1` | Major | `R14` | Singular `Writes` on lines 20, 21, 23 |
| Stage 7 | `STY7-2` | Major | `R9` | Unify `indexed/visited` & `2000` format |
| Stage 7 | `STY7-3` | Major | `R13` | Remove Variant A/B labels |
| Stage 7 | `STY7-4` | Major | `R14` | Split >25-word sentences on lines 32, 52 |
| Stage 7 | `STY7-5` | Nit | `R17` | Align Overview category names with `GLOSSARY.md` |
| Stage 7 | `STY7-6` | Nit | `R17` | Fix `pr-pack.receipt.json directory` phrasing |
| Stage 7 | `STY7-7` | Nit | `R17` | Use `Exit with code 1` |
| Stage 7 | `STY7-8` | Nit | `R17` | Add `theme toggle` noun |
| Stage 7 | `STY7-9` | Nit | `R17` | Replace `&`, drop `purely`, active voice L171 |
| Stage 8 | `IZO-1` | Major | `R18` | Reject `IC-4` |
| Stage 8 | `IZO-2` | Major | `R1` | Prune streaming overlap & concurrency pool |
| Stage 8 | `IZO-3` | Major | `R9` | Keep CLI flags lean; directory-boundary cap |
| Stage 8 | `IZO-4` | Major | `R11` | Skip per-request `/` CSP nonces |
| Stage 8 | `IZO-5` | Major | `R10` | Uniform streaming responder; no suffix-range parser |
| Stage 8 | `IZO-6` | Nit | `R12` | Keep `§3` schema & clarifications compact |
| Stage 8 | `IZO-7` | Nit | `R6` | Colocate `archify/portal/cli.mjs` |
| Stage 9 | `IR-1` | Blocker | `R4` | CLI `--json` error envelope & validation bounds |
| Stage 9 | `IR-2` | Major | `R6` | Exported signatures & in-process dispatch |
| Stage 9 | `IR-3` | Major | `R2` | Multi-family bounded sidecar suffix sets |
| Stage 9 | `IR-4` | Major | `R8` | `item.id`, `counts` shape, `story-media` primary order |
| Stage 9 | `IR-5` | Major | `R7` | Require `location.kind === 'existing'` & `stat.isFile()` |
| Stage 9 | `IR-6` | Nit | `R12`, `R13` | 9-extension MIME table, spec sync, `gate-check.mjs` path |
| Stage 9 | `CB-1` | Blocker | `R1` | Emitted HTML uses `id="story-stage-meta"`, not `#...` |
| Stage 9 | `CB-2` | Blocker | `R2` | Real suffix sets & NFC/case-folded stems |
| Stage 9 | `CB-3` | Blocker | `R3` | PR pack fields, `primaryUrl`, absolute path re-anchoring |
| Stage 9 | `CB-4` | Major | `R4` | `reportArtifactArgumentFailure` & `EADDRINUSE` handling |
| Stage 9 | `CB-5` | Major | `R13` | `git add` before `pnpm run test:full` & `gate-check.mjs` path |
| Stage 9 | `CB-6` | Nit | `R12` | Align `Range` extensions across docs |
| Stage 9 | `STY9-1` | Major | `R14` | Split 49-word run-on on line 208 |
| Stage 9 | `STY9-2` | Major | `R14` | Fix 5-category list & 27-word sentence on line 207 |
| Stage 9 | `STY9-3` | Major | `R14` | Active voice on lines 212–213 |
| Stage 9 | `STY9-4` | Nit | `R16` | Split line 196 & drop vague `pure` |
| Stage 9 | `STY9-5` | Nit | `R16` | Promote `pnpm run test:full` to own step |
| Stage 9 | `STY9-6` | Nit | `R16` | Standardize Step 0–5 headings |
| Stage 9 | `STY9-7` | Nit | `R16` | Replace `prototype hygiene` & `Sync` |
