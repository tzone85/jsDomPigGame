# ADR 0002: Hand-authored SVG for the overview diagram

Date: 2026-07-29
Status: Accepted

## Context

The repo has PlantUML sources under `docs/architecture/` that need a render
step (`scripts/render_diagrams.sh`) and a Java toolchain. Mermaid was also
considered; it renders on GitHub but nowhere else, and its output cannot be
tuned.

## Decision

The top-level overview (`docs/architecture.svg`) is a plain SVG file written
by hand and checked in. No generator, no render step. Detailed diagrams
(component, sequence, deployment) stay in PlantUML under
`docs/architecture/` with their rendered SVGs committed. Mermaid is not
used anywhere.

## Consequences

- The overview renders identically on GitHub, in editors and offline, with
  no tooling.
- Edits are text edits — reviewable in a diff, no regeneration drift.
- Layout is manual: adding a module means adjusting coordinates by hand.
  Acceptable for one small diagram; anything bigger belongs in
  `docs/architecture/` as PlantUML.
