# Archify Portal

The Archify Portal domain covers how local Archify artifacts across all five categories are discovered, indexed, served over read-only loopback HTTP routes, and navigated by readers.

## Language

**Artifact Category**:
One of the five Archify output families indexed by the **Portal**: `Native Diagrams`, `Explainer`, `Code Analysis`, `Stories and Motion`, and `PR Review`.
_Avoid_: Bucket, section, type

**Portal**:
The local loopback web entry point (`archify portal`) that lists Archify artifacts by **Artifact Category** and navigates to each **Artifact Endpoint**.
_Avoid_: Dashboard, hub, gallery

**Artifact Endpoint**:
A read-only HTTP route under `/artifacts/<category>/<slug>/<file>` that serves a delivered Archify file, **Receipt**, or export from the **Workspace Root**.
_Avoid_: Page, link

**Receipt**:
A JSON verification or manifest file produced beside a delivered artifact, such as `.delivery.json`, `.finalize.json`, `.finalize-summary.json`, `.browser-check.json`, `.visual-check.json`, or `pr-pack.receipt.json`.
_Avoid_: Log, metadata blob

**Artifact Catalog**:
The versioned JSON index (`GET /api/catalog.json`) of discovered Archify artifacts and sibling files emitted by `archify portal`.
_Avoid_: Registry dump, sitemap

**Workspace Root**:
The single local directory passed to `archify portal [dir]` (default `cwd`) that bounds artifact scanning and confines every file read through `path-semantics.mjs`.
_Avoid_: Mount point, base path
