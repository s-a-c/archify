# Archify Portal and Artifact Endpoints Design

This design specifies a zero-dependency, read-only local CLI portal (`archify portal [dir]`) inside `archify/` for all five Archify artifact categories. It serves one loopback HTTP interface (`127.0.0.1`) over a single Workspace Root (default `cwd`). Existing `serve.mjs`, `preview.mjs`, and `website/` remain untouched in v1.

> **Post-Goldfish Revision (Option 1):** Following the seven-lens EGM Goldfish audit, the author accepted the `egm-zoom-out` scope cut. Dual-host `website/` `/portal` routes, unified `serve.mjs` and `preview.mjs` POST/SSE adapters, multi-root manifests, and `--lan` modes move out of v1 scope.

## Terms

See [GLOSSARY.md](../../GLOSSARY.md) as the single source of truth for `Portal`, `Artifact Category`, `Artifact Endpoint`, `Receipt`, `Artifact Catalog`, and `Workspace Root`.

## Why

The user wants local endpoints for all five Archify artifact categories so every delivered file can be opened from one Archify Portal. The table below aligns each category with the actual files the current CLI writes to disk:

| Category | Real Files on Disk Today | Portal Serving Behavior in v1 |
| --- | --- | --- |
| Native diagrams (10) | `.html`, optional `.svg`, `.delivery.json`, `.finalize.json`, `.finalize-summary.json`, `.browser-check.json`, `.visual-check.json` (plus bounded `.~archify-<sha256>` stems) | Serves primary `.html`, `.svg`, and all sidecar `.json` receipts via `sidecar-path.mjs`. |
| Explainer (1) | Standalone `.html`, `.delivery.json`, `.finalize.json`, `.browser-check.json`, plus any pre-exported sibling `.pdf`, `.png`, or `.webp` | Serves `.html`, receipts, and existing sibling exports. PDF and long-image exports run client-side in `reader.js`. |
| Code Analysis | `<out>/analysis/repo.analysis.html`, `findings.json`, `module-graph.json`, `overview.json`, `review.json`, `raw-facts.json`, `view-context.json`, `<out>/baseline.json`, plus allowlisted `archify.config.json`, `analysis-baseline.json`, and `overlay-map.json` when present | Serves read-only HTML and JSON outputs directly. Interactive re-analysis stays in standalone `archify start` and `code-analysis serve`. |
| Stories and Motion | `story attach` or `story stage` `.html`, `<stem>-light.svg`, `<stem>-dark.svg`, `<stem>-still-*.svg`, `.mp4`, `.webm` | Discovers outputs by marker and filename convention because story commands write no `.delivery.json`. Streams video with HTTP `Range` (`206`). |
| PR Review | `pr-pack.receipt.json`, `pr-pack.md`, `views/<viewId>.html`, `views/<viewId>.json`, `views/<viewId>-{light,dark}.svg` | Discovers packs via `pr-pack.receipt.json` and exposes all views, SVGs, JSONs, and Markdown under one pack entry. |

## Locked decisions

### Portal Host and Runtime (v1 Option 1)

**Decision: One zero-dependency local CLI command (`archify portal [dir]`) in `archify/portal/`.**

- **Why Option 1 won:** Keeping the entire implementation inside `archify/portal/` preserves standalone skill packaging (`scripts/stage-clean-skill.mjs`) and adds zero npm dependencies. Leaving `website/` untouched avoids Astro `build: { format: 'file' }`, `stage-public.mjs` allowlist changes, bilingual `en`/`zh` SEO parity checks, and Cloudflare's 25 MiB per-file limit.
- **Why v1 defers dual-host `website/` `/portal` routes:** `website/src/pages/gallery.astro` already showcases diagrams and explainers, and `website/src/data/gallery-presentation.mjs` is not shared with `archify/`.
- **Why v1 defers standalone static export (`Option 2`):** Copying and rewriting artifact bundles adds export complexity before single-root local browsing proves its value.

### Endpoint Operations and Security Boundary

**Decision: Strictly read-only (`GET` and `HEAD`) on loopback `127.0.0.1` only.**

- **Route contract:**
  - `GET /`: Self-contained zero-dependency Portal UI grouped by the five categories with native `<details>` inline detail trays.
  - `GET /api/catalog.json`: Versioned (`schemaVersion: 1`) normalized catalog of discovered artifacts and sibling files using portal-relative paths.
  - `GET /api/health`: Lightweight liveness endpoint returning `{ ok, mode, rootName, artifactCount, uptimeMs }`.
  - `GET /api/diagnostics.json`: Local scan telemetry reporting skipped symlinks, invalid receipts, and slug collisions.
  - `GET /artifacts/<category>/<slug>/<relPath...>`: Single `path-semantics.mjs` (`containedBy` and `resolvePhysicalLocation`) confined file handler via exact route-map lookup, index-time MIME allowlist (`404` on unindexed paths), `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and uniform HTTP `Range` (`206` and `416`) streaming across all indexed artifact files.
- **Why read-only loopback won:** Removing POST routes and `--lan` from v1 eliminates same-origin XSS-to-CSRF attacks, DNS rebinding risks, and multi-repo child-process locking bugs. Existing `archify start` (`serve.mjs`) and `archify preview` (`preview.mjs`) remain untouched for interactive workflows.

### Discovery Scope

**Decision: Single Workspace Root (`dir`, default `cwd`) with bounded depth and ignore rules.**

- **Why single-root scan won:** Scanning one directory covers `.archify/<type>-<slug>-<timestamp>/`, `analysis/` outputs, story outputs, and PR packs without multi-root manifest precedence conflicts.
- **Why v1 defers multi-root `archify.portal.json`:** Manifest precedence and cross-root collision rules add speculative complexity before a single-root portal exists.

## Routine choices

- **Portal viewing mode and receipts:** Clicking an artifact row expands a native `<details>` inline detail tray showing verification status, receipt endpoints, and export links. One-click navigation opens the full-viewport artifact endpoint so diagram keyboard shortcuts and theme controls stay unobstructed.
- **Tracker coordination:** [docs/agents/issue-tracker.md](../agents/issue-tracker.md) declares Linear project `archify` (`P-S-18`) paired 1:1 with GitHub Issues on `s-a-c/archify`. Branch `endpoints` implementation will be gated by `GATES.md`.

## Verified facts

- Active repository checkout is `/Users/s-a-c/Projects/s-a-c/archify/dev` (worktree of `/Users/s-a-c/Projects/s-a-c/archify/.bare`).
- Branches `dev`, `endpoints`, and `main` all point to commit `694919b8`. Remotes are `origin` (`s-a-c/archify`) and `upstream` (`tt-a1i/archify`).
- `archify/renderers/shared/path-semantics.mjs` already provides `containedBy`, `resolvePhysicalLocation`, and `sameLocation` for cross-platform symlink containment.
- `archify/renderers/shared/sidecar-path.mjs` and `archify/bin/cli/delivery-paths.mjs` already implement bounded sidecar stem resolution (`.~archify-<sha256>`).
- `archify/bin/open-artifact.mjs` already provides `openLoopbackUrl`.
- `archify/modules/code-analysis/bin/serve.mjs` and `archify/bin/preview.mjs` hardcode root-relative routes and single-target closure state.
- `website/src/data/gallery-presentation.mjs` imports `../../../scripts/site-copy.mjs` and is not shared with `archify/`.

## Risks

- **Story discovery false positives:** Story commands write no `.delivery.json` receipt, so heuristic scanning must avoid indexing unrelated `.html` or `.mp4` files in a repo.
- **Timestamped folder collisions:** Multiple `.archify/<type>-<slug>-<timestamp>/` runs need deterministic slug disambiguation so bookmarks stay stable.
- **Large directory scans:** Scanning a monorepo without depth caps and ignore globs (`node_modules`, `.git`, `.venv`, `target`) can stall startup.
- **Browser video seeking:** Serving `.mp4` and `.webm` files without valid `Accept-Ranges: bytes` and `206 Partial Content` headers breaks Chrome seeking and Safari playback.

## Deferred

- Dual-host static `/portal` routes in `website/` (Astro `format: 'file'` and `stage-public.mjs` manifest staging).
- Unified interactive Code Analysis (`POST /analyze`, `/task`, `/review`) and Live Preview (SSE `/events`) adapters inside `archify portal`.
- Multi-root `archify.portal.json` manifest discovery and `--lan` / `--allow-lan-actions` network modes.
- Standalone static portal export (`archify portal export --out <dir>`).

## Open threads

None. Remaining v1 contract details live on the two open Wayfinder child tickets under [Archify Portal and Artifact Endpoints Map](https://linear.app/s-a-c/issue/S-1050/archify-portal-and-artifact-endpoints-map).
