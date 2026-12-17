# Archify Local Portal and Artifact Endpoints

*   **Author:** s-a-c
*   **Status:** Proposed
*   **Date:** 2026-12-17

--------------------------------------------------------------------------------

## Overview

Archify generates five Artifact Categories across separate CLI commands. These categories are `Native Diagrams` (10 types), `Explainer`, `Code Analysis`, `Stories and Motion`, and `PR Review`. Today, a developer must locate and open each HTML file, SVG export, JSON receipt, or video manually on disk.

This design specifies `archify portal [dir]`, a zero-dependency, read-only loopback CLI server inside `archify/portal/`. It scans one local Workspace Root (default `cwd`) and builds a versioned JSON Artifact Catalog across all five Artifact Categories. The server provides a two-column workbench with a left category tree and inline expandable detail trays. It also serves direct read-only Artifact Endpoints for every file, receipt, and media stream. Existing `archify/modules/code-analysis/bin/serve.mjs` (`archify start`), `archify/bin/preview.mjs` (`archify preview`), and `website/` remain untouched in v1.

Canonical vocabulary lives in [GLOSSARY.md](../../GLOSSARY.md), and visual tokens live in [DESIGN.md](../../DESIGN.md). Supporting specs live in [archify-portal-endpoints-design.md](../specs/archify-portal-endpoints-design.md), [archify-portal-catalog-contract.md](../specs/archify-portal-catalog-contract.md), and [archify-portal-ui-contract.md](../specs/archify-portal-ui-contract.md).

## The Problem

Archify outputs live in five distinct directory layouts and receipt formats:

*   **Native Diagrams (10 types):** Write `.html`, optional `.svg`, and sidecar receipts (`.delivery.json`, `.finalize.json`, `.finalize-summary.json`, `.browser-check.json`, `.visual-check.json`) into `.archify/<type>-<slug>-<YYYYMMDD-HHMMSS>/`. Long filenames use length-bounded `.~archify-<sha256>` sidecar stems so paths stay under the 255-byte filesystem limit.
*   **Explainer (1 type):** Writes standalone `.html`, delivery and finalize receipts, and any pre-exported sibling `.pdf`, `.png`, or `.webp` files.
*   **Code Analysis:** Writes `<out>/analysis/repo.analysis.html`, `overview.json`, `findings.json`, `module-graph.json`, `review.json`, `raw-facts.json`, `view-context.json`, and `<out>/baseline.json`.
*   **Stories and Motion:** Write `story stage` (standalone stage player) or `story attach` (diagram-embedded player) HTML with no `.delivery.json` receipt. They also write dual-theme SVGs, still SVGs, and 1080p `.mp4` or `.webm` videos.
*   **PR Review:** Writes `pr-pack.receipt.json`, `pr-pack.md`, and multiple view files under `views/<viewId>.html`, `views/<viewId>.json`, `views/<viewId>.svg`, `views/<viewId>-{light,dark}.svg`, and optional story SVGs.

Without one local entry point, a developer cannot browse all five categories together or inspect receipts at a glance. The developer also cannot seek 1080p story videos over HTTP `Range` requests.

## Goals

*   **Zero-dependency local CLI portal:** Ship `archify portal [dir]` inside `archify/portal/` with zero new runtime npm dependencies and no edits to `serve.mjs`, `preview.mjs`, or `website/`.
*   **Five-category CLI coverage:** Discover and index all five Artifact Categories using receipts and HTML markers, keeping every timestamped `.archify/` run directly addressable.
*   **Read-only loopback serving:** Bind `127.0.0.1` only and allow `GET` and `HEAD` only. Enforce fail-closed `path-semantics.mjs` containment, index-time MIME filtering, and uniform byte-range streaming.
*   **Transparent diagnostics and liveness:** Expose `GET /api/catalog.json` (`schemaVersion: 1`, `?refresh=1`), `GET /api/health`, and `GET /api/diagnostics.json`. Record skipped media, invalid receipts, and symlink escapes in diagnostics instead of dropping them silently.
*   **Accessible two-column workbench UI:** Render a left category and 10-subtype tree rail with native `<details>`/`<summary>` inline detail trays. Support Dark and Light [DESIGN.md](../../DESIGN.md) themes, keyboard navigation, and full-viewport opening.

## Non-Goals

*   **No static `website/` `/portal` routes in v1:** Avoids duplicating `website/src/pages/gallery.astro`, editing `stage-public.mjs`, or triggering Astro `format: 'file'` constraints and Cloudflare's 25 MiB per-file limit.
*   **No unified interactive POST or SSE mounting in v1:** Eliminates same-origin XSS-to-CSRF risks and multi-repo child-process locking bugs. Interactive workflows remain in standalone `archify start` (`serve.mjs`) and `archify preview` (`preview.mjs`).
*   **No multi-root manifests or `--lan` network mode in v1:** Defers `archify.portal.json` precedence rules, cross-root collision prefixes, and LAN authentication tokens until single-root local browsing ships.
*   **No on-demand HTTP generation or static bundle export in v1:** Avoids headless-Chrome build queues and file-copy path rewriting before local browsing ships.

## Open Questions

None. All catalog, discovery, security, and UI contracts match [archify-portal-catalog-contract.md](../specs/archify-portal-catalog-contract.md) and [archify-portal-ui-contract.md](../specs/archify-portal-ui-contract.md).

## Critical User Journeys (CUJs)

### CUJ 1: Browse Native Diagrams and Inspect Verification Receipts

*   **Given:** A developer ran `archify finalize` twice on an architecture diagram under `.archify/` and starts `archify portal`.
*   **When:** The developer opens the printed `http://127.0.0.1:<port>/` URL, expands `Native Diagrams -> architecture` in the left tree rail, and expands the latest run row.
*   **Then:** Both timestamped runs appear newest-first. Expanding the inline detail tray shows `✓ Verified` plus `.delivery.json`, `.finalize.json`, and `.browser-check.json` endpoints (including bounded `.~archify-<sha256>` stems). Clicking `Open Full-Viewport ↗` opens `/artifacts/diagrams/<slug>/<relPath...>` with HTTP `200`.

### CUJ 2: Inspect a Story Stage and Stream a 1080p Video

*   **Given:** A workspace contains a `story stage` HTML file (`id="story-stage-meta"`) alongside `<stem>-light.svg`, `<stem>-dark.svg`, and a 1080p `.webm` video.
*   **When:** The developer selects `Stories and Motion` in the left rail, expands the story row, and clicks `Stream 206 ↗` on the `.webm` endpoint.
*   **Then:** The portal serves the video with `Accept-Ranges: bytes` and `206 Partial Content` streaming via `fs.createReadStream`, enabling byte-range seeking without buffering the full file in memory.

### CUJ 3: Inspect a Multi-View PR Review Pack and Skipped-File Diagnostics

*   **Given:** A workspace holds a PR pack directory with `pr-pack.receipt.json`, two views (`views/overview.html`, `views/pipeline-diff.html`), and an unrelated `scratch/demo.mp4` outside `.archify/`.
*   **When:** The developer selects `PR Review` to inspect the pack, then clicks `Diagnostics` at the bottom of the left rail.
*   **Then:** The PR pack's inline tray lists `pr-pack.md`, `pr-pack.receipt.json`, and every view's `.html` and `.svg` endpoints. The `Diagnostics` view records `portal/unattached-media` for `scratch/demo.mp4` instead of indexing it.

## Technical Plan (Architecture)

The local portal lives inside `archify/portal/` as four zero-dependency ESM modules, matching `archify/story/cli.mjs` and `archify/pr/cli.mjs`. It reuses existing containment, sidecar-stem, CLI-types, and browser-opener modules without editing `serve.mjs`, `preview.mjs`, or `website/`.

```text
archify portal [dir] [--port <port>] [--max-depth <n>] [--no-open] [--json]
        |
        v
archify/portal/cli.mjs       (commandPortal, --json startup/errors, SIGINT/SIGTERM drain)
        |
        +---> archify/portal/catalog.mjs  (.archify/-first sorted async BFS, 5-category classifier,
        |         |                        DIAGRAM_SUBTYPES, single-flight ?refresh=1, route Map)
        |         +--> archify/renderers/shared/path-semantics.mjs  (containedBy, resolvePhysicalLocation)
        |         +--> archify/renderers/shared/sidecar-path.mjs    (boundedSidecarStem, sidecarStemFromComponent)
        |         +--> archify/bin/cli/runtime.mjs                  (TYPES, rejectCliArgument)
        |         +--> archify/bin/cli/delivery-paths.mjs           (DELIVERY_SIDECAR_SUFFIXES)
        |         +--> archify/bin/visual-check-constants.mjs       (VISUAL_SIDECAR_SUFFIXES)
        |
        +---> archify/portal/server.mjs   (127.0.0.1 HTTP server, GET/HEAD only, Host guard,
        |         |                        exact Map lookup, uniform Range 206/416 streaming)
        |         +--> archify/portal/ui.mjs  (renderPortalHtml, imports DIAGRAM_SUBTYPES from catalog.mjs)
        |
        +---> archify/bin/open-artifact.mjs   (openLoopbackUrl on exact http://127.0.0.1:<port>/)
```

### 1. CLI Entry Contract (`archify/portal/cli.mjs`)

*   Register `portal` in `archify/bin/archify.mjs` via lazy in-process import (`commandPortal(args, { rejectCliArgument, usage })`). Add `'portal'` to `dispatchCommand`'s `--json` argument-failure allowlist. Register all four `portal/*.mjs` files in `commandDoctor()`.
*   Add `portal` usage text to `COMMAND_USAGE` in `archify/bin/cli/runtime.mjs`: `archify portal [dir] [--port <port>] [--max-depth <n>] [--no-open] [--json]`.
*   Defaults: `dir` defaults to `process.cwd()`, `port` defaults to `0` (ephemeral loopback port), and `maxDepth` defaults to `5`.
*   `archify.mjs` intercepts sole `archify portal --help` (`soleCommandHelp`) and prints canonical `usage()` with exit code `0`. Inside `commandPortal`, handle `-h` or direct `--help` by printing `usage()` and exiting with code `0`. Parse both `--flag value` and `--flag=value`. Reject unknown flags, extra positional arguments, non-directory `[dir]`, `--port` outside integer `0..65535`, and `--max-depth` below integer `0`.
*   Throw argument errors via `rejectCliArgument`. `archify.mjs` routes `--json` failures through `reportArtifactArgumentFailure` (`schemaVersion: 1`, `ok: false`, `command: "portal"`, `stage: "arguments"`, exit code `2`).
*   Catch bind errors (`EADDRINUSE`, `EACCES`) inside `archify/portal/cli.mjs`. Print `{ "ok": false, "code": "<error.code>", "error": "<message>" }` to `stdout` under `--json`, or plain text to `stderr`. Exit with code `1`.
*   Under `--json`, print one startup line to `stdout`: `{ "ok": true, "url": "http://127.0.0.1:<port>/", "mode": "read-only", "rootName": "<basename>", "artifactCount": N, "skippedCount": M }`. Otherwise print `Archify Portal (read-only): http://127.0.0.1:<port>/`.
*   Unless `--no-open` is active, call `openLoopbackUrl` (`archify/bin/open-artifact.mjs`) with `http://127.0.0.1:<port>/` inside `try/catch`. Treat thrown `TypeError` (such as port `80` where `URL.port` is empty), `unsupported`, and `failed` results as non-fatal so headless sessions keep running.
*   On `SIGINT` or `SIGTERM`, call `close()` from `startPortalServer`. `close()` drains idle connections via `closeIdleConnections()`, forces `closeAllConnections()` after a `2000ms` unreferenced timer, and exits with code `0`.

### 2. Discovery and Catalog Engine (`archify/portal/catalog.mjs`)

#### Traversal and Containment Rules

The scanner runs a non-blocking, sequential `fs/promises` `.archify/`-first breadth-first walk over lexicographically sorted directory entries up to `maxDepth` (default `5`). It enforces internal bounds: `maxDirectories: 5000`, `maxHtmlReads: 5000`, `maxEntries: 2000` (allowlisted files), and `1000` `diagnostics.skipped[]` entries. Default ignored directories are `.git`, `node_modules`, `.venv`, `target`, `dist`, `build`, `coverage`, `.next`, `.turbo`, `.cache`, `.pnpm-store`, and `__pycache__`. Enforce `maxEntries` per file in non-bundle directories, while allowing an already-matched bundle to finish its allowlisted files atomically (up to 200 files per bundle). When any cap triggers, set `truncated: true` and append one `portal/entry-cap-reached` entry (exempt from the `1000`-entry skip cap).

Skip symlinked directories (`isSymbolicLink()`) during traversal. Check every candidate file with `resolvePhysicalLocation` and `containedBy(root, resolved.location.path)`. Require `resolved.status === 'resolved' && resolved.location.kind === 'existing'`, `containedBy(...).status === 'match'`, and `stat.isFile() === true`, rejecting escaping or indeterminate paths as `portal/symlink-escape`. Avoid filesystem-probing namespace helpers from `path-semantics.mjs` because they write temporary probe files to disk.

Match bounded `.~archify-<sha256>` sidecars in memory using `boundedSidecarStem` and `sidecarStemFromComponent` (`sidecar-path.mjs`). Implement the same 4-line NFC and `en-US` case-fold normalizer as unexported `portableSidecarComponentKey` (`visual-check-paths.mjs`) directly in `catalog.mjs`. Evaluate delivery (`DELIVERY_SIDECAR_SUFFIXES`), browser-check (`['.browser-check.json']`), and visual-check (`VISUAL_SIDECAR_SUFFIXES`) suffix sets over both raw and normalized stems, passing `sidecarStemFromComponent` `options` into `boundedSidecarStem`. For `.finalize.json` and `.finalize-summary.json`, match `defaultFinalizeReceiptPath` (`finalize.mjs`) by deriving the `.browser-check.json` bounded stem first. Then bound that stem again with `['.finalize.json', '.finalize-summary.json']`, and re-bound `.finalize-summary.json` if it exceeds 255 bytes.

#### Classifier Precedence, Verification, and Schema Rules

Classify each visited directory in two phases: detect and claim multi-file bundles (`pr` > `analysis`) first, then classify remaining unclaimed files (`stories` > `explainer` > `diagrams`). Track a claimed-path set for matched `pr` pack roots and `analysis/` directories so later BFS steps skip claimed files and subtrees. This prevents double-indexing, `stories` claiming `pr` views, and false `portal/unattached-media` diagnostics. Each category anchors at its logical bundle root:

| Category | Match and Precedence Rule | `type` Enum | `verification` Rule | Bundle Root and Attached Files |
| --- | --- | --- | --- | --- |
| `pr` | `pr-pack.receipt.json` with `kind: "pr-pack-receipt"` | `pr-pack` | `verified` if valid receipt (`ok !== false`), else `unverified` | Pack root: re-anchor absolute paths via `receipt.outDir` (requiring `containedBy(packRoot, ...)` and Workspace Root containment) for `markdown.path`, `views[].html`, `views[].snapshot`, `views[].svgs`, `story.svgs`, and `assets[].path` |
| `analysis` | `analysis/repo.analysis.html` | `code-analysis` | `verified` if valid `overview.json` + `findings.json`, else `partial` | Parent `<out>/`: `analysis/repo.analysis.html`, allowlisted `analysis/{overview,findings,module-graph,review,raw-facts,view-context}.json`, plus allowlisted `baseline.json`, `archify.config.json`, `analysis-baseline.json`, and `overlay-map.json` when present |
| `stories` | Read candidate `.html` once if `<= 320 KiB`, else head (64 KiB) and tail (256 KiB) for `id="story-stage-meta"` or `id="archify-story-payload"` (`story-stage` wins ties), or `.archify/` folder with media and no `.html` | `story-stage`, `story-attach`, `story-media` | `unverified`, unless `story-attach` has diagram sidecar receipts (then use `diagrams` rule) | Artifact dir: stem-matched `<stem>.mp4`, `<stem>.webm`, `<stem>-light.svg`, `<stem>-dark.svg`, `<stem>-still-*.svg` (or all media in single-artifact `.archify/` / `story-media` folders), plus `<stem>.svg` and sidecar receipts on `story-attach` |
| `explainer` | Receipt `type === "explainer"` or `.archify/explainer-*` prefix | `explainer` | `verified` (`.finalize.json`/`.browser-check.json` `ok: true`), `partial` (valid `.delivery.json`), else `unverified` | Artifact dir: `.html`, receipts, and stem-matched pre-exported `<stem>.pdf`, `<stem>.png`, `<stem>.webp` |
| `diagrams` | Remaining `.html` paired with delivery/finalize/check receipts (`DIAGRAM_SUBTYPES`: `TYPES` excluding `explainer`) | `architecture`, `workflow`, `sequence`, `dataflow`, `lifecycle`, `erd`, `tree`, `class`, `timeline`, `waterfall`, or `unknown` | Same as `explainer` | Artifact dir: `.html`, stem-matched `<stem>.svg`, and all sidecar receipts |

*   **PR re-anchoring bounds:** Reject `pr-pack.receipt.json` when `receipt.outDir` is missing or relative, and record `portal/receipt-invalid`. Reject any entry whose path relative to `receipt.outDir` is absolute or starts with `..`, and record `portal/symlink-escape`.
*   **Unattached files and invalid receipts:** Ignore standalone `.html` files that have neither receipts nor story markers. Record malformed JSON receipts under `portal/receipt-invalid` in diagnostics and index the paired `.html` as `unverified`. Record unmatched media outside `.archify/` under `portal/unattached-media` in diagnostics.
*   **Primary URL rules:** For `pr`, pick the first existing `views[].html`, otherwise use `pr-pack.md`, then `pr-pack.receipt.json`. For `story-media`, pick the first match in order: `.mp4`, `.webm`, `-dark.svg`, `-light.svg`, `-still-*.svg`, then lexicographical POSIX filename.
*   **Metadata derivation:** Derive `slug` per category: `.archify/` runs strip `<type>-` and keep `<slug>-<YYYYMMDD-HHMMSS>`. Use the `<out>` directory name for `analysis` and the pack directory name for `pr`. Use the `.archify/` directory name for `story-media` and the primary file stem for other items. For `diagrams`, resolve `type` from valid receipt `type`, then `.archify/<type>-` prefix, otherwise `"unknown"`. Set `id` to `"${category}/${slug}"`, `title` from receipt title, HTML `<title>`, or humanized `slug`, and `updatedAt` from the primary file's `mtime`. Set `storyMarker` to `"#story-stage-meta"`, `"#archify-story-payload"`, or `null`. Map `view-context.json` to `receipts[]` (`kind: "analysis-context"`).
*   **Deterministic collisions and single-flight refresh:** Sort candidates lexicographically by normalized POSIX relative path before collision checks. On `(category, slug)` collision, append `-<sha256-8>` (first 8 hex characters of SHA-256 of the POSIX relative path) and record `portal/slug-collision` in diagnostics. Coalesce concurrent `GET /api/catalog.json?refresh=1` calls onto one shared scan Promise. Build one immutable `{ catalog, routes, diagnostics }` snapshot object and swap the active reference atomically only after scan success. Clear the shared Promise in `finally`, and keep the last valid snapshot for non-refresh reads if a refresh fails.
*   **Index-time MIME allowlist:** Index only `.html`, `.svg`, `.json`, `.md`, `.pdf`, `.png`, `.webp`, `.mp4`, and `.webm` files into `Map<routeKey, physicalPath>`, using a decoded `<category>/<slug>/<relPath...>` `routeKey` without a leading `/`. Record all `diagnostics.skipped[].path` values as workspace-relative POSIX paths.

### 3. API Response Contracts (`archify/portal/catalog.mjs` and `archify/portal/server.mjs`)

*   Catalog `primaryUrl`, `files[].url`, and `receipts[].url` store portal-relative paths (`artifacts/<category>/<slug>/<relPath...>`) with each path segment encoded via `encodeURIComponent`.
*   `GET /api/catalog.json` (`200`, `Cache-Control: no-store`) returns `{ "schemaVersion": 1, "mode": "read-only", "generatedAt": "...", "rootName": "<basename>", "counts": { "total", "diagrams", "explainer", "analysis", "stories", "pr" }, "items": [...] }` sorted newest-first by `updatedAt`, then `id`. If `?refresh=1` fails, return `503 Service Unavailable` with `{ "ok": false, "error": "..." }` while keeping the last valid snapshot for non-refresh requests.
*   Each `items[]` entry holds `{ "id", "category", "type", "slug", "title", "updatedAt", "verification", "storyMarker", "primaryUrl", "files": [{ "name", "role", "mime", "bytes", "url" }], "receipts": [{ "name", "kind", "url" }] }`. Store bundle-relative POSIX paths in `files[].name` and `receipts[].name`.
*   Allowed `files[].role` values are `primary`, `view`, `export`, `video`, `data`, `config`, and `markdown`. Allowed `receipts[].kind` values are `delivery`, `finalize`, `finalize-summary`, `browser-check`, `visual-check`, `analysis-context`, and `pr-pack-receipt`.
*   `GET /api/health` (`200`) returns `{ "ok": true, "mode": "read-only", "rootName": "<basename>", "artifactCount": N, "uptimeMs": M }`.
*   `GET /api/diagnostics.json` (`200`) returns `{ "schemaVersion": 1, "scanDurationMs": N, "truncated": false, "skipped": [{ "code": "...", "path": "...", "reason": "..." }] }`.

### 4. HTTP Server, Security, and `Range` Streaming (`archify/portal/server.mjs`)

*   Bind `127.0.0.1` only. Run the initial workspace scan eagerly before `listen()` resolves so startup counts are ready immediately.
*   Reject methods other than `GET` and `HEAD` with `405 Method Not Allowed` and `Allow: GET, HEAD`. Return JSON error bodies (`{ "ok": false, "error": "..." }`, `application/json; charset=utf-8`) for `400`, `403`, `404`, `405`, `416`, `500`, and `503`.
*   Check the `Host` header against `127.0.0.1:<port>` and `localhost:<port>` (also allow portless `127.0.0.1` and `localhost` when bound port is `80`). Return `403 Forbidden` when `Host` is missing or mismatches.
*   Reject cross-site `GET /api/catalog.json?refresh=1` with `403 Forbidden` when `Sec-Fetch-Site` is present and not `'same-origin'` or `'none'`.
*   Serve five route groups: `GET /`, `GET /api/catalog.json`, `GET /api/health`, `GET /api/diagnostics.json`, and `GET /artifacts/<category>/<slug>/<relPath...>`. Send `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` on all responses (`/`, `/api/*`, `/artifacts/*`, and errors). On `HEAD` for `/` and `/api/*`, send headers and `Content-Length` with an empty body.
*   Split `/artifacts/...` on `/` before calling `decodeURIComponent` on each segment (`<category>`, `<slug>`, `<relPath...>`). Return `400` on invalid encoding, and `404` on `..` segments, encoded slashes (`%2F`), or route-map misses.
*   Before opening any artifact file, require `resolved.status === 'resolved' && resolved.location.kind === 'existing'`, `containedBy(root, resolved.location.path).status === 'match'`, and `stat.isFile() === true`. Map runtime `ENOENT` or `EACCES` to `404`.
*   Route all 9 allowlisted extensions through one uniform `fs.createReadStream` responder (`HEAD`, `200`, `206`, `416`). Always send `Content-Type`, `Content-Length`, `Accept-Ranges: bytes`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store`.
*   MIME map: `.html` (`text/html; charset=utf-8`), `.svg` (`image/svg+xml`), `.json` (`application/json; charset=utf-8`), `.md` (`text/markdown; charset=utf-8`), `.pdf` (`application/pdf`), `.png` (`image/png`), `.webp` (`image/webp`), `.mp4` (`video/mp4`), `.webm` (`video/webm`).
*   Send static `Content-Security-Policy: script-src 'none'` on standalone `.svg` endpoints. Do not add per-request CSP nonces to `/`.
*   For `HEAD`, send headers without opening a read stream. For `GET` with single-range `Range: bytes=start-` or `Range: bytes=start-end`, clamp `end = Math.min(end, size - 1)` when `start < size` (`206 Partial Content`, `Content-Range`). Return `416 Range Not Satisfiable` with `Content-Range: bytes */<size>` only when `size === 0`, `start >= size`, or `start > end`. Return `200` for suffix ranges, multi-range headers, and syntactically invalid or non-`bytes` `Range` headers. Destroy read streams on stream error or client close.

### 5. Two-Column Workbench UI (`archify/portal/ui.mjs`)

*   Export zero-argument `renderPortalHtml()` returning one zero-dependency HTML document using [DESIGN.md](../../DESIGN.md) Dark and Light tokens. Import `DIAGRAM_SUBTYPES` from `./catalog.mjs` so `ui.mjs` does not duplicate `TYPES` filtering.
*   Render a left 248px navigation rail (collapsing at `<= 768px`) with `All Artifacts`, five Artifact Categories with counts, and 10 expandable Native Diagram subtypes. Place the Dark/Light theme toggle at the top and `Diagnostics` plus `Refresh Catalog` at the bottom. Default the theme to `dark`, and store updates under `localStorage` key `archify-portal-theme` inside `try/catch`. Put the search input (focused via `/` or `⌘K`) and native `<details>`/`<summary>` inline trays in the main pane.
*   Fetch `/api/catalog.json` and `/api/diagnostics.json` in parallel on load so the left rail's `Diagnostics` count renders immediately. When the developer clicks `Refresh Catalog`, re-fetch `/api/diagnostics.json` after `GET /api/catalog.json?refresh=1` resolves. Render an empty-workspace state, a fetch-error banner, and `Copy Endpoint URL` (`new URL(relUrl, location.origin).href` with clipboard fallback).
*   Assign all untrusted titles, slugs, and filenames via DOM `textContent` (never `innerHTML`). Open artifacts in full viewport with `rel="noopener noreferrer"`.

## Alternatives Considered

### Alternative A: Dual-Host `archify portal` Plus Static `website/` `/portal` Routes

*   **Pros:** Exposes public showcase routes inside the existing Astro website alongside the local CLI server.
*   **Cons:** Duplicates existing `website/src/pages/gallery.astro`. `archify/` does not share `website/src/data/gallery-presentation.mjs`. Astro `build: { format: 'file' }`, `stage-public.mjs` allowlists, bilingual `en`/`zh` SEO parity, and Cloudflare's 25 MiB per-file ceiling add maintenance overhead.
*   **Reason for Rejection:** Keeping v1 inside zero-dependency `archify/portal/` removes cross-package coupling while `gallery.astro` continues serving public showcases.

### Alternative B: Unified Interactive `serve.mjs` and `preview.mjs` Mounting

*   **Pros:** Lets a developer trigger `POST /analyze`, `POST /task`, `POST /review`, and SSE `/events` from inside the Portal server.
*   **Cons:** Serving arbitrary delivered `.html` artifacts on the same origin as mutating POST routes collapses CSRF isolation. Both `serve.mjs` and `preview.mjs` hardcode root-relative routes and single-target closure state.
*   **Reason for Rejection:** Read-only loopback serving removes the CSRF and lock-contention surface, while standalone `archify start` (`serve.mjs`) and `archify preview` (`preview.mjs`) handle interactive workflows.

### Alternative C: Multi-Root `archify.portal.json` Manifest Discovery and `--lan` Mode

*   **Pros:** Supports browsing multiple repositories at once and viewing local artifacts from a second device on the LAN.
*   **Cons:** Adds manifest precedence rules, cross-root slug collision prefixes, out-of-band LAN bearer authentication, and DNS rebinding risks before single-root local browsing exists.
*   **Reason for Rejection:** Single-root loopback scanning solves the immediate local workflow with minimal code and zero network auth surface.

### Alternative D: Standalone Static Bundle Export (`archify portal export`)

*   **Pros:** Generates a self-contained static `index.html`, `catalog.json`, and copied artifact directory for third-party hosting without touching Astro.
*   **Cons:** Adds recursive file copying, path rewriting, and media size-budget checks to v1.
*   **Reason for Rejection:** Deferring static export keeps initial delivery focused on local loopback browsing.

### Alternative E: Continuous `fs.watch` Auto-Refresh or Uncached Per-Request Rescans

*   **Pros:** Reflects newly generated artifacts automatically without clicking `Refresh Catalog`.
*   **Cons:** Recursive `fs.watch` behaves inconsistently across macOS, Linux, and Windows and leaks file descriptors on large trees. Uncached per-request rescans stall the event loop, and partial `.archify/` `mtime` heuristics miss nested or non-`.archify/` updates.
*   **Reason for Rejection:** A bounded startup scan (depth 5, cap 2000) cached in memory with explicit single-flight `?refresh=1` keeps freshness predictable and avoids OS watcher limits.

### Alternative F: Slide-Over Drawer or 3-Column Pinned Inspector

*   **Pros:** A slide-over drawer leaves a full-width table behind it, and a 3-column workbench keeps an inspector visible at all times.
*   **Cons:** A slide-over overlay blocks the artifact list and requires modal dismissal. A 3-column layout crowds long file and receipt names.
*   **Reason for Rejection:** Combining the left category tree with native `<details>`/`<summary>` inline detail trays gives full-width reading without modal overlays.

## Risks & Mitigations

| Risk | Impact | Mitigation and v1 Boundary |
| --- | --- | --- |
| Same-origin active `.html` execution | Delivered `.html` artifacts run inline JS (`reader.js`, story player) on the same `127.0.0.1:<port>` origin as `/api/*`. | v1 assumes a single-user trusted local Workspace Root with strictly read-only endpoints (`GET`/`HEAD`). Standalone `.svg` sends `Content-Security-Policy: script-src 'none'`. |
| Cross-site loopback scan trigger | A third-party browser tab could issue `GET /api/catalog.json?refresh=1` to trigger disk scans. | Enforce `Host` validation plus `Sec-Fetch-Site` (`same-origin` or `none`, else `403`) on `?refresh=1`, and coalesce concurrent scans. |
| Symlink escape or vanished file race | Symlinks or TOCTOU removals between scan and serve could expose files outside Workspace Root. | Skip symlinked dirs on scan and re-check `resolved.location.kind === 'existing'`, `containedBy(...).status === 'match'`, and `stat.isFile()` per request (`404` otherwise). |
| Large repo scan truncation | Repos with deep trees or >5000 dirs / >2000 allowlisted files could hide non-`.archify/` outputs. | Walk `.archify/` first, ignore 12 build/vendor dirs, enforce per-file and per-bundle caps, and record `truncated: true` and `portal/entry-cap-reached` in diagnostics. |
| Story marker outside head/tail window | A >320 KiB HTML file with a marker strictly in the middle would not match head (64 KiB) + tail (256 KiB) reads. | `story-stage-html.mjs` and `story-attachment.mjs` emit markers in `<head>` or before `</body>`. Bounded slices prevent multi-GiB startup reads. |
| Refresh scan failure | A failed `?refresh=1` scan could break catalog availability or block single-flight state. | Clear the shared scan Promise in `finally`, return `503` JSON for the failed refresh, and keep the last valid snapshot for non-refresh reads. |
| Non-faststart MP4 suffix ranges | Browsers requesting suffix ranges (`bytes=-n`) cannot seek without downloading the full file. | v1 accepts returning `200` for suffix ranges and multi-range headers while supporting RFC 9110 `bytes=start-` and `bytes=start-end` with end clamping. |

## Detailed Implementation

Execute these steps in order. Follow the exact file boundary below:

| Action | Repository-Relative Paths |
| --- | --- |
| **Create** | `archify/portal/cli.mjs`, `archify/portal/catalog.mjs`, `archify/portal/server.mjs`, `archify/portal/ui.mjs`, `test/portal-catalog.test.mjs`, `test/portal-server.test.mjs` |
| **Update** | `archify/bin/archify.mjs`, `archify/bin/cli/runtime.mjs`, `GATES.md` (evidence updates only) |
| **Remove** | `archify/portal/portal-prototype.html`, `archify/portal/serve-prototype.mjs` |
| **Do Not Touch** | `archify/modules/code-analysis/bin/serve.mjs`, `archify/bin/preview.mjs`, `archify/bin/visual-check-paths.mjs`, `website/**` |

### 0. Check Pre-Coding Acceptance Gates

*   Check root [GATES.md](../../GATES.md) before coding. It lists the acceptance commands for catalog tests, server tests, `archify doctor`, core smoke tests, and prototype file removal.

### 1. Create Runtime Modules (`archify/portal/`)

*   **Create `archify/portal/cli.mjs`:** Export `commandPortal(args, { rejectCliArgument, usage })`. Implement Technical Plan §1 for flag bounds, `-h`/direct `--help` (`usage()`), `reportArtifactArgumentFailure` (`exit 2`), and bind errors (`exit 1`). Print `--json` or plain-text startup lines, wrap `openLoopbackUrl` in `try/catch`, and drain on `SIGINT`/`SIGTERM` via `close()`.
*   **Create `archify/portal/catalog.mjs`:** Export `DIAGRAM_SUBTYPES`, `scanWorkspace(rootDir, { maxDepth, maxEntries, maxDirectories, maxHtmlReads })` returning `Promise<{ catalog, diagnostics, routes }>`, and `createCatalogStore(rootDir, options)` returning `{ getSnapshot({ refresh }), resolveRoute(routeKey) }`. Implement Technical Plan §2 for non-blocking `fs/promises` BFS, the local NFC/case-fold normalizer, and double-bounded `.finalize*.json` matching. Implement two-phase `pr`/`analysis` path claiming, `containedBy(packRoot, ...)`, `story-attach` receipt resolution, and workspace-relative diagnostic paths.
*   **Create `archify/portal/server.mjs`:** Export `startPortalServer({ rootDir, port, maxDepth, maxEntries, maxDirectories, maxHtmlReads })` returning `Promise<{ server, url, port, store, close }>`. Run the initial scan before `listen()` resolves. Implement Technical Plan §3 and §4 for JSON errors, `HEAD` routes, `Host` checks (including port-80 loopback), and `Sec-Fetch-Site` on `?refresh=1`. Implement per-segment decoding, uniform `Range` `206`/`416` streaming, `.svg` CSP `script-src 'none'`, and the `2000ms` `.unref()` `close()` drain.
*   **Create `archify/portal/ui.mjs`:** Export zero-argument `renderPortalHtml()` and import `DIAGRAM_SUBTYPES` from `./catalog.mjs`. Implement Technical Plan §5 for parallel catalog and diagnostics loading, `Refresh Catalog` diagnostics re-fetch, `archify-portal-theme`, and `<= 768px` rail collapse. Render empty/error states, `Copy Endpoint URL`, native `<details>` trays, and `textContent` output.

### 2. Wire CLI Entry and Doctor Checks (`archify/`)

*   **Update `archify/bin/archify.mjs`:** Lazy-import `commandPortal` from `../portal/cli.mjs` in `dispatchCommand` (matching `pr`). Add `'portal'` to `dispatchCommand`'s `--json` argument-failure allowlist. Register `portal/cli.mjs`, `portal/catalog.mjs`, `portal/server.mjs`, and `portal/ui.mjs` in `commandDoctor()`.
*   **Update `archify/bin/cli/runtime.mjs`:** Add `portal: '[dir] [--port <port>] [--max-depth <n>] [--no-open] [--json]'` to `COMMAND_USAGE`.

### 3. Add Automated Test Suites (`test/`)

*   **Create `test/portal-catalog.test.mjs`:**
    *   Test all five categories: 10 diagram types, explainers (sibling `.pdf`), and code analysis (`<out>/` allowlisted JSON and `analysis-context` receipt). Test stories (`story-stage`/`story-attach` precedence and receipt preservation) and PR multi-view packs.
    *   Test timestamped runs, multi-family and double-bounded `.finalize*.json` `.~archify-<sha256>` sidecars, media-only `.archify/` folders, and single-theme PR `.svg` files. Test story SVGs, two-phase `pr`/`analysis` bundle claiming, and `receipt.outDir` `packRoot` re-anchoring.
    *   Test `verification` states, `portal/receipt-invalid`, `portal/symlink-escape`, `portal/unattached-media`, scan/diagnostics caps, and deterministic POSIX `portal/slug-collision` suffixes.
*   **Create `test/portal-server.test.mjs`:**
    *   Test `127.0.0.1:0` routes: `GET /` HTML smoke check (5 categories, 10 subtypes, `<details>`), `/api/health`, and `/api/catalog.json`. Test `?refresh=1` coalescing and `503` failure retention, `/api/diagnostics.json`, and multi-segment `/artifacts/<category>/<slug>/<relPath...>`.
    *   Test error statuses: `405` (`Allow: GET, HEAD`), `403` (bad `Host` or cross-site `?refresh=1`), and `400` (invalid percent-encoding). Test `404` (unindexed path, `%2F`, directory, vanished file, escaping symlink), `nosniff`, `no-store`, and `.svg` `Content-Security-Policy: script-src 'none'`.
    *   Test `HEAD` without streaming and `Range` requests for `bytes=0-`, `bytes=start-end`, and `end >= size` clamping. Test `416` on `size === 0` and `start > end` with `Content-Range: bytes */<size>`, plus suffix, multi-range, and invalid `Range` returning `200`.
    *   Test CLI `--json --no-open` startup, `-h`/`--help` (`exit 0`), argument error (`exit 2`), bind error (`exit 1`), and `SIGINT`/`SIGTERM` shutdown.

### 4. Remove Prototype Files Before Packaging

The throwaway UI evaluation left two untracked prototype files under `archify/portal/`. Remove both so `scripts/stage-clean-skill.mjs` (which packages tracked files under `archify/`) never ships prototype code:

*   **`archify/portal/portal-prototype.html`:** Remove this file after you create `archify/portal/ui.mjs`.
*   **`archify/portal/serve-prototype.mjs`:** Remove this file after you create `archify/portal/cli.mjs`.

### 5. Run Verification Commands

*   **Track new `archify/portal/*.mjs` files before full test runs:** `test/skill-installation.test.mjs` stages Git-tracked `archify/` files via `scripts/stage-clean-skill.mjs`, so run `git add` on new `archify/portal/*.mjs` files before `pnpm run test:full`.
*   **Keep companion specs separate:** Update companion specs under `docs/specs/` only in a separate doc-sync pass if contracts diverge.
*   **Run verification commands:**
    1.  `node --test test/portal-catalog.test.mjs test/portal-server.test.mjs`
    2.  `node archify/bin/archify.mjs doctor`
    3.  `pnpm run test:core`
    4.  `pnpm run test:full` (run before merge to cover `scripts/stage-clean-skill.mjs`, `test/cli.test.mjs`, `test/skill-installation.test.mjs`, and `test/package-archive.test.mjs`)
    5.  Run the `unlazy` verifier (`node ~/.agents/skills/unlazy/scripts/gate-check.mjs --reverify GATES.md`)
