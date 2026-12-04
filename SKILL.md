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
# Multi-experiment physics / mechanism chapters (per-section loop instead of cumulative steps):
python scripts/new_bench.py "<demo-dir>" --title "<title>" --time-mode section-loop --with-vendor
```

The scaffold creates three authoring files (`index.html`, `book.js`, `stage.js`) backed by [kit/coral-book-4d.js](kit/coral-book-4d.js) and [kit/coral-book-4d.css](kit/coral-book-4d.css). Keep authoring fast by writing **only chapter content + pure math/choreography**, never hand-writing layout CSS, custom camera rigs, or raw PBR lighting.

### Authoring contract

1. **Preserve 100% textbook density (never dumb down into 3-line cards)**:
   - Keep full definitions, theorem/derivation boxes (`<aside class="cb-definition">`), offline KaTeX (`\(...\)` / `\[...\]`), and complete interactive tables (`data-cell`, `data-state`, `data-table`) in `book.js`.
   - **No word-count cap — scale depth to concept difficulty（越难越要讲透）**: Never carry conversational brevity into chapter prose, and never compress difficult mechanisms into formula cheat-sheets. Decide length case-by-case by what it actually takes for a student to understand without logical leaps; complex/counter-intuitive physics or math sections can freely span 2,000–3,500+ characters with `<h3>` sub-headings.
   - **Four-layer section anatomy**: Structure each substantive section with `<h3>` subsections covering (a) physical/conceptual intuition & why naive intuition fails, (b) step-by-step derivation defining every symbol without skipping algebra, (c) explicit 3D figure walkthroughs ("look at X on the right, drag Y to Z, and match the visual change to term W"), and (d) edge cases, common pitfalls, and fully worked quantitative examples. Keep dense prose blocks in a sibling `content.js` imported by `book.js` (e.g., [examples/rl-ch1-book/content.js](examples/rl-ch1-book/content.js)).
   - Every item promised in `coverage` must be genuinely taught in the corresponding section's prose with its core criteria/equations; heterogeneous summary tables (`当前值`) must include an explicit `物理量（单位）` column.
   - Avoid raw code subscripts (`d_min`, `n_f`) in user-facing labels/notes—use KaTeX in prose and clean Unicode or `a_b` patterns formatted by the runtime; keep inline sliders from leaving orphan punctuation on a new line, and update live computed values inline beside the slider.
   - One chapter shares **one persistent 3D+T stage** in `stage.js`, driven by a **multi-level `section → cue` correspondence**: audit every `<h3>` subsection and key derivation/example block for 4D suitability, wrap each spatial/temporal mechanism in `<div class="cb-cue" data-cue="<id>">` (supporting nested sub-cues where appropriate), and declare matching `section.cues` entries so scrolling left prose automatically updates the right 3D+T stage.
   - Distinguish two cue tiers: **same-assembly state cues** (reuse geometry while shifting parameters, cutaways, overlays, or Ghost references) vs **dedicated sub-assembly cues** (build a distinct 3D+T sub-assembly whenever the physical geometry differs—never force an unrelated apparatus to stand in for a different mechanism).
2. **Choose the right time model & true 3D+T choreography**:
   - **Cumulative Markov/state chains (`timeMode: 'cumulative'`, default)**: Unfold every transition as a deterministic 4-phase temporal sequence over `u ∈ [0, 1]`:
     - **01 展开弧线 / 准备 (`0.00–0.22`)**: progressively draw 3D paths/arrows (`setDrawRange`) or highlight sources before motion begins.
     - **02 实体跃迁 / 撞击反弹 (`0.22–0.65`)**: move tangible 3D carriers along 3D curves with altitude-scaled ground contact shadows (`dropShadow()`); boundary/wall collisions must physically lunge, flash impact frames, and rebound.
     - **03 落点反馈 (`0.65–0.82`)**: trigger physical spring dip / landing ring on arrival; keep uninvolved context dimmed to translucent ghost when inspecting one operation.
     - **04 状态更新与延迟标牌 (`0.68–1.00`)**: extrude destination pillars/metrics **after** arrival and pop floating result callouts (`projectNote`) only once landed.
   - **Multi-experiment physics / mechanisms (`timeMode: 'section-loop'`)**: Each section or active `cue` loops continuously within its `timeRange` when playing instead of jumping across unrelated experiments after 1 second. Separate spatial parameters (e.g., observation angle θ for a phasor spiral) from wall-clock time `u` so learners scrub spatial parameters directly.
   - Support smooth reverse scrubbing on continuous time `t`, plus **contrastive baseline overlay** (`ghost` reference in blue-gray `#2E6480`/`#74B5D6` in the same 3D space at the same timestamp `t`; avoid AI jargon like "鬼影", "钉为基线", "活影片", "四拍因果" in user-facing Chinese UI). Only comparative parameter sliders—never pure view/cutaway sliders—should auto-enable `setGhost(true)`.
   - Scope `presets`, `activeConditions`, and `compass` to each `section` when experiments differ; declare explicit `legend` (the runtime deduplicates `ghost` if declared in `section.legend`), `relation` (`parallel` vs `derives` with `carriesOver` / `adds`), and `kind: 'pin' | 'edge'` annotations.
   - In `cb-predict` verify buttons, if the answer equals the default state, first transition from a contrasting/null state to the answer state so the learner sees the causal change.
3. **Front-face sightlines, real-unit Single Source of Truth, & Coral-Hatched print look**:
   - **One-scene-one-model & sightlines**: Never mix two physically conflicting setups into one shared slider/scene; never place intensity ridges or readout curves behind an opaque wall relative to the default camera; build closed-volume solids (`LatheGeometry` for lenses, never open shell caps).
   - **Real-unit Single Source of Truth**: Derive 3D wave numbers, cutoff orders, missing orders, far-field curves, and homework/example numbers from one dimensioned `model.js` (no unexplained magic probe points or dimensionless stage constants contradicting dimensioned prose).
   - **Hero apparatus modularization & continuity**: When a chapter has `>= 3` distinct 3D apparatuses, split them into `scenes/<apparatus>.js` modules (~100–180 lines each) routed by a thin `stage.js`. Declare `cue.camera` poses (`{ target, phi, theta, radius, zoom }`) for director choreography (`flyTo`) and favor continuous morphing/additions across related cues over jarring hard cuts.
   - **Strict cue isolation & `data-focus` entity parity**: Every cue owns its own `presets` (with `cue` or `cues` filter), `chart`, `legend`, and `camera` (no cross-cue leaking). Tag concrete spatial entities named in prose with `<button type="button" class="cb-ref" data-focus="<partId>">` and register matching 3D parts (`getFocusPart(partId)` / `setFocus(partId)`) so `finalize.py` verifies 100% text-to-stage parity.
   - **Optical primitives & visual subtraction**: Use `stage.glass()` for transparent media/chambers containing internal rays/waves/particles (never bury internal physics inside opaque `solid()` blocks); use `stage.vector()` and `stage.dashed()` for arrows, normals, and wavefronts (`solid()` automatically omits mesh wireframes on spheres/tori/lathes). Use `kind: 'hud'` for status readouts so labels never obscure the central 3D apparatus, and remove all unexplained decorative objects.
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

Run the automated gate and visually inspect **the cropped HD 3D-canvas contact sheets (`cues-stage-hd-*.png`)**, per-section screenshots (`sec-1`..`sec-N`), ghost comparison, dark mode, and 390px mobile against the 4-question audit (3-second clarity, zero occlusion, zero mystery geometry, zero UI cross-talk):

```sh
uv run scripts/finalize.py "<demo-dir>"
```

Fix the first failing gate and rerun (`--json` for full list). Always visually inspect rendered frames before delivery.

## Read when needed

- For source evidence, units or an uncertain mechanism, use [grounding](references/grounding-discovery.md). For precise mechanical assemblies, use [dimensions and orthographic views](references/fidelity-isomorphism.md).
- For CoralBook 4D primitives (`createCoralStage`, `createCoralBoard`, `mountCoralBook`, `ramp`, `JoinedArc`), inspect [kit/coral-book-4d.js](kit/coral-book-4d.js).
- See the [design system](references/design-system.md) for the material, reading layout, theme and playback contracts.
