---
name: causal-beat-director
description: Author an offline 3D+time reading experience in which every derivation step can replay the mechanism that justifies it.
---

# Causal Beat-Driven Director Protocol

Use one persistent Coral-Hatched stage beside complete source text, explanation, and derivation. Give every consequential transformation its own beat. Carry units, assumptions, and comparisons in the reading column and put corresponding intermediate states on the stage.

## Beat graph

Pass `beats` to `mountBeatDirector(root, spec)` in reading order. Adjacent entries form the continuous timeline. Each entry declares the following fields.

| Field | Authoring rule |
| --- | --- |
| `id`, `section`, `label`, `duration` | Stable unique ID, section key, meaningful action label, and positive duration in seconds. |
| `formulaSelector` | Select the canonical `[data-tex]` node whose equation the stage repeats. |
| `focusGroup`, `dimOthers` | Name the participating stage group or groups and choose an opacity for visible context. Apply `frame.focus(groupName)` to each visible group's styles. |
| `cameraPose` | Set an orbital `target: [x,y,z]`, `radius`, `theta`, `phi`, and `zoom`. Frame the cause and its immediate effect in both aspect ratios. |
| `holdAt` | Use `null` or `{u, seconds, window, rate, pos, text}`. `u` is the local time at which the evidence becomes legible. `pos` and `text` can be functions of `(payload, state)`. The director slows near `u`, briefly freezes on crossing it, and projects the note from its stage location. |
| `counterfactual` | Use `null` or a comparison value, including a function of `(state, prevState)`. Render `frame.counterfactual` with distinguishable Ghost styling against the same time and geometry. |
| `direct(u, state, prevState, frame)` | Return a deterministic scene payload for any `u` in `[0,1]`. Use successive intervals for setup, mechanism, and consequence. `u` is independently seekable and reversible. Results may be returned as `result`, `notes`, or `ghostLabel` fields. |

Use a native `<button type="button" data-beat="id">` for each interactive phrase, formula term, and derivation step. Set `data-tex` on math nodes. Mark one reading-order anchor per beat with `data-bd-anchor="id"`. The director previews a different beat on mouse hover, replays a clicked beat, and marks every matching phrase current when the timeline or reading position reaches it. Optional section buttons use `data-bd-section`.

Keep the shell from `product/index.html` and replace the chapter content. Provide `createScene(stage, tools)` with a `draw(payload, frame)` method. Reuse the supplied `createTextPlate`, `ramp`, `ease`, and `mix` for stage labels and choreography. Set all visible properties from each sample so any seek or reverse frame is reproducible. The `stage` is the shared `createCoralStage` instance. Put all math, spatial semantics, and geometry in topic files.

## Parameter changes

Declare every control in `spec.params` with `key` and `value`. Bind the corresponding native range, checkbox, number, or select with `data-bd-param="key"`. `beats` can limit where the control appears. Numeric state eases from the current rendered value, including when an edit interrupts an unfinished transition. `prevState` is the before-image, fixed across a drag; render it as a distinct Ghost alongside the current mechanism. Use `frame.weight(key, value)` for continuous blending of categorical choices, including interrupted toggles. Use `frame.transition.from`, `to`, `progress`, and `eased` for additional phases. Supply `interpolateState` for specialized interpolation. On a parameter-linked beat, time remains independently controllable. If a control activates a different beat, use `parameterAt` to pick the causal moment at which to show its transition.

## Acceptance

Serve from the repository root over local HTTP so CSS, KaTeX, fonts, and Three.js resolve from the shared kit. Exercise formula click, hover, continuous scrubbing, reverse, a critical hold, and an interrupted parameter drag. Check that the Ghost keeps its before-image and the live mechanism takes intermediate values. Inspect both themes and the 1440 px and 390 px layouts with the complete derivation still readable.
