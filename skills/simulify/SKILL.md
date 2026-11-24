---
name: simulify
description: >-
  Turn a mechanism, a what-if question, or a teaching request into an offline interactive experiment.
  Change a condition, rewind time and compare outcomes in an isometric scene. Use primer-lesson
  for guided courses and mechanical-3d, field-math or sandbox-direct for scientific workbenches.
  Use for explorable simulations, cutaways, causal comparisons and interactive lessons.
  Route static diagrams to archify and videos to onetake.
---

# Simulify (plugin entry shim)

The full skill lives at the repository root. This thin shim exists so plugin loaders that only scan `skills/<name>/SKILL.md` (Antigravity, Claude Code) can discover it.

**When invoked: read [../../SKILL.md](../../SKILL.md) completely and follow it.** Treat the directory two levels above this file as `<PLUGIN_ROOT>`. Every relative file reference (`kit/`, `primitives/`, `scripts/`, `references/`, `examples/`, `tests/`) resolves against `<PLUGIN_ROOT>`, while generated benches (`<target_dir>`) should live in the **user's workspace** — invoke scripts via `<PLUGIN_ROOT>/scripts/...` instead of `cd`-ing into `<PLUGIN_ROOT>` and writing outputs into the plugin install directory.
