---
name: dimensify
description: >-
  Build an offline, interactive 3D+T textbook or mechanism experiment with rewindable time.
  Use CoralBook 4D with semantic print materials, 3D picking and synchronized Ghost comparisons. It pairs full-density scrollable prose, KaTeX equations, and
  interactive tables on the left with a sticky orbitable Coral-Hatched 3D+T stage on the right.
  Route static diagrams to Archify and rendered videos to Onetake.
---

# Dimensify (plugin entry shim)

The full skill lives at the repository root. This thin shim exists so plugin loaders that only scan `skills/<name>/SKILL.md` (Antigravity, Claude Code) can discover it.

Read the [authoring workflow](../../SKILL.md). Resolve script and reference paths from the repository root two levels above this file. Generate the demo in the user's workspace.
