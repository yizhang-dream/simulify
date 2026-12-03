import katex from 'katex';
import { Spherical } from 'three';
import { createCoralStage, createTextPlate, ease, ramp } from '../../../kit/coral-book-4d.js';

const clamp = value => Math.max(0, Math.min(1, value));
const mix = (from, to, fraction) => from + (to - from) * fraction;
const snapshot = value => Object.freeze(structuredClone(value));
export { ramp };

function interpolate(from, to, progress) {
  return Object.fromEntries(Object.entries(to).map(([key, value]) => [key,
    typeof from[key] === 'number' && typeof value === 'number'
      ? mix(from[key], value, progress) : progress < 1 ? from[key] : value,
  ]));
}

function cameraBetween(from, to, fraction) {
  const angle = to.theta - from.theta;
  return {
    target: from.target.map((value, index) => mix(value, to.target[index], fraction)),
    radius: mix(from.radius, to.radius, fraction), phi: mix(from.phi, to.phi, fraction),
    theta: from.theta + fraction * Math.atan2(Math.sin(angle), Math.cos(angle)),
    zoom: mix(from.zoom, to.zoom, fraction),
  };
}

function readCamera({ camera, orbit }) {
  const { theta, phi, radius } = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
  return { target: orbit.target.toArray(), theta, phi, radius, zoom: camera.zoom };
}

function applyCamera(stage, pose) {
  const { camera, orbit } = stage;
  const damping = orbit.enableDamping;
  orbit.enableDamping = false;
  orbit.update();
  orbit.target.fromArray(pose.target);
  camera.position.setFromSphericalCoords(pose.radius, pose.phi, pose.theta).add(orbit.target);
  camera.zoom = pose.zoom;
  camera.updateProjectionMatrix();
  orbit.update();
  orbit.enableDamping = damping;
  stage.markDirty();
}

export function mountBeatDirector(root, spec) {
  const { beats, params = [], createScene, transitionMs = 650,
    interpolateState = interpolate, stageOptions = {} } = spec;
  const ui = { play: 'Play', pause: 'Pause', reverse: 'Reverse', theme: 'Dark mode',
    timeline: 'Continuous timeline', previous: 'Previous beat', next: 'Next beat',
    ghost: 'Ghost', ...spec.labels };
  const find = selector => root.querySelector(selector);
  const read = find('.bd-reader');
  const host = find('.bd-viewport');
  const title = find('.bd-beat-title');
  const section = find('.bd-beat-section');
  const formula = find('.bd-stage-formula');
  const result = find('.bd-result');
  const menu = find('.bd-beats');
  const timeline = find('.bd-timeline');
  const playButton = find('.bd-play');
  const reverseButton = find('.bd-reverse');
  const themeButton = find('.bd-theme');
  const ghostStatus = find('.bd-ghost-status');
  const position = find('.bd-position');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const events = new AbortController();
  const on = (node, type, handler, options) => node.addEventListener(type, handler, {
    ...options, signal: events.signal,
  });
  const writeMath = (node, tex) => katex.render(tex, node, { throwOnError: false });
  const controls = [];
  const byId = new Map();
  let total = 0;
  const graph = beats.map((definition, index) => {
    if (byId.has(definition.id) || !(definition.duration > 0)) throw Error('Invalid beat graph');
    const beat = { ...definition, holdAt: definition.holdAt ?? definition.holdPoint, index, start: total };
    total += beat.duration;
    byId.set(beat.id, beat);
    return beat;
  });
  if (!total) throw Error('The beat graph is empty');

  let target = snapshot(Object.fromEntries(params.map(param => [param.key, param.value])));
  let state = target, previous = null, transition = null;
  let active = graph[0], local = 0, time = 0, direction = 1, playback = null, freeze = 0;
  let cameraMove = null, frameId = 0, lastTime = null;
  let dirty = true, lastPayload, selected = null, ignoreScrollUntil = 0;
  let dragging = null, gestureSnapshot = null, manualTheme = false;
  const held = new Set();
  const stage = createCoralStage(host, {
    ...stageOptions,
    onOrbitStart() { cameraMove = null; stageOptions.onOrbitStart?.(); },
  });
  const scene = createScene(stage, { createTextPlate, ease, ramp, mix });

  function setTheme(dark) {
    root.dataset.theme = dark ? 'dark' : 'light';
    themeButton.setAttribute('aria-pressed', String(dark));
    stage.theme(dark);
    dirty = true;
  }

  function moveCamera(beat, immediate = false) {
    if (!beat.cameraPose) return;
    const from = readCamera(stage);
    const to = { ...from, ...beat.cameraPose };
    if (immediate || motion.matches) {
      cameraMove = null;
      applyCamera(stage, to);
    } else cameraMove = { from, to, start: performance.now() };
  }

  function revealReading(beat) {
    if (!beat.anchor) return;
    const behavior = motion.matches ? 'instant' : 'smooth';
    ignoreScrollUntil = performance.now() + 850;
    if (getComputedStyle(read).overflowY === 'auto') {
      const top = beat.anchor.getBoundingClientRect().top - read.getBoundingClientRect().top + read.scrollTop - 95;
      read.scrollTo({ top, behavior });
    } else beat.anchor.scrollIntoView({ block: 'start', behavior });
  }

  function place(beat, progress, { reveal = false, immediate = false } = {}) {
    if (selected !== beat) {
      moveCamera(beat, immediate);
      for (const node of selected?.links ?? []) node.removeAttribute('aria-current');
      for (const node of beat.links) node.setAttribute('aria-current', 'step');
      for (const link of root.querySelectorAll('[data-bd-section]')) {
        if (link.dataset.bdSection === beat.section) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
      for (const { param, control } of controls) control.hidden = Boolean(param.beats && !param.beats.includes(beat.id));
      root.dataset.activeBeat = beat.id;
      title.textContent = beat.label;
      section.textContent = beat.section;
      const source = beat.formulaSelector && root.querySelector(beat.formulaSelector);
      formula.replaceChildren();
      if (source?.dataset.tex) writeMath(formula, source.dataset.tex);
      result.textContent = '';
      selected = beat;
    }
    active = beat;
    local = clamp(progress);
    time = active.start + local * active.duration;
    if (reveal) revealReading(beat);
    dirty = true;
  }

  function syncPlayback() {
    playButton.textContent = playback ? ui.pause : ui.play;
    reverseButton.setAttribute('aria-pressed', String(direction < 0));
  }

  function stop() {
    playback = null;
    freeze = 0;
    syncPlayback();
  }

  function seek(next, reveal = false) {
    const second = Math.max(0, Math.min(total, Number(next)));
    if (!Number.isFinite(second)) return;
    stop();
    const beat = graph.find(entry => second < entry.start + entry.duration) ?? graph.at(-1);
    place(beat, (second - beat.start) / beat.duration, { reveal });
  }

  function activate(id, { reveal = false, replay = true } = {}) {
    const beat = byId.get(id);
    if (!beat) return;
    stop();
    if (beat === active && selected) moveCamera(beat);
    direction = 1;
    held.clear();
    place(beat, replay ? 0 : beat.holdAt?.u ?? 1, { reveal });
    if (replay) playback = 'beat';
    syncPlayback();
  }

  function advance(delta) {
    if (!playback || !delta) return;
    if (freeze > 0) {
      freeze = Math.max(0, freeze - delta);
      return;
    }
    const { holdAt } = active;
    const near = holdAt && Math.abs(local - holdAt.u) <= (holdAt.window ?? .05);
    const next = local + direction * delta / active.duration * (near ? holdAt.rate ?? .35 : 1);
    if (holdAt && !held.has(active.id) && (direction > 0
      ? local < holdAt.u && next >= holdAt.u : local > holdAt.u && next <= holdAt.u)) {
      held.add(active.id);
      freeze = holdAt.seconds ?? .6;
      place(active, holdAt.u);
      return;
    }
    if (next >= 0 && next <= 1) {
      place(active, next);
      return;
    }
    const following = graph[active.index + direction];
    if (playback === 'beat' || !following) {
      place(active, direction > 0 ? 1 : 0);
      stop();
    } else place(following, direction > 0 ? 0 : 1, { reveal: true });
  }

  function updateState(now) {
    if (!transition) return;
    const progress = clamp((now - transition.start) / (motion.matches ? Math.min(transitionMs, 260) : transitionMs));
    const eased = ease(progress);
    transition = { ...transition, progress, eased };
    state = progress === 1 ? target : snapshot(interpolateState(transition.from, target, eased));
    if (progress === 1) transition = null;
    dirty = true;
  }

  function weight(key, value) {
    const destination = Number(Object.is(target[key], value));
    if (!transition) return destination;
    const source = transition.weights.get(key)?.get(value) ?? Number(Object.is(transition.from[key], value));
    return mix(source, destination, transition.eased);
  }

  function captureWeights(next) {
    const weights = new Map();
    if (!transition) return weights;
    for (const [key, value] of Object.entries(target)) {
      if (typeof value === 'number') continue;
      const candidates = new Set([...(transition.weights.get(key)?.keys() ?? []), state[key], value, next[key]]);
      weights.set(key, new Map([...candidates].map(candidate => [candidate, weight(key, candidate)])));
    }
    return weights;
  }

  function setParams(changes, beatId) {
    if (Object.entries(changes).every(([key, value]) => Object.is(target[key], value))) return;
    const now = performance.now();
    updateState(now);
    previous = gestureSnapshot ?? snapshot(state);
    const next = snapshot({ ...target, ...changes });
    const weights = captureWeights(next);
    target = next;
    transition = { from: state, to: target, start: now, progress: 0, eased: 0, weights };
    for (const { param, input, write, display } of controls) {
      if (Object.hasOwn(changes, param.key)) {
        write(input, target[param.key]);
        display(target[param.key]);
      }
    }
    const beat = byId.get(beatId);
    if (beat && beat !== active) {
      stop();
      place(beat, beat.parameterAt ?? beat.holdAt?.u ?? 0);
    }
    dirty = true;
  }

  function paint() {
    const hold = active.holdAt;
    const frame = {
      transition, previous, target, weight, reducedMotion: motion.matches,
      focus: name => !active.focusGroup || [].concat(active.focusGroup).includes(name) ? 1 : active.dimOthers ?? .2,
      counterfactual: typeof active.counterfactual === 'function'
        ? active.counterfactual(state, previous) : active.counterfactual,
    };
    const payload = active.direct(local, state, previous, frame);
    scene.draw(payload, frame);
    lastPayload = payload;
    const notes = [...(payload.notes ?? [])];
    if (hold?.pos && hold.text && local >= hold.u - .00001) notes.unshift({
      pos: typeof hold.pos === 'function' ? hold.pos(payload, state) : hold.pos,
      text: typeof hold.text === 'function' ? hold.text(payload, state) : hold.text,
    });
    stage.render();
    stage.projectNotes(notes);
    if (payload.result !== undefined && result.textContent !== payload.result) result.textContent = payload.result;
    ghostStatus.hidden = !(payload.ghostLabel || (payload.ghostLabel !== null && (previous || frame.counterfactual != null)));
    ghostStatus.textContent = payload.ghostLabel || ui.ghost;
    root.dataset.transition = String(Boolean(transition));
    timeline.value = String(time);
    timeline.setAttribute('aria-valuetext', `${active.label} · ${Math.round(local * 100)}%`);
    position.textContent = `${time.toFixed(1)} / ${total.toFixed(1)} s`;
    dirty = false;
  }

  function tick(now) {
    const delta = lastTime === null ? 0 : Math.min(.075, (now - lastTime) / 1000);
    lastTime = now;
    advance(delta);
    updateState(now);
    if (cameraMove) {
      const fraction = clamp((now - cameraMove.start) / 480);
      applyCamera(stage, cameraBetween(cameraMove.from, cameraMove.to, ease(fraction)));
      if (fraction === 1) cameraMove = null;
    }
    const moved = stage.stepCamera(now);
    if (dirty || moved) paint();
    frameId = requestAnimationFrame(tick);
  }

  for (const node of root.querySelectorAll('[data-tex]')) writeMath(node, node.dataset.tex);
  for (const beat of graph) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bd-beat-button';
    button.textContent = beat.label;
    button.dataset.beat = beat.id;
    menu.append(button);
    beat.anchor = read.querySelector(`[data-bd-anchor="${CSS.escape(beat.id)}"]`);
    beat.links = [...root.querySelectorAll(`[data-beat="${CSS.escape(beat.id)}"]`)];
    for (const link of beat.links) {
      if (link.matches('button, a[href]')) continue;
      link.setAttribute('role', 'button');
      link.tabIndex = 0;
      on(link, 'keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        link.click();
      });
    }
  }

  const termFor = event => event.target.closest('[data-beat]');
  on(root, 'click', event => {
    const term = termFor(event);
    if (!term) return;
    ignoreScrollUntil = performance.now() + 850;
    activate(term.dataset.beat, { reveal: menu.contains(term) });
  });
  on(read, 'pointerover', event => {
    const term = termFor(event);
    if (event.pointerType === 'mouse' && term && !term.contains(event.relatedTarget)
      && term.dataset.beat !== active.id) activate(term.dataset.beat);
  });

  function followReading() {
    if (performance.now() < ignoreScrollUntil) return;
    const desktop = getComputedStyle(read).overflowY === 'auto';
    const edge = desktop ? read.getBoundingClientRect().top + 205 : (window.visualViewport?.height ?? innerHeight) * .7;
    const beat = graph.filter(entry => entry.anchor?.getBoundingClientRect().top <= edge).at(-1) ?? graph[0];
    if (beat !== active) activate(beat.id);
  }

  on(read, 'scroll', followReading, { passive: true });
  on(window, 'scroll', followReading, { passive: true });
  for (const button of root.querySelectorAll('[data-bd-section]')) {
    on(button, 'click', () => {
      const beat = graph.find(entry => entry.section === button.dataset.bdSection);
      if (beat) activate(beat.id, { reveal: true });
    });
  }

  for (const param of params) {
    const input = find(`[data-bd-param="${CSS.escape(param.key)}"]`);
    if (!input) throw Error(`Missing input for parameter ${param.key}`);
    const control = input.closest('.bd-param') ?? input;
    const output = control.querySelector('output');
    const readValue = param.read ?? (node => node.type === 'checkbox' ? node.checked
      : node.type === 'number' || node.type === 'range' ? node.valueAsNumber : node.value);
    const write = param.write ?? ((node, value) => {
      if (node.type === 'checkbox') node.checked = value;
      else node.value = value;
    });
    const display = value => { if (output) output.textContent = param.format?.(value) ?? String(value); };
    controls.push({ param, input, control, write, display });
    write(input, param.value);
    display(param.value);
    on(input, 'pointerdown', event => {
      if (event.button !== 0 || input.type !== 'range') return;
      updateState(performance.now());
      dragging = event.pointerId;
      gestureSnapshot = snapshot(state);
    });
    on(input, param.event ?? 'input', () => {
      const value = readValue(input);
      if (typeof value === 'number' && !Number.isFinite(value)) return;
      setParams({ [param.key]: value }, param.beat ?? param.beats?.[0]);
    });
  }

  function finishGesture(event) {
    if (dragging !== event.pointerId) return;
    dragging = gestureSnapshot = null;
  }

  on(window, 'pointerup', finishGesture);
  on(window, 'pointercancel', finishGesture);
  timeline.min = 0;
  timeline.max = total;
  timeline.step = 'any';
  timeline.setAttribute('aria-label', ui.timeline);
  on(timeline, 'input', () => seek(timeline.valueAsNumber));
  on(playButton, 'click', () => {
    if (playback) { stop(); return; }
    if (time === total && direction === 1) place(graph[0], 0, { reveal: true });
    else if (time === 0 && direction === -1) place(graph.at(-1), 1, { reveal: true });
    held.clear();
    playback = 'timeline';
    syncPlayback();
  });
  reverseButton.textContent = ui.reverse;
  on(reverseButton, 'click', () => {
    direction *= -1;
    freeze = 0;
    held.clear();
    if (direction === -1 && time === 0) place(graph.at(-1), 1, { reveal: true });
    else if (direction === 1 && time === total) place(graph[0], 0, { reveal: true });
    playback = 'timeline';
    syncPlayback();
  });
  for (const [selector, offset, label] of [['.bd-prev', -1, ui.previous], ['.bd-next', 1, ui.next]]) {
    find(selector).setAttribute('aria-label', label);
    on(find(selector), 'click', () => activate(graph[active.index + offset]?.id, { reveal: true }));
  }
  themeButton.setAttribute('aria-label', ui.theme);
  on(themeButton, 'click', () => { manualTheme = true; setTheme(root.dataset.theme !== 'dark'); });
  on(systemTheme, 'change', () => { if (!manualTheme) setTheme(systemTheme.matches); });
  setTheme(systemTheme.matches);
  syncPlayback();
  place(active, spec.initialProgress ?? 0, { immediate: true });
  frameId = requestAnimationFrame(tick);

  return {
    activate, seek, stop, setParams, setTheme,
    inspect: () => structuredClone({ beat: active.id, local, time, total, state, target, previous,
      transition, direction, playback, freeze, camera: readCamera(stage), cameraMoving: Boolean(cameraMove),
      scene: lastPayload?.inspect }),
    dispose() {
      events.abort();
      cancelAnimationFrame(frameId);
      stage.dispose();
    },
  };
}
