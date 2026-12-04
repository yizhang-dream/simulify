import * as THREE from 'three';
import { createCoralStage } from '../../kit/coral-book-4d.js';
import { DEFAULTS, DURATION, STEP_DEFAULT_CUE, solve as solveModel } from './model.js';
import { createFilmScene } from './scenes/film.js';
import { createDiffractionScene } from './scenes/diffraction.js';
import { createPolarizationScene } from './scenes/polarization.js';

const clamp = THREE.MathUtils.clamp;

export function solve(params, time) {
  return solveModel(params, time, -1, true, DEFAULTS);
}

export function createStage(host, handlers = {}) {
  const stage = createCoralStage(host, {
    home: [0, 0.58, 0],
    offset: [6.8, 6.2, 9.6],
    spanMin: 6.4,
    spanAspect: 9.8,
    allowPerspective: true,
    enablePan: true,
    maxPolarAngle: Math.PI * 0.86,
    ariaLabel: '波动光学三维实验台，可拖动旋转、缩放、平移或拖拽 3D 剖切面与偏振片',
    onOrbitStart: handlers.onOrbitStart,
  });
  stage.compass({ mode: 'axes', labels: ['x', 'E', 'z'] });

  const { scene, solid } = stage;
  let params = { ...DEFAULTS };
  let baseline = { ...DEFAULTS };
  let customBaseline = false;
  let selected = -1;
  let currentStep = 0;
  let activeCue = STEP_DEFAULT_CUE[0];
  let activeFocus = '';

  const bench = solid(scene, new THREE.BoxGeometry(), stage.material('paper'));
  bench.position.set(0, -0.38, 0);
  bench.scale.set(7.6, 0.42, 5.2);

  const pickTargets = [];
  const focusMap = new Map();
  const registerFocus = (id, info) => focusMap.set(id, info);
  const onParamChange = patch => {
    params = { ...params, ...patch };
    handlers.onParamChange?.(patch);
  };

  const filmGroup = new THREE.Group();
  const diffGroup = new THREE.Group();
  const polGroup = new THREE.Group();
  scene.add(filmGroup, diffGroup, polGroup);

  const filmScene = createFilmScene(stage, filmGroup, pickTargets, registerFocus);
  const diffScene = createDiffractionScene(stage, diffGroup, pickTargets, registerFocus, onParamChange);
  const polScene = createPolarizationScene(stage, polGroup, pickTargets, registerFocus, onParamChange);

  stage.pick(pickTargets, {
    onHover: obj => handlers.onHoverState?.(obj?.userData.state ?? -1),
    onSelect: obj => handlers.onSelectState?.(obj.userData.state),
  });

  function draw(frame, now, changed) {
    const moved = stage.stepCamera(now);
    if (!changed && !moved) return false;
    const { step } = frame;
    const cue = frame.cue || activeCue || STEP_DEFAULT_CUE[step];
    currentStep = step;

    filmGroup.visible = step === 0;
    diffGroup.visible = step === 1 || step === 2;
    polGroup.visible = step === 3;

    const notes = [{ pos: frame.notePos, text: frame.note, alpha: frame.noteAlpha, kind: 'hud' }];

    if (step === 0) filmScene.update(frame, cue, activeFocus, notes);
    else if (step === 1 || step === 2) diffScene.update(frame, cue, activeFocus, notes);
    else polScene.update(frame, cue, activeFocus, notes);

    if (activeFocus) {
      const part = focusMap.get(activeFocus);
      if (part?.visible && part?.pos && part?.label) {
        notes.push({ pos: part.pos, text: part.label, kind: 'pin' });
      }
    }
    if (selected >= 0) {
      const labels = ['薄膜干涉', '单缝波面', '双缝调制', '横波偏振'];
      notes.unshift({ pos: [0, 1.95, 0], text: labels[selected] + ' · ' + frame.readout, kind: 'hud' });
    }

    stage.render();
    stage.projectNotes(notes);
    return true;
  }

  const board = {
    stage,
    get cameraMoving() { return stage.cameraMoving; },
    get active() { return stage.active; },
    view: name => stage.view(name),
    focusOn: (pt, opts) => stage.focusOn(pt, opts),
    flyTo: (pose, opts) => stage.flyTo(pose, opts),
    setHomePose: pose => stage.setHomePose(pose),
    setCamera: pose => stage.setCamera(pose),
    getCamera: () => stage.getCamera(),
    theme: dark => stage.theme(dark),
    draw,
  };

  return {
    duration: DURATION,
    board,
    get snapshot() { return solveModel(params, currentStep, selected, false, baseline, activeCue); },
    get baselineSnapshot() { return solveModel(baseline, currentStep, selected, false, baseline, activeCue); },
    get isCustomBaseline() { return customBaseline; },
    getParams() { return { ...params }; },
    setParams(patch) { params = { ...params, ...patch }; },
    setCue(id) {
      if (id) activeCue = id;
      activeFocus = '';
    },
    setFocus(id) { activeFocus = id || ''; },
    getFocusPart(id) { return focusMap.get(id) ?? null; },
    pinBaseline() { baseline = { ...params }; customBaseline = true; },
    resetBaseline() { baseline = { ...DEFAULTS }; customBaseline = false; },
    divergenceStep() {
      for (const k of [0, 1, 2, 3]) {
        const a = solveModel(params, k);
        const b = solveModel(baseline, k);
        if (Math.abs(a.summaryRows[k].val - b.summaryRows[k].val) > 1e-4) return k;
      }
      return null;
    },
    focusTile(i) {
      const pts = [[0, 0.5, 0], [-0.4, 0.8, 0], [1.4, 0.9, 0], [0, 0.95, 0]];
      if (pts[i]) board.focusOn(pts[i]);
    },
    select: i => { selected = i; },
    evaluate(time, action, ghost) {
      const evalTime = action ? clamp(action.from + action.u * 0.94, 0, DURATION) : time;
      return solveModel(params, evalTime, selected, ghost, baseline, activeCue);
    },
    dispose() { stage.dispose(); },
  };
}
