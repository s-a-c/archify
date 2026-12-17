# Gates: Archify Local Portal and Artifact Endpoints (v1)

OWNS: archify/portal/**, archify/bin/archify.mjs, archify/bin/cli/runtime.mjs, test/portal-catalog.test.mjs, test/portal-server.test.mjs

Scope: Implement the zero-dependency read-only loopback CLI portal `archify portal [dir]` covering all five Archify artifact categories with a two-column workbench UI (`<details>` inline trays) and automated tests.

- [x] G1: Five-category catalog discovery, bounded sidecars, symlink containment, verification rules, and slug collision tests pass
  CHECK: node --test --test-reporter=tap test/portal-catalog.test.mjs
  EXPECT: # fail 0
  EVIDENCE: automatic-evidence=v1; definition-sha256=51d2e8597bafa29cb9a589a9f65ed472486916a9d074355dbba10c1001095a03; exit=0; EXPECT=matched; output-sha256=1782021f2310a06f60e2db74a845c78c0a8de2762de5a91e1b05c94a0e75b5cf; output-bytes=2868; shell=/bin/sh; cwd=/Users/s-a-c/Projects/s-a-c/archify/endpoints; path=f0123a496090/53 entries

- [x] G2: Loopback HTTP server, Host/method/Sec-Fetch-Site guards, multi-segment route map, diagnostics, uniform Range 206/416 streaming, and CLI --json lifecycle tests pass
  CHECK: node --test --test-reporter=tap test/portal-server.test.mjs
  EXPECT: # fail 0
  EVIDENCE: automatic-evidence=v1; definition-sha256=a5f379068cf8e0eb2884c1a81dd5ecc0f5c9f4110d7a9a0d035cf8b7d3fffa67; exit=0; EXPECT=matched; output-sha256=5004acc6e4d76991655261d651c120c9777e86a2f536a7ee5b50b89762dc2c28; output-bytes=1857; shell=/bin/sh; cwd=/Users/s-a-c/Projects/s-a-c/archify/endpoints; path=f0123a496090/53 entries

- [x] G3: Archify doctor confirms all required files including local portal runtime modules
  CHECK: node archify/bin/archify.mjs doctor
  EXPECT: Archify is ready.
  EVIDENCE: automatic-evidence=v1; definition-sha256=2deb716e42a39a30f6419ebbf1e44c45e20cbea5ee0ce6f037f70d55cc266429; exit=0; EXPECT=matched; output-sha256=7eeda813650f3738feeaa01834b2d37932721e21527974e86c4c08bedc62752d; output-bytes=1097; shell=/bin/sh; cwd=/Users/s-a-c/Projects/s-a-c/archify/endpoints; path=f0123a496090/53 entries

- [x] G4: Existing core Archify smoke suite passes without regressions
  CHECK: node --test --test-reporter=tap test/core-smoke.test.mjs
  EXPECT: # fail 0
  EVIDENCE: automatic-evidence=v1; definition-sha256=6c722368bb33ecadf5bf44b2be6e96e8b891a96adaf4f936a1506403f0f28390; exit=0; EXPECT=matched; output-sha256=92df377ebe857ab002aa8d0edd3ebb62ecb3b5d425d3037963418f2d086a03b6; output-bytes=3771; shell=/bin/sh; cwd=/Users/s-a-c/Projects/s-a-c/archify/endpoints; path=f0123a496090/53 entries

- [x] G5: Prototype files are removed before packaging
  CHECK: node -e "import('node:fs').then(fs=>{const bad=['archify/portal/portal-prototype.html','archify/portal/serve-prototype.mjs'].filter(p=>fs.existsSync(p));if(bad.length){console.error(bad.join(','));process.exit(1);}console.log('PORTAL_HYGIENE_OK');})"
  EXPECT: PORTAL_HYGIENE_OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e2ac76e0c0c72e11907a460e90688cf7a6a1dbd65de313ddf0cd8b05237f741b; exit=0; EXPECT=matched; output-sha256=ba4a79e0138d345ae6c75015bcf7369349cd98bb248648e54bd5e87876a8fb58; output-bytes=18; shell=/bin/sh; cwd=/Users/s-a-c/Projects/s-a-c/archify/endpoints; path=f0123a496090/53 entries

- [x] G6: Manual visual spot-check of `archify portal` two-column workbench with inline `<details>` trays in Dark and Light themes across all five artifact categories
  EVIDENCE: Verified live at http://127.0.0.1:43127/ (seeded 5-category workspace, 6 items + 1 diagnostic) via browser subagent (BROWSER_HOST_FACTS visited_origins=http://127.0.0.1:43127, blocked_origins=none) and visual inspection of final_step_8.png: Dark and Light themes, 2-column rail with 5 categories and 10 diagram subtypes, expanded inline <details> trays, Stream 206 action, Diagnostics view, and zero console/network errors.
