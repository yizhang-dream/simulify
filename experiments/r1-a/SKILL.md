---
name: scene-deck
description: Author offline Coral-Hatched lessons as independent, rewindable 3D mechanisms.
---

# Scene deck and action primitives

Keep complete definitions, derivations, and accessible inputs in the reader. Use the stage to show what moves, interacts, changes shape, or accumulates. Give each mechanism an independent scene with a `t` in `[0, 1]`. Reserve domain units for the model and on-screen readouts.

1. Put equations and pure state calculations in `model.js`, choreography in `stage.js`, and prose and input bindings in `book.js`. Connect all dependencies locally. Load the Coral CSS and KaTeX CSS and map the `three` and `katex` imports to the shared vendor files.
2. Sketch the sequence as physical operations. Specify the initial state, contact or trigger, intermediate state, and visible result. Use `ramp` and `ease` to overlap adjacent actions. Make `update(t, { data, ghost })` a deterministic projection of its arguments so direct seeking and reverse playback show the same state.
3. Build a scene spec with `id`, `title`, `section` (reader element), optional `short`, `duration` (seconds at 1×), `initial`, `stage` (Coral camera options), `data`, `keyframes: [{ at, label }]`, and `readouts: { key: label }`. Its `build(stage)` returns `{ update }`. Return `{ phase, caption, readouts }` from `update`. Mount once with `createSceneDeck(host, specs, { scrollRoot })`. Bind reader controls using `deck.setData(id, patch)`. `select`, `seek`, `setPlaying`, `setGhost`, `setTheme` and `destroy` support navigation, testing and teardown.

| Primitive | Inputs and frame updates |
| --- | --- |
| `createActorStream` | `actors: [{ path, frame, stopAt?, paint?, geometry?, align? }]`. A path is a Three curve or function from progress to position. `frame(t, data)` may supply `progress`, `stopAt`, `path` (branch), `position`, `visible` and `scale`. |
| `createSliceVolume` | Supply a positive height `profile(x)`, `range`, `depth`, and `z`. Drive `update({ extent, cut, descent, split, shift, scale, lift, highlightAt, plane, reveal, discardOpacity, discardOffset })`. `cut` and `highlightAt` use source coordinates. `descent` runs from 0 (hidden overhead) to 1 (contact). |
| `createMorphProfile` | Give `range` and `from(x)` / `to(x)` samples with `top` and optional `x`, `bottom`, `halfDepth`, `center`. Use `update(amount, { start, end })` for continuous deformation and clipping. Keep the sample order consistent. |
| `createStageChain` | Supply ordered `stations: [{ position, label? }]`, dimensions, and `layers`. Call `update(occupancy, gates)` with world-height scalars or arrays per station, and normalized gate heights. Use `sample(progress)` for the centerline and actor streams for moving loads. |
| `createVectorRig` | Set `count`, `radius`, and `paint`, then call `update([{ origin, vector }])`. Vector length and direction are physical. |
| `createGhostOverlay` | Supply any buffer `geometry` or a `source` mesh hierarchy. Drive `update({ visible, position, scale })` in the reference frame shared with the live mechanism. Use `wireframe` for a topology comparison. Geometry is shared and source mesh transforms are captured at construction. |

Primitives accept a Three `parent` group. Compose them with `stage.solid`, themed `stage.material`, and `createTextPlate` for scale or identification. Use dimensions and positions consistently so a Ghost can be compared in the same space. Check the scene on desktop and mobile, in light and dark, at early, middle, and late states. Verify rewind, controls, offline asset loading, and whether the geometry alone communicates the operation.
