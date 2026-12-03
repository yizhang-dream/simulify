---
name: progressive-sculptural-build
description: Author a long derivation as a reversible build of Coral-hatched 3D solids.
---

# Progressive Sculptural Build

1. Write the full derivation in reading order. Give each logical operation one step ID shared by the prose, equations and stage. Add a comparison when the operation calls for one.
2. Name the visible objects as layers. Begin with the smallest assembly that establishes the first step. Introduce a layer with `add`, recover it with `focus`, lower its contrast with `settle`, and remove it with `hide`. The chain can grow beyond a dozen steps. A step compiles against its predecessors, so direct navigation and rewind resolve to the same final state.
3. Model continuous profiles as thick bevelled ribbons, discrete quantities as prisms, and transfers as conduits and packets. Use `EdgesGeometry` only on solid boundaries. Use a blank floor when a grid adds no information. Keep adjacent faces distinguishable under orbit and in both themes.
4. Anchor callouts to their objects in world space. Pass the candidates through `limitNotes` with the most important `priority` first. The Coral stage projects them and drops labels when it cannot place them without a collision.
5. Run the book over local HTTP with the shared Three import map. Test forward, backward, direct navigation, reduced motion, and parameter endpoints. Inspect the moving solids and labels on desktop and mobile in both themes.

## Kit contract

Use `mountProgressiveBook` and `progressive-kit.css` with a Dimensify reader. In the scene's `build(stage)` callback, create one root group per layer, populate it, then call `createProgressiveStage(stage, { steps, durationMs }, layers)`. Layer roots are independent and their local origins are the pivots for vertical growth. `steps` is an ordered array of `{ id, add, focus, settle, hide }` declarations. Lists are optional. Focused layers automatically settle on the next step, hidden layers stay hidden until brought back, and a never-introduced layer has zero scale and visibility.

Call `update(frame.beat.id)` in the scene's `render(time, frame)` callback. It returns `{ fraction, layers }`, where layer states are `0` hidden, `1` settled, or `2` focused. Pass `{ immediate: true }` for a static checkpoint or `{ now }` with a controlled clock. Render changes within a step from the returned progress, beat-local time, or parameter values. Use the same primitive transforms for intermediate frames and endpoints.

- `createExtrudedRibbon(stage, { range, lower, upper, depth, bevel, paint, parent })` samples two bounds into one extruded profile. Return finite bounds with `upper(x) > lower(x)`.
- `createSteppedPrismStack(stage, { blocks, width, depth, position, parent })` takes one `{ height, paint, x?, y?, z?, width?, depth? }` per solid. Call `update(layout)` with the full layout to reshape the stack in place. Omit `y` to stack on the preceding solid.
- `createConduitBlock(stage, { count, spacing, width, depth, position, parent })` builds a bench and matching stations. Call `update(progress)` with a fraction from `0` to `1` to move the packet.
- `limitNotes(notes, max = 3)` admits up to three `{ pos, text, alpha?, priority? }` notes. Return the result as the scene's `notes` for collision-aware projection.
