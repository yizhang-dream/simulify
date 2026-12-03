# Storyboard-first Coral Book

## Phase 1 · Write the contract before stage.js

Start with `process-spec.json`. Choose `single-system` for a shared causal system or `multi-mechanism` for independent processes. Give each independent mechanism its own scene group and local clock. Never concatenate unrelated problems on a single artificial board.

For each mechanism, specify a unique `id`, a reading `section` selector, a `controlSelector` inside that section, the endpoints of the kit timeline in `timeRange`, and the names of the 3D `actors` that carry the explanation. Write three ordered `phases` with IDs `cause`, `action`, `outcome`. Each needs a normalized checkpoint `t` and a sentence for each link in `cause → intermediate_action → observable_outcome`.

Record falsifiable `invariants` before choosing geometry. Include an intermediate observation and a physical change of a named actor. For example, a panel can rise by a minimum world distance and then reach a specific height within tolerance.

```json
{"type":"actor-motion","actor":"panel","fields":["pos"],"between":["cause","action"],"minDelta":0.3}
```

```json
{"type":"number","path":"actors.panel.pos.1","phase":"outcome","expected":2,"tolerance":0.01}
```

For each adjustable input, declare a `parameterTests` entry. Name the control, input value, observed metric, expected endpoint, tolerance and minimum change. For animated adjustments declare a probe field that must pass through a strictly interior fraction of its endpoint displacement.

```json
{"control":"#lift","targetValue":3,"expectedMetric":"height","expected":3,"tolerance":0.01,"minChange":0.2,"animated":true,"intermediate":{"path":"actors.panel.pos.1","minFraction":0.05,"maxFraction":0.95}}
```

A generic flying puck or answer bar cannot be the sole moving actor unless the subject literally is discrete mass transport. Name the object whose physical change explains *why* the outcome follows. A decorative marker moving over a static mechanism fails this test.

## Phase 2 · Build, probe and verify

Use `../../../kit/coral-book-4d.js` and `../../../kit/coral-book-4d.css` in `index.html`. Keep the equations in `model.js`, the full derivation and reading controls in `book.js`, and the named scene objects in `stage.js`. Load the storyboard at runtime. Drive playback, scrubbing and parameter interpolation through the same drawing path.

Expose `window.__dimensifyProbe()` after rendering. `time` is local and normalized, `phase` is the current checkpoint ID, and `pos`, `scale` and `rotY` come from the rendered meshes in world space. State fields must describe the displayed frame, including intermediate parameter values.

```js
({ activeMechanism, time, phase,
   actors: { panel: { visible, pos, scale, rotY, progress, value } },
   metrics: { height }, ghostActive, transitioning })
```

Run `python scripts/verify_process.py product --output-dir evidence` from the candidate directory with Playwright Chromium and Pillow installed. Inspect `contact_sheet.png` alongside the phase probes, changed-pixel fractions and parameter trajectories in `receipt.json`. Run `python scripts/verify_process.py --selftest` to exercise the static-panel counterexample.
