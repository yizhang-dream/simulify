---
name: r3-c-derivation-dag
description: Author and verify a rewindable 3D derivation with progressive solid staging.
---

# Derivation Step-DAG

## 1. Author the contract

Write `process-spec.json` before the reader, model or stage. Use an ordered `steps` array with at least six steps. Add steps wherever the reader needs another inference.

| Field | Contract |
| --- | --- |
| `id`, `beat` | Unique stable identifiers using letters, digits, `_` or `-`, starting with a letter or digit. `beat` selects a kit beat and its `[data-beat]` block in `[data-d4-reader]`. |
| `t` | A finite beat-local time in `[0, 1]` for canonical replay and capture. |
| `assumes` | Inputs. Each is `given` or a token produced by a strictly earlier step. |
| `introduces`, `derives` | Newly defined tokens and one result token. Each has one producer. `given` is reserved. |
| `newlyAddedActors`, `activeActors` | Unique stable actor names. Every new actor must be active in its introducing step. Every active actor must have a declared introduction. A step without a new actor must advance an existing active actor. |
| `minProseChars` | Optional per-step minimum for visible explanatory prose. Default and floor are 80 non-whitespace characters. |

State the givens in the reader and show how each step transforms its named inputs into its result. Include the intermediate identities, substitutions and conditions that justify the inference. Use visible paragraphs in each beat and KaTeX display equations for the derivation. Navigation labels and equations do not count toward the prose minimum. Review the meaning of each dependency during author review. The gate checks the declared topology and the rendered evidence.

## 2. Build reversible, progressive staging

Use the shared `r2-unified` kit scripts and styles. Compute every frame from the beat, local time and current parameters. Report named objects in the frame's `actors`. A future actor must stay hidden or at most 5% scale at all earlier samples. An introduced actor must be visible and non-degenerate at its canonical sample. `activeActors` describes the visible named actors at that sample.

Report `{ solidCount, rawLineCount }` in `metrics.sceneStats` or directly in the probe's `sceneStats`. Traverse the visible mechanism subtree, including scene overlays. Count visible solid meshes and all visible `Line`, `LineSegments` and `LineLoop` objects. Ground and lights outside the mechanism do not count. Require at least one solid and at most 0.6 raw lines per solid. Keep at most three visible `.cb-note` tags and keep their bounding boxes disjoint. Use the prose for secondary detail.

## 3. Specify executable checks

- Set `motionTest` to an object containing `step`, `actor`, `field`, `from`, `to` and `minDelta`. Select an active actor and a numeric probe field such as `pos.0`. Use normalized `from` and `to` times. Declare an equivalent `advance` object without `step` on each step that advances an existing actor without introducing one.
- Give each kit range input one `parameterTests` entry with `control` (its selector), `step`, `target`, `metric` (a numeric path under `metrics`), `expected` and positive `tolerance`. The metric must change, pass through an intermediate value and settle to the endpoint.
- Retain the kit transport and beat navigation. Check rewind, light and dark themes, and desktop and mobile layouts through the normal reader entry point.

## 4. Run the gate

```sh
uv run --with playwright --with pillow python experiments/r3-c/scripts/verify_dag.py <demo-dir> --output-dir <evidence-dir>
uv run --with playwright --with pillow python experiments/r3-c/scripts/verify_dag.py --selftest
```

Install Playwright Chromium with `python -m playwright install chromium` in the same environment. Alternatively, pass `--chromium-executable` for an installed Chromium binary. The verifier serves repository assets over loopback, blocks external requests and samples each beat at its declared time and quarter intervals. It saves desktop, mobile and dark screenshots, a contact sheet and a JSON receipt. Review the images and inspect between samples for legibility and composition.
