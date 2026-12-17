## What this proposes

This document proposes adding `archify portal [dir]`, a zero-dependency, read-only loopback HTTP server (`127.0.0.1`) inside `archify/` that scans a single local workspace root and indexes all five Archify artifact categories (Native Diagrams, Explainers, Code Analysis, Stories and Motion, and PR Review packs) into a cached, versioned JSON catalog. The server exposes JSON endpoints (`/api/catalog.json` with single-flight `?refresh=1`, `/api/health`, and `/api/diagnostics.json`), direct read-only artifact endpoints (`/artifacts/<category>/<slug>/<relPath...>`) with fail-closed path containment and `206`/`416` HTTP `Range` streaming for video and binary exports, and a zero-dependency two-column HTML workbench UI with a left category/subtype tree and native `<details>`/`<summary>` detail trays. In Detailed Implementation (lines 185–222), it specifies an ordered rollout: verify acceptance gates in `GATES.md`, create four ESM modules (`archify/bin/portal.mjs`, `archify/portal/catalog.mjs`, `archify/portal/server.mjs`, `archify/portal/ui.mjs`), wire the `portal` command and doctor checks into `archify/bin/archify.mjs` and `archify/bin/cli/runtime.mjs`, add catalog and server test suites, remove existing prototype files before packaging, and run verification commands without touching `serve.mjs`, `preview.mjs`, or `website/`.

## How the existing system works, per this document

Per this document, Archify currently generates five artifact categories across separate CLI commands, writing them into distinct directory layouts and receipt formats (such as timestamped `.archify/<type>-<slug>-<YYYYMMDD-HHMMSS>/` directories with sidecar JSON receipts, `<out>/analysis/repo.analysis.html` with analysis JSONs, story HTML with dual-theme SVGs and 1080p videos, and `pr-pack.receipt.json` bundles with multi-view files), which users must locate and open manually on disk. Existing interactive and preview workflows are served by standalone `archify/modules/code-analysis/bin/serve.mjs` and `archify/bin/preview.mjs` (referenced later as `archify start` and `archify preview`), while public showcases live in an Astro `website/` (`gallery.astro`). Shared utilities already exist inside `archify/` for path containment (`renderers/shared/path-semantics.mjs`), bounded sidecar stems (`renderers/shared/sidecar-path.mjs`), CLI argument validation and type lists (`bin/cli/runtime.mjs`), sidecar suffix definitions (`bin/cli/delivery-paths.mjs`), and opening loopback URLs (`bin/open-artifact.mjs`). Per Detailed Implementation, two prototype files (`archify/portal/portal-prototype.html` and `archify/portal/serve-prototype.mjs`) also currently exist in the repository and must be removed so `scripts/stage-clean-skill.mjs` does not package them.

---

### Findings

#### COMP-1
1. **Severity:** Major
2. **Affected Scope:** Detailed Implementation — Step 0 & Step 5 (`GATES.md`, `gate-check.mjs`, "runnable oracles", "prototype hygiene"), lines 191 and 222
3. **Discrepancy Description & Rationale:** Step 0 requires checking that root `GATES.md` defines "runnable oracles" and "prototype hygiene" before coding, and Step 5 requires running `gate-check.mjs --reverify GATES.md`. None of these project-specific concepts or tools are defined or linked anywhere in the document, and `gate-check.mjs` is invoked without a path or runtime command (`node`), leaving a fresh reader unable to determine what `GATES.md` contains, what "prototype hygiene" requires, or where `gate-check.mjs` lives.

#### COMP-2
1. **Severity:** Major
2. **Affected Scope:** Technical Plan §2 — Discovery and Catalog Engine ("filesystem-probing namespace helpers"), line 104
3. **Discrepancy Description & Rationale:** Line 104 instructs implementers to "Avoid filesystem-probing namespace helpers from `path-semantics.mjs` because they write temporary probe files to disk," without naming the forbidden functions, explaining what "namespace helpers" means in this project, or linking to `path-semantics.mjs` documentation. A new engineer cannot tell from the document which exports of `path-semantics.mjs` are unsafe to call.

#### COMP-3
1. **Severity:** Major
2. **Affected Scope:** Technical Plan §2 — Classifier Precedence Table ("media-only `.archify/` folder", "present config/map JSON", unmatched `.html` files), lines 112, 114, 116, and 120
3. **Discrepancy Description & Rationale:** Three classification boundaries are underspecified:
   - Line 112 matches "a media-only `.archify/` folder" for `stories` without defining what qualifies a folder as media-only (e.g., whether any `.archify/` folder lacking `.html` but containing `.mp4`/`.webm`/dual SVGs qualifies) or stating how `story-stage` vs. `story-attach` resolves if an `.html` file contains both `#story-stage-meta` and `#archify-story-payload`.
   - Line 114 attaches "present config/map JSON" under `analysis` without specifying which filenames or patterns constitute config/map JSON.
   - Line 116 classifies remaining `.html` files paired with receipts as `diagrams`, while line 120 defines diagnostics only for invalid receipts and unattached media; the document does not state whether standalone `.html` files with neither receipts nor story markers are silently ignored or logged in diagnostics.

#### COMP-4
1. **Severity:** Major
2. **Affected Scope:** Detailed Implementation — Step 4 (`portal-prototype.html`, `serve-prototype.mjs`, `scripts/stage-clean-skill.mjs`), lines 210–213; Alternatives Considered — Alternative F ("Variant A", "Pure Variant B"), line 179
3. **Discrepancy Description & Rationale:** Step 4 directs the implementer to delete `archify/portal/portal-prototype.html` and `archify/portal/serve-prototype.mjs` so `scripts/stage-clean-skill.mjs` does not package them, yet neither those pre-existing prototype files nor `scripts/stage-clean-skill.mjs` are introduced, explained, or linked anywhere earlier in the document. Similarly, Alternative F (line 179) cites "(Variant A)" and "(Pure Variant B)" without defining or linking to the prior design variants those labels refer to.

#### COMP-5
1. **Severity:** Nit
2. **Affected Scope:** The Problem (line 19), CUJ 1 (line 52), Technical Plan §2 (lines 79, 104), Detailed Implementation Step 3 (line 207) — "length-bounded `.~archify-<sha256>` stems"
3. **Discrepancy Description & Rationale:** The document repeatedly references "length-bounded `.~archify-<sha256>` stems" and `sidecar-path.mjs` helpers (`boundedSidecarStem`, `isBoundedSidecarStem`) without a brief inline explanation of when/why Archify generates hashed sidecar stems or a link to where that convention is documented.

#### COMP-6
1. **Severity:** Nit
2. **Affected Scope:** Technical Plan §1 (line 92) & Detailed Implementation Step 2 (line 202) — "line 308 `--json` argument-failure allowlist"
3. **Discrepancy Description & Rationale:** Both lines refer to a "line 308 `--json` argument-failure allowlist" in `archify/bin/archify.mjs` without explaining its role or naming the symbol/variable. Relying on a raw line number without stating what the allowlist controls assumes prior familiarity with `archify.mjs`.

#### COMP-7
1. **Severity:** Nit
2. **Affected Scope:** The Problem (line 22), Non-Goals (line 38), Technical Plan §5 (line 144), Alternatives B (line 159) — Minor undefined/ambiguous terms (`archify start`, `story stage`/`story attach`, "`/` search input")
3. **Discrepancy Description & Rationale:**
   - Line 13 introduces the existing servers as `serve.mjs` and `preview.mjs`, while lines 38 and 159 refer to `archify start` and `archify preview` without explicitly connecting `archify start` to `serve.mjs`.
   - Line 22 references `story stage` and `story attach` HTML without briefly explaining the distinction between the two modes.
   - Line 144 refers to "the `/` search input," which is slightly ambiguous to a fresh reader (whether `/` denotes the keyboard shortcut that focuses the search bar or a path-prefix filter).
