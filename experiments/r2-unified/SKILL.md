---
name: dimensify-4d
description: Author offline Coral-Hatched readings with reversible 3D mechanisms, synchronized derivations and a browser causal gate.
---

# Dimensify 4D

## Phase 1 · Storyboard and contract

Write the full derivation in reading order. For each mechanism, identify the initial condition, the intermediate change that explains the result, and the observable outcome. Choose `single-system` when mechanisms share one stage. Choose `multi-mechanism` when independent mechanisms each need their own stage. Give each key prose passage, equation, and table row a beat ID. Use a shared beat ID when they describe the same operation.

Write `process-spec.json` before building the stage. This is the gate contract.

| Field | Shape |
| --- | --- |
| `topology` | `single-system` or `multi-mechanism`. All mechanisms in a single system use the same scene. Multi-mechanism requires at least two mechanisms and a distinct scene for each. |
| `mechanisms[]` | `{id, scene, actors, phases, invariants, anchorTests, parameterTests}`. IDs are unique ASCII letters, digits, underscores or hyphens. `scene` is a kit scene ID. `actors` is a nonempty list of names present in all checkpoint probes. |
| `phases[]` | Exactly `{id, beat, t, cause, intermediate_action, observable_outcome}` for `cause`, `action`, `outcome` in that order. `beat` is a kit beat ID within the mechanism's scene, `t` is beat-local in `[0,1]` and increases across checkpoints on the same beat. Include three concrete causal observations as strings. |
| `invariants[]` | Include a world-space `actor-motion` rule and at least one separate observation rule. Use the following table. |
| `anchorTests[]` | `{selector, beat, fromBeat?, fromTime?}`. Select at least one prose anchor and one formula anchor in the reader. Each must activate its declared beat and visibly change the stage from another beat. By default the gate uses a distinct checkpoint beat, preferring the same mechanism. Supply `fromBeat` when needed. `fromTime` defaults to `0`. |
| `parameterTests[]` | `{control, targetValue, expectedMetric, expected, tolerance, minChange, intermediate, phase?}`. `control` uniquely selects a `data-param` native range, number, checkbox, or select. The target is numeric for range/number, boolean for checkbox, or the select option's value. `expectedMetric` names a numeric live metric. Use the checkpoint where the input should demonstrate its effect (`phase` defaults to `outcome`). Every input needs coverage somewhere in the contract. Use `[]` for a mechanism with no inputs of its own. |
| `intermediate` | `{path, minFraction?, maxFraction?}` for a scalar geometry or metric probe value. The gate needs an in-flight Ghost frame strictly inside the interval (default `.05` to `.95`) as a fraction of the before/after displacement. |

| Invariant `type` | Other fields |
| --- | --- |
| `actor-motion` | `actor`, `fields` (nonempty subset of `pos`, `scale`, `rotY`), `between` (two ordered phase IDs), `minDelta` (positive). At least one declared field must meet the minimum. |
| `number` | `phase`, `path`, `expected`, `tolerance` (absolute). A dotted path can traverse array indexes, as in `actors.member.pos.1`. |
| `actor-state` | `phase`, `actor`, `field`, `equals?`, `min?`, `max?`. Specify at least one constraint. |
| `metric-value` | `phase`, `metric`, `expected`, `tolerance?` (default `.001`). |
| `pair-distance` | `phase`, `actorA`, `actorB`, `min?`, `max?` in world units. Specify at least one bound. |

Name the object whose motion explains the result. Give changing geometry a traceable transform or an attached named feature, and verify deformation with a separate value or metric. Adjacent cause/action/outcome frames must show the actual operation in the canvas.

## Phase 2 · Assemble, render and verify

Place a demo next to `kit/` under this candidate. Link `../kit/dimensify-4d.css`, set the viewport, and use `<meta name="color-scheme" content="light dark">`. Map the bare `three` import to `../../../kit/vendor/three/three.module.js` in an import map. The stylesheet and JS load Coral, KaTeX and fonts locally. Use a data URL favicon or a local file. Serve from the repository over local HTTP. Keep pure calculations in `model.js`, derivation and wiring in `book.js`, and 3D composition in `stage.js`.

```html
<main id="book"><article data-d4-reader>
  <p data-beat="start">Describe the initial condition.</p>
  <p><span data-beat="update" data-tex="a+b"></span></p>
  <label>Input <input type="range" data-param="amount" min="0" max="2" step="0.01"></label>
  <output data-param-output="amount"></output>
</article></main>
```

`mountDimensifyBook(root, spec)` appends the stage and transport. `data-tex` renders KaTeX wherever it appears in `root` at mount, and `data-display` enables display math. Use `data-beat` on a button, prose, formula, or table row. Pills and optional scene picks activate beats and reveal reader anchors. Current anchors are marked `aria-current="step"` as readers click or hover, or as time advances.

| `spec` field | Shape |
| --- | --- |
| `scenes[]` | `{id, build(stage, group), camera?}`. `stage.scene` is the scene's Three.js `Group`. Build within it. Return `{render, groups?, picks?, ghostSource?}`. `groups` maps names to focusable Object3Ds, `picks` maps beat IDs to pickable meshes, and `ghostSource` narrows the geometry captured for Auto-Ghost. |
| `beats[]` | Ordered `{id, scene, title?, short?, duration?, at?, parameterAt?, camera?, focus?, dimOthers?, formula?, hold?}`. `duration` (seconds) defaults to `3`, `at` (local click position) to `0`, `dimOthers` to `.22`. `focus` is a group name or array. `camera` overrides the scene pose using `{target:[x,y,z], radius, phi, theta, zoom}` (omit fields to inherit). `formula` is TeX or `(t, frame, result) => tex`. `hold` accepts `{at, seconds?, window?, note?}`. `note` is `{pos,text,alpha?}` or `(t, frame, result) => note`. |
| `params[]` | `{key, value, format?, beat?}`. Bind one `data-param="key"` control, plus optional `data-param-output="key"`. Initial `value` is a finite number, string, or boolean. Set `beat` when editing should also navigate. |
| Options | `initialBeat` defaults to the first beat, `initialTime` to `0`, `transitionMs` to `650`, `sceneTransitionMs` to `360`. Optional `stageOptions` forwards shared Coral stage options. `labels` accepts `play`, `pause`, `reverse`, `timeline`, `beats`, `theme`, `ghost`, `resetView`. `autoGhost` defaults to `true`. `interpolate(from,to,eased)` can supply custom parameter interpolation. |

`render(t, frame)` updates the scene from the normalized beat-local `t` and current frame, then returns `{actors, metrics, notes?}`. Render from inputs on every call so seeking and reverse restore the same state. `frame` supplies `beat`, `params`, `target`, `weight(key,value)`, `focus(name)`, `ghostParams` and `transition` (`null` or `{from,to,progress,eased}`). For categoricals use continuous `weight` to blend transforms or contributions, including when a second input interrupts the first. `params` holds interpolated numbers and switches discrete values at the midpoint by default. Auto-Ghost freezes visible geometry at the start of an edit and preserves it through a drag. Return `actors` as `{name: object3D}` or `{name: {object: object3D, value}}` and `metrics` as a JSON-friendly named map. Notes project from world-space `[x,y,z]` or `Vector3`.

The returned handle and `window.__dimensify` expose `ready`, `activate(id,{time?,reveal?,immediate?})`, `seek(id,time)`, `pause()`, `setParams(patch,{beat?})`, `setTheme(dark)`, `clearGhost()`, `inspect()` and `dispose()`. `seek` renders immediately and is used for deterministic capture. `inspect()` and `window.__dimensifyProbe()` return `{activeScene, activeBeat, time, transitioning, sceneTransitioning, ghostActive, actors, metrics}` for the rendered frame. Actor fields `pos`, `scale`, `rotY`, and `visible` come from the Three object and its ancestry. `value` defaults to `null`.

| Named export | Options and returned controls |
| --- | --- |
| `createActorStream(stage, options)` | `{parent?,geometry?,actors:[{path,frame?,stopAt?,paint?,geometry?,align?}]}` gives `{meshes,update(t,data)}`. Use a Three curve or a position function. `frame(t,data)` can set `path`, `position`, `progress`, `stopAt`, `visible`, and scalar `scale`. |
| `createSliceVolume(stage, options)` | `{parent?,range,profile,depth?,z?,segments?,planeHeight?,planeDepth?}` gives `{whole,discard,survivor,accent,cutPlane,update(frame)}`. `profile(x)` returns height. `frame` supports `extent`, `cut`, `descent`, `split`, `shift`, `scale`, `lift`, `highlightAt`, `plane`, `reveal`, `discardOpacity`, and `discardOffset`. Use source coordinates for `cut` and `highlightAt`. |
| `createMorphProfile(stage, options)` | `{parent?,range,from,to?,segments?,depth?,z?,paint?}` gives `{mesh,update(amount,{start?,end?})}`. `from(x)` and `to(x)` return `{top,x?,bottom?,halfDepth?,center?}` in consistent sample order. |
| `createStageChain(stage, options)` | `{parent?,stations:[{position,label?}],width?,depth?,floor?,layers?}` gives `{group,stations,sample(progress),update(occupancy,gates)}`. Each returned station has `{group,stack,gate}`. `occupancy` entries are world heights or arrays of layer heights, and `gates` entries are normalized. |
| `createVectorRig(stage, options)` | `{parent?,count?,radius?,paint?}` gives `{arrows,update([{origin,vector}])}`. Each arrow has `{group,shaft,tip}`. Direction and length come from `vector`. |
| `createGhostOverlay(stage, options)` | `{parent?,geometry?,source?,wireframe?,opacity?}` gives `{group,update({visible?,position?,scale?}),dispose()}`. Pass a BufferGeometry or a visible Three hierarchy to freeze its geometry and transforms. Source transforms are captured relative to `parent`. |
| `createTextPlate`, `ease`, `ramp` | Re-exported from the Coral stage kit. |

Run from the repository root with Playwright Chromium and Pillow installed.

```sh
python experiments/r2-unified/scripts/verify_process.py experiments/r2-unified/demo --output-dir experiments/r2-unified/demo/evidence
python experiments/r2-unified/scripts/verify_process.py --selftest
```

Read `receipt.json` for checkpoint probes, anchor and canvas deltas, rewind, and `intermediateFractions`. Review `contact_sheet.png` and the full screenshots at 1440 × 900 and 390 × 844 in light and dark. Check that the intermediate scene visually explains the outcome. Compare a fresh drag or toggle against its Ghost, and exercise keyboard navigation, scrub, and reverse.
