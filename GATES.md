# Gates: Archify Local Portal and Artifact Endpoints (v1)

OWNS: archify/portal/**, archify/bin/archify.mjs, archify/bin/cli/runtime.mjs, test/portal-catalog.test.mjs, test/portal-server.test.mjs

Scope: Implement the zero-dependency read-only loopback CLI portal `archify portal [dir]` covering all five Archify artifact categories with a two-column workbench UI (`<details>` inline trays) and automated tests.

- [ ] G1: Five-category catalog discovery, bounded sidecars, symlink containment, verification rules, and slug collision tests pass
  CHECK: node --test test/portal-catalog.test.mjs
  EXPECT: # fail 0
  EVIDENCE: pending

- [ ] G2: Loopback HTTP server, Host/method/Sec-Fetch-Site guards, multi-segment route map, diagnostics, uniform Range 206/416 streaming, and CLI --json lifecycle tests pass
  CHECK: node --test test/portal-server.test.mjs
  EXPECT: # fail 0
  EVIDENCE: pending

- [ ] G3: Archify doctor confirms all required files including local portal runtime modules
  CHECK: node archify/bin/archify.mjs doctor
  EXPECT: Archify is ready.
  EVIDENCE: pending

- [ ] G4: Existing core Archify smoke suite passes without regressions
  CHECK: node --test test/core-smoke.test.mjs
  EXPECT: # fail 0
  EVIDENCE: pending

- [ ] G5: Prototype files are removed before packaging
  CHECK: node -e "import('node:fs').then(fs=>{const bad=['archify/portal/portal-prototype.html','archify/portal/serve-prototype.mjs'].filter(p=>fs.existsSync(p));if(bad.length){console.error(bad.join(','));process.exit(1);}console.log('PORTAL_HYGIENE_OK');})"
  EXPECT: PORTAL_HYGIENE_OK
  EVIDENCE: pending

- [ ] G6: Manual visual spot-check of `archify portal` two-column workbench with inline `<details>` trays in Dark and Light themes across all five artifact categories
  EVIDENCE: pending
