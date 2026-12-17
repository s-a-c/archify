# Stage 5 — Initial Zoom Out Review Report (Round 2)

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (lines 1..222)
*   **Standard:** `zoom-out-standard.md`
*   **Reviewers:** `egm-zoom-out`, `egm-inventive-catalyst`
*   **Date:** 2026-12-17

---

## Part 1: Zoom Out Lens (`egm-zoom-out`)

**Verdict:** Conditional Pass (0 Blockers, 2 Major, 3 Nits).
The design passes the Context Sufficiency prerequisite, targets the root problem directly, and is well-pruned against YAGNI (dual-host `website/` routes, interactive POST/SSE mounting, multi-root manifests, `--lan`, static export, and `fs.watch` are deferred). No architectural dead-ends or premature optimizations were found.

### `ZO-1` — Incomplete Sidecar Suffix Reuse for Bounded `.~archify-<sha256>` Matching
- **Severity:** Major
- **Category:** Leverage Existing (Codebase Reuse)
- **Affected Scope:** Technical Plan diagram (line 81), Technical Plan §2 (line 104), Detailed Implementation §1 (line 196)
- **Critique:** The design imports only `DELIVERY_SIDECAR_SUFFIXES` from `archify/bin/cli/delivery-paths.mjs` to match bounded `.~archify-<sha256>` sidecars in memory. However, `DELIVERY_SIDECAR_SUFFIXES` contains only `['.delivery.json', '.delivery-pending.json', '.delivery-lock.json']`. Because `boundedSidecarStem(stem, suffixes)` computes truncation/hashing from the suffix list of each receipt family, visual-check and browser-check sidecars use separate suffix sets—specifically `VISUAL_SIDECAR_SUFFIXES`, already exported by `archify/bin/visual-check-constants.mjs` (and `['.browser-check.json']` in `archify/bin/visual-check-paths.mjs`). Relying solely on `DELIVERY_SIDECAR_SUFFIXES` will miss bounded `.visual-check.json`/`.browser-check.json`/`.finalize.json` sidecars or force duplicating existing constants.
- **Recommended Fix:** Reuse `VISUAL_SIDECAR_SUFFIXES` from `archify/bin/visual-check-constants.mjs` alongside `DELIVERY_SIDECAR_SUFFIXES`, and specify that `catalog.mjs` evaluates each receipt family against its canonical suffix set (delivery, visual-check, browser-check, finalize).

### `ZO-2` — Conflicting `--json` Argument-Failure Envelope vs. Existing `reportArtifactArgumentFailure`
- **Severity:** Major
- **Category:** Leverage Existing (Pattern Consistency)
- **Affected Scope:** Technical Plan §1 (lines 92, 95), Detailed Implementation §2 (line 202)
- **Critique:** Lines 92 and 202 wire `portal` into `archify/bin/archify.mjs`'s `--json` argument-failure allowlist (`reportArtifactArgumentFailure` via `rejectCliArgument`), while line 95 specifies a custom JSON error payload `{ "ok": false, "error": "..." }`. In `archify/bin/cli/runtime.mjs` (lines 485–525), `reportArtifactArgumentFailure` emits `{ schemaVersion: 1, ok: false, command, stage: "arguments", error, diagnostics: [...] }`.
- **Recommended Fix:** Adopt `reportArtifactArgumentFailure`'s existing JSON receipt envelope in Technical Plan §1 (line 95) instead of specifying a bespoke `{ "ok": false, "error": "..." }` error payload.

### `ZO-3` — Unnecessary Extension Branching and `HEAD`/`GET` Mismatch in `Range` Handling
- **Severity:** Nit
- **Category:** Simplicity & Extensibility (Minimalist Data Flow)
- **Affected Scope:** Technical Plan §4 (lines 138–139)
- **Critique:** Line 138 emits `Accept-Ranges: bytes` on `HEAD` unconditionally, while line 139 restricts `GET` `Range` handling to five extensions (`.mp4`, `.webm`, `.pdf`, `.png`, `.webp`).
- **Recommended Fix:** Either handle single-range `Range` uniformly across all served artifact files in one code path, or emit `Accept-Ranges: bytes` only for range-enabled extensions so `HEAD` and `GET` remain consistent.

### `ZO-4` — Implementation-Level Weeds and Volatile Line Numbers in Architecture Sections
- **Severity:** Nit
- **Category:** Anti-Weeds (Altitude Control)
- **Affected Scope:** Technical Plan §1 (line 92), §2 (lines 104, 112, 121), §4 (line 139), Detailed Implementation §2 (line 202)
- **Critique:** High-level sections hardcode `line 308` of `archify/bin/archify.mjs` and prescribe internal variable/callback syntax (`inFlightScan`, `dirent.isSymbolicLink()`, `includes()`, `stream.on('error')` / `res.on('close', () => stream.destroy())`).
- **Recommended Fix:** Replace `line 308` with the architectural hook name (`dispatchCommand`'s `--json` argument-failure allowlist) and state behavioral invariants rather than internal variable names and callback syntax.

### `ZO-5` — Subsystem Entry Split Across `archify/bin/` and `archify/portal/`
- **Severity:** Nit
- **Category:** Leverage Existing (Pattern Consistency)
- **Affected Scope:** Technical Plan diagram (lines 74–88), §1 (line 90), Detailed Implementation §1 (lines 195–198)
- **Critique:** `archify/story/cli.mjs` and `archify/pr/cli.mjs` colocate their CLI entry inside their feature directory, whereas portal places its entry in `archify/bin/portal.mjs` and runtime in `archify/portal/`.
- **Recommended Fix:** Either colocate the entry point at `archify/portal/cli.mjs` to match `story/cli.mjs` and `pr/cli.mjs`, or explicitly state that `archify/bin/portal.mjs` is intended as a standalone executable entry point.

---

## Part 2: Inventive Catalyst Lens (`egm-inventive-catalyst`)

Overall assessment: The single-root, read-only loopback v1 scope cut is sound and avoids premature cross-package and CSRF coupling. Four residual false compromises / missed simplifications were identified:

### `IC-1` — 10 MiB Full-Buffer Story HTML Reads
- **Severity:** Major
- **Affected Scope:** Technical Plan §2 — Classifier Precedence, Verification, and Schema Rules (lines 108–112)
- **False Compromise:** Because `stories` has highest precedence, every `.html` file in the workspace pays an up-to-10 MiB full read/allocation cost, while >10 MiB story files with `#archify-story-payload` near `</body>` are still missed.
- **Proposed Resolution:** Apply **Segmentation**—replace the 10 MiB full-buffer read with bounded chunked streaming (64 KiB chunks with 64-byte overlap and early exit) or bounded head+tail slice reads (`fs.open`/`fh.read` on the first and last 64 KiB). Skip story-marker scanning on structurally unambiguous outputs (`analysis/repo.analysis.html`, `pr-pack` views) unless `story attach` is supported there.
- **Secondary Liabilities:** Chunked streaming adds minor overlap logic; strict head+tail misses markers strictly in the middle of >128 KiB files.

### `IC-2` — Conflated Filesystem Traversal Cap and Catalog Index Cap (`maxEntries: 2000`)
- **Severity:** Major
- **Affected Scope:** Technical Plan §2 — Discovery and Catalog Engine (line 102)
- **False Compromise:** A single flat cap of `2000` "indexed/visited file entries" causes unrelated source files (`.ts`, `.js`, `.py`, etc.) in medium/large repos to exhaust the budget before non-`.archify/` artifacts (`analysis/`, `pr-pack`, `docs/`) are reached.
- **Proposed Resolution:** Apply **Segmentation**—decouple the filesystem traversal ceiling (max directories visited / higher stat ceiling) from the allowlisted indexed entry cap (`2000`), filtering non-allowlisted extensions before counting against the catalog budget.
- **Secondary Liabilities:** Increases worst-case `readdir` I/O on large monorepos unless bounded by a separate directory-visit ceiling; diagnostics must state which ceiling triggered truncation.

### `IC-3` — Extension-Gated `Range` Branching vs. Uniform Stream Responder
- **Severity:** Nit
- **Affected Scope:** Technical Plan §4 — HTTP Server, Security, and `Range` Streaming (lines 138–139)
- **False Compromise:** `HEAD` unconditionally sends `Accept-Ranges: bytes`, while `GET` restricts `Range` (`206`/`416`) to five extensions.
- **Proposed Resolution:** Apply **Extraction / Simplification**—route all indexed files through one uniform `fs.createReadStream` responder supporting `HEAD`, `200`, `206`, and `416` regardless of extension.
- **Secondary Liabilities:** Negligible `fs.createReadStream` setup overhead on small text files over loopback HTTP.

### `IC-4` — Binary Freshness Trade-Off Between Manual `?refresh=1` and `fs.watch`
- **Severity:** Nit
- **Affected Scope:** Alternatives Considered — Alternative E (lines 173–177) & Technical Plan §2 (line 121)
- **False Compromise:** Alternative E frames freshness as only manual `?refresh=1` vs. leaky recursive `fs.watch`.
- **Proposed Resolution:** Optional enhancement (keeping `?refresh=1` intact): check `fs.stat('.archify')` `mtime` on `GET /api/catalog.json` and trigger the existing single-flight scan when `.archify/` changes.
- **Secondary Liabilities:** Only detects top-level `.archify/` additions/removals, not nested or non-`.archify/` changes, which may create asymmetric UX expectations; purely manual `?refresh=1` remains defensible for v1.
