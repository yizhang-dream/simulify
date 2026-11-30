---
name: dimensify
description: >-
  Build an offline, interactive 3D+T textbook or mechanism experiment with rewindable time.
  Default Plan 1 (CoralBook 4D) pairs full-density scrollable prose, KaTeX equations, and
  interactive tables on the left with a sticky orbitable Coral-Hatched 3D+T stage on the right.
  Route static diagrams to Archify and rendered videos to Onetake.
---

# Dimensify · 3D + time (Plan 1: CoralBook 4D)

Turn a textbook chapter, mechanism, or what-if question into an **offline interactive 3D+T CoralBook** without sacrificing textbook rigor or speed. Keep full definitions, derivations, KaTeX equations, and interactive tables in the scrollable reading pane on the left, while one shared, orbitable **Coral-Hatched 3D+T** stage stays pinned on the right and choreographs every operation over time. If a 2D static diagram already answers the question, use Archify.

## Default Plan 1 · CoralBook 4D (`--profile book`)

From the skill root, scaffold a self-contained offline CoralBook chapter in the user's workspace:

```sh
python scripts/new_bench.py "<demo-dir>" --title "<title>" --with-vendor
```

The default `--profile book` creates only three small files (`index.html`, `book.js`, `stage.js`) backed by [kit/coral-book-4d.js](kit/coral-book-4d.js) and [kit/coral-book-4d.css](kit/coral-book-4d.css). Keep authoring fast by writing **only chapter content + pure math/choreography**, never hand-writing layout CSS, custom camera rigs, or raw PBR lighting.

### Four non-negotiable rules for Plan 1

1. **Preserve 100% textbook density (never dumb down into 3-line cards)**:
   - Keep full definitions, theorem/derivation boxes (`<aside class="cb-definition">`), offline KaTeX (`\(...\)` / `\[...\]`), and complete interactive tables (`data-cell`, `data-state`, `data-table`) in `book.js`.
   - One chapter shares **one persistent 3D+T stage** in `stage.js`; scrolling sections (`§1.1 → §1.4`), hovering/clicking table cells, and dragging inline controls all drive that same world.
2. **True 3D+T temporal choreography (no instantaneous snapping)**:
   - Never crossfade `A → B` instantaneously in one beat. Unfold every transition as a deterministic 4-phase temporal sequence over `u ∈ [0, 1]`:
     - **01 展开弧线 / 准备 (`0.00–0.22`)**: progressively draw 3D paths/arrows (`setDrawRange`) or highlight sources before motion begins.
     - **02 实体跃迁 / 撞击反弹 (`0.22–0.65`)**: move tangible 3D carriers along 3D curves with altitude-scaled ground contact shadows (`dropShadow()`); boundary/wall collisions must physically lunge, flash impact frames, and rebound.
     - **03 落点反馈 (`0.65–0.82`)**: trigger physical spring dip / landing ring on arrival; keep uninvolved context dimmed to translucent ghost when inspecting one operation.
     - **04 状态更新与延迟标牌 (`0.68–1.00`)**: extrude destination pillars/metrics **after** arrival and pop floating result callouts (`projectNote`) only once landed.
   - Support smooth reverse scrubbing on continuous time `t`, plus **4D Ghost comparison** (`ghost` baseline overlay in the same 3D space at the same timestamp `t`).
3. **Locked Coral-Hatched Architectural Print look**:
   - Always build 3D solids through `createCoralStage` + `stage.material(...)` (`printFill` NPR shader: warm paper top, charcoal-ink shadow side, 45° screen-space coral hatching lit side) + `stage.solid(...)` (`EdgesGeometry` ink outlines), supporting both light and dark themes cleanly.
   - Reference flagship example: [examples/rl-ch1-book/book.js](examples/rl-ch1-book/book.js) and [examples/rl-ch1-book/stage.js](examples/rl-ch1-book/stage.js).
4. **Alternative profiles when needed**:
   - Use `--profile workbench` for pure standalone mechanical cutaway sandboxes (`open-differential` style) or `--profile lesson` for legacy single-stage step lessons. Add `--no-katex` only when there are zero equations. See [topic fit](references/topic-fit.md).

## Preview & Finalize

Serve locally over HTTP (self-contained offline directory):

```sh
python -m http.server --bind 127.0.0.1 --directory "<demo-dir>"
```

Run the automated gate and inspect real multi-phase screenshots (including progressive arc growth, mid-air flight with shadows, table-triggered replay, 4D ghost comparison, dark mode, and 390px mobile):

```sh
uv run scripts/finalize.py "<demo-dir>"
```

Fix the first failing gate and rerun (`--json` for full list). Always visually inspect rendered frames before delivery.

## Read when needed

- For source evidence, units or an uncertain mechanism, use [grounding](references/grounding-discovery.md). For precise mechanical assemblies, use [dimensions and orthographic views](references/fidelity-isomorphism.md).
- For CoralBook 4D primitives (`createCoralStage`, `createCoralBoard`, `mountCoralBook`, `ramp`, `JoinedArc`), inspect [kit/coral-book-4d.js](kit/coral-book-4d.js). For legacy workbench APIs, consult [Kit declarations](kit/index.d.ts) and the [time guide](references/time-dimension.md).
- For render or verifier failures, use the [engine contract](references/engine-contract.md), [design system](references/design-system.md), and [stage architecture](references/stage-architecture.md).
