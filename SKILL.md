---
name: dimensify
description: >-
  Build an offline, interactive 3D+T textbook or mechanism experiment with rewindable time.
  Use CoralBook 4D with semantic print materials, 3D picking and synchronized Ghost comparisons. It pairs full-density scrollable prose, KaTeX equations, and
  interactive tables on the left with a sticky orbitable Coral-Hatched 3D+T stage on the right.
  Route static diagrams to Archify and rendered videos to Onetake.
---

# Dimensify · 3D + time · CoralBook 4D

Turn a textbook chapter, mechanism, or what-if question into an **offline interactive 3D+T CoralBook** without sacrificing textbook rigor or speed. Keep full definitions, derivations, KaTeX equations, and interactive tables in the scrollable reading pane on the left, while one shared, orthographic, orbitable **Coral-Hatched 3D+T** stage stays pinned on the right and choreographs every operation over time. If a 2D static diagram already answers the question, use Archify.

## Scaffold a CoralBook 4D chapter

From the skill root, scaffold a self-contained offline CoralBook chapter in the user's workspace:

```sh
python scripts/new_bench.py "<demo-dir>" --title "<title>" --with-vendor
```

The scaffold creates three authoring files (`index.html`, `book.js`, `stage.js`) backed by [kit/coral-book-4d.js](kit/coral-book-4d.js) and [kit/coral-book-4d.css](kit/coral-book-4d.css). Keep authoring fast by writing **only chapter content + pure math/choreography**, never hand-writing layout CSS, custom camera rigs, or raw PBR lighting.

### Authoring contract

1. **Preserve 100% textbook density (never dumb down into 3-line cards)**:
   - Keep full definitions, theorem/derivation boxes (`<aside class="cb-definition">`), offline KaTeX (`\(...\)` / `\[...\]`), and complete interactive tables (`data-cell`, `data-state`, `data-table`) in `book.js`.
   - One chapter shares **one persistent 3D+T stage** in `stage.js`; scrolling sections (`§1.1 → §1.4`), hovering/clicking table cells, and dragging inline controls all drive that same world.
2. **True 3D+T temporal choreography (no instantaneous snapping)**:
   - Never crossfade `A → B` instantaneously in one beat. Unfold every transition as a deterministic 4-phase temporal sequence over `u ∈ [0, 1]`:
     - **01 展开弧线 / 准备 (`0.00–0.22`)**: progressively draw 3D paths/arrows (`setDrawRange`) or highlight sources before motion begins.
     - **02 实体跃迁 / 撞击反弹 (`0.22–0.65`)**: move tangible 3D carriers along 3D curves with altitude-scaled ground contact shadows (`dropShadow()`); boundary/wall collisions must physically lunge, flash impact frames, and rebound.
     - **03 落点反馈 (`0.65–0.82`)**: trigger physical spring dip / landing ring on arrival; keep uninvolved context dimmed to translucent ghost when inspecting one operation.
     - **04 状态更新与延迟标牌 (`0.68–1.00`)**: extrude destination pillars/metrics **after** arrival and pop floating result callouts (`projectNote`) only once landed.
   - Support smooth reverse scrubbing on continuous time `t`, plus **contrastive baseline overlay** (`ghost` reference in blue-gray `#2E6480`/`#74B5D6` in the same 3D space at the same timestamp `t`; avoid AI jargon like "鬼影", "钉为基线", "活影片", "四拍因果" in user-facing Chinese UI).
   - Always declare explicit `legend` (never rely on RL defaults), `relation` (`parallel` vs `derives` with `carriesOver` / `adds`) on each section, `sectionForTime` when sections map to time intervals, and `stage.compass(...)` + `kind: 'pin' | 'edge'` annotations so learners can read the 3D geometry without guessing.
3. **Locked Coral-Hatched Architectural Print look**:
   - Always build 3D solids through `createCoralStage` + `stage.material(...)` (`printFill` NPR shader: warm paper top #FAF6EE, charcoal shadow #1C1B19, 45° screen-space coral hatching #E05A47) + `stage.solid(...)` (`EdgesGeometry` ink outlines), supporting both light and dark themes cleanly.
   - Reuse the stage primitives. Call `arc.update(progress, opacity, startLift, endLift)` on a returned arc, `carrier.update(position, size, ground)` for its moving load, and `bar.update(value, baseline, floor)` for the live and Ghost columns. Anchor the carrier bottom to the rising column during deposit.
   - Choose `paper`, `puck`, `hazard`, `accent` or `muted` in `stage.material`. Theme changes update shader colors and text plates. Dark paper uses warm gray caps and light stone outlines.
   - Wire `stage.pick(targets, { onHover, onSelect })` to the second argument of the book's stage factory (`onHoverState`, `onSelectState`, zero-based index, `-1` clears hover). Use `bind().state(index)` to highlight a reading control. Pass projected readouts to `stage.projectNotes([{pos, text, alpha}])` in priority order.
   - Reference flagship example: [examples/rl-ch1-book/book.js](examples/rl-ch1-book/book.js) and [examples/rl-ch1-book/stage.js](examples/rl-ch1-book/stage.js).
Use Archify for static 2D relationships and Onetake for a rendered video. See [topic fit](references/topic-fit.md).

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
- For CoralBook 4D primitives (`createCoralStage`, `createCoralBoard`, `mountCoralBook`, `ramp`, `JoinedArc`), inspect [kit/coral-book-4d.js](kit/coral-book-4d.js).
- See the [design system](references/design-system.md) for the material, reading layout, theme and playback contracts.
