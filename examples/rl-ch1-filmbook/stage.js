import { ACTIONS, DEFAULTS, STATES, solve as solveModel } from '../rl-ch1-book/model.js';
import { evaluateStep } from '../rl-ch1-book/stage.js';
import { createCoralBoard } from '../../kit/coral-book-4d.js';

function paramsKey(p) {
  return [
    Number(p.pRight ?? DEFAULTS.pRight).toFixed(4),
    Number(p.windProb ?? DEFAULTS.windProb).toFixed(4),
    p.forbiddenMode ?? DEFAULTS.forbiddenMode,
    Boolean(p.restrictedA1),
    Boolean(p.trapCycle),
    p.startState ?? 1,
  ].join('|');
}

export function createFilmStage(host, handlers) {
  const baseline = solveModel(DEFAULTS);
  const board = createCoralBoard(host, STATES, ACTIONS, { ...handlers, safeTopRatio: 0.07, safeBottomRatio: 0.16 });
  let lastKey = '';
  let cachedSnapshot = baseline;
  let lastFrame = null;

  function resolveSnapshot(params = {}) {
    const merged = { ...DEFAULTS, ...params };
    const key = paramsKey(merged);
    if (key !== lastKey) {
      cachedSnapshot = solveModel(merged);
      lastKey = key;
    }
    return cachedSnapshot;
  }

  return {
    get snapshot() { return cachedSnapshot; },
    allows(from, action, overrideParams) {
      const snap = overrideParams ? resolveSnapshot(overrideParams) : cachedSnapshot;
      const row = snap.locked[from];
      return row?.[action] === false;
    },
    renderFrame({ time = 0, params = {}, action = null, ghost = false, selected = -1, camera = null, now = performance.now() }) {
      const snapshot = resolveSnapshot(params);
      const frame = evaluateStep(snapshot, baseline, time, action, selected, ghost);
      lastFrame = frame;
      if (camera) board.setCamera(camera);
      board.draw(frame, now, true);
      return frame;
    },
    stepIdle(now) {
      return Boolean(lastFrame && board.draw(lastFrame, now, false));
    },
    get cameraMoving() { return board.cameraMoving; },
    get active() { return board.active; },
    onNeedFrame(fn) { return board.stage.onNeedFrame(fn); },
    view(name) { board.view(name); },
    setTheme(dark) { board.theme(dark); },
    dispose() { board.dispose(); },
  };
}
