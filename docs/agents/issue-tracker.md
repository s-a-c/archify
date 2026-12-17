# Issue Tracker Configuration

This repository uses the `linear` tracker profile as its primary issue tracker, paired 1:1 with GitHub Issues on `s-a-c/archify`.

## Primary Tracker (`linear`)

- **Team:** `S-a-c` (key `S`)
- **Project:** `archify` (`P-S-18`)
- **URL:** https://linear.app/s-a-c/project/archify-d49f7f2d38dc

## Paired GitHub Repository (`s-a-c/archify`)

Every issue, Wayfinder map, and milestone stays paired 1:1 between Linear (`archify`) and GitHub (`s-a-c/archify`):

- Lead every Linear issue description with `GitHub twin: #<n> (<url>)` and attach the GitHub link.
- Lead every GitHub issue body with `Linear twin: <IDENT> (<url>)`.
- Move, update decisions, and close both twins together.
- Reference both twins in pull request bodies (`Closes #<n>` and `Linear: <IDENT>`).

## Wayfinding Operations

| Wayfinder Concept | Linear (`archify`) | GitHub (`s-a-c/archify`) |
| --- | --- | --- |
| The map | Issue labelled `wayfinder:map` | Issue labelled `wayfinder:map` |
| Child decision ticket | Sub-issue (`parentId` = map) | Issue referencing `Parent map: #<n>` |
| Ticket type | `wayfinder:grilling`, `wayfinder:research`, `wayfinder:prototype`, or `wayfinder:task` | Same single `wayfinder:*` label |
| Blocking edge | Native `blocks` / `blockedBy` relation | `Blocked by #<n>` line in body |
| Claim | Move to `In Progress` | Assign the issue |
| Resolve | Post resolution comment, then move to `Done` | Post resolution comment, then close |
