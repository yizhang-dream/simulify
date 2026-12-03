import * as THREE from 'three';
import katex from '../../../kit/katex/katex.mjs';
import { createCoralStage, createTextPlate, ease, ramp } from '../../../kit/coral-book-4d.js';

export { createTextPlate, ease, ramp };

const { clamp, lerp } = THREE.MathUtils;
const unit = value => clamp(value, 0, 1);
const v3 = value => value.isVector3 ? value : new THREE.Vector3(...value);
const alongY = new THREE.Vector3(0, 1, 0);

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function cameraPose(stage) {
  const { radius, theta, phi } = new THREE.Spherical().setFromVector3(
    stage.camera.position.clone().sub(stage.orbit.target));
  return { target: stage.orbit.target.toArray(), radius, theta, phi, zoom: stage.camera.zoom };
}

function placeCamera(stage, from, to, fraction) {
  const angle = to.theta - from.theta;
  const spherical = new THREE.Spherical(lerp(from.radius, to.radius, fraction),
    lerp(from.phi, to.phi, fraction), from.theta + Math.atan2(Math.sin(angle), Math.cos(angle)) * fraction);
  stage.orbit.target.fromArray(from.target.map((value, index) => lerp(value, to.target[index], fraction)));
  stage.camera.position.setFromSpherical(spherical).add(stage.orbit.target);
  stage.camera.zoom = clamp(lerp(from.zoom, to.zoom, fraction), stage.orbit.minZoom, stage.orbit.maxZoom);
  stage.camera.updateProjectionMatrix();
  stage.camera.lookAt(stage.orbit.target);
}

function math(node, tex, displayMode = false) {
  if (node.dataset.texRendered === tex) return;
  node.dataset.texRendered = tex;
  if (tex) katex.render(tex, node, { displayMode });
  else node.replaceChildren();
}

function actorProbe(entry) {
  const { object = entry, value = null } = entry;
  const position = object.getWorldPosition(new THREE.Vector3());
  const scale = object.getWorldScale(new THREE.Vector3());
  const worldRotation = object.getWorldQuaternion(new THREE.Quaternion());
  if (!worldRotation.toArray().every(Number.isFinite)) {
    worldRotation.identity();
    for (let parent = object; parent; parent = parent.parent) worldRotation.premultiply(parent.quaternion);
  }
  let visible = true;
  for (let parent = object; parent; parent = parent.parent) visible &&= parent.visible;
  return { pos: position.toArray(), scale: scale.toArray(),
    rotY: new THREE.Euler().setFromQuaternion(worldRotation, 'YXZ').y, visible, value };
}

function dimGroups(groups, factor, materials) {
  const weights = new Map();
  for (const [name, group] of Object.entries(groups)) {
    const weight = factor(name);
    group.traverse(object => {
      if (object.material) weights.set(object, Math.max(weights.get(object) ?? 0, weight));
    });
  }
  const originals = new Map();
  const updated = new Set();
  for (const [object, weight] of weights) {
    if (weight >= 1) continue;
    originals.set(object, object.material);
    const dim = material => {
      if (!materials.has(material)) materials.set(material, material.clone());
      const clone = materials.get(material);
      if (!updated.has(clone)) {
        if (material.uniforms?.alpha) {
          clone.uniforms = { ...material.uniforms, alpha: { value: material.uniforms.alpha.value * weight } };
        } else {
          clone.copy(material);
          clone.opacity *= weight;
        }
        clone.transparent = true;
        clone.depthWrite = false;
        updated.add(clone);
      }
      return clone;
    };
    object.material = Array.isArray(object.material) ? object.material.map(dim) : dim(object.material);
  }
  return () => { for (const [object, material] of originals) object.material = material; };
}

export function mountDimensifyBook(root, spec) {
  const { scenes, beats, params = [], transitionMs = 650, sceneTransitionMs = 360,
    stageOptions = {}, initialBeat = beats[0]?.id, initialTime = 0, labels = {} } = spec;
  const reader = root.querySelector('[data-d4-reader]');
  if (!reader || !scenes.length || !beats.length) throw new Error('Expected a reader, scenes and beats.');
  const slots = new Map(scenes.map(scene => [scene.id, { scene }]));
  let total = 0;
  const graph = beats.map((beat, index) => {
    const duration = beat.duration ?? 3;
    if (!beat.id || !slots.has(beat.scene) || !Number.isFinite(duration) || duration <= 0) {
      throw new Error(`Invalid beat: ${beat.id}`);
    }
    const entry = { ...beat, index, duration, start: total };
    total += duration;
    return entry;
  });
  const byBeat = new Map(graph.map(beat => [beat.id, beat]));
  if (slots.size !== scenes.length || byBeat.size !== beats.length || !byBeat.has(initialBeat)) {
    throw new Error('Expected unique scene and beat IDs and an existing initial beat.');
  }

  const events = new AbortController();
  const on = (target, type, handler, options) => target.addEventListener(type, handler, { ...options, signal: events.signal });
  const ui = { play: 'Play', pause: 'Pause', reverse: 'Reverse', timeline: 'Timeline', beats: 'Beats',
    theme: 'Dark mode', ghost: 'Ghost', resetView: 'Reset view', ...labels };
  const themeQuery = matchMedia('(prefers-color-scheme: dark)');
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const button = (label, handler) => {
    const node = element('button', '', label);
    node.type = 'button';
    if (handler) on(node, 'click', handler);
    return node;
  };
  const panel = element('aside', 'd4-stage');
  const header = element('div', 'd4-heading');
  const title = element('h2', 'd4-title');
  const ghostLabel = element('span', 'd4-ghost', ui.ghost);
  const themeButton = button(ui.theme, () => setTheme(root.dataset.theme !== 'dark'));
  header.append(title, ghostLabel, themeButton);
  const viewport = element('div', 'd4-viewport');
  const reset = button(ui.resetView, () => setCameraForBeat(true));
  reset.className = 'd4-reset';
  const formula = element('div', 'd4-formula');
  const transport = element('div', 'd4-transport');
  const playButton = button(ui.play, () => { if (playing) pause(); else startPlayback(); });
  const reverse = button(ui.reverse, () => { direction *= -1; startPlayback(); });
  const timeline = element('input', 'd4-timeline');
  Object.assign(timeline, { type: 'range', min: '0', max: String(total), step: 'any' });
  timeline.setAttribute('aria-label', ui.timeline);
  const meter = element('output', 'd4-position');
  transport.append(playButton, reverse, timeline, meter);
  const pills = element('nav', 'd4-beats');
  pills.setAttribute('aria-label', ui.beats);
  for (const beat of graph) {
    const pill = button(beat.short ?? beat.title ?? beat.id);
    pill.dataset.beat = beat.id;
    pills.append(pill);
  }
  panel.append(header, viewport, formula, transport, pills);
  viewport.append(reset);
  root.classList.add('cb', 'd4');
  root.append(panel);

  let active = byBeat.get(initialBeat), time = unit(initialTime), displayed;
  let cameraMove = null, sceneMove = null, transition = null, ghost = null, gesture = null;
  let dirty = true, playing = false, direction = 1, held = false, holdLeft = 0;
  let raf, last, manualTheme = false, probe, paintedBeat;
  const stage = createCoralStage(viewport, { ariaLabel: 'Interactive 3D stage', ...stageOptions,
    onOrbitStart: () => { cameraMove = null; stageOptions.onOrbitStart?.(); } });
  const home = cameraPose(stage);
  const dimMaterials = new Map();
  for (const slot of slots.values()) {
    slot.group = new THREE.Group();
    slot.group.name = slot.scene.id;
    stage.scene.add(slot.group);
    slot.group.visible = false;
    const sceneStage = { ...stage, scene: slot.group,
      arc: (curve, options) => stage.arc(curve, { parent: slot.group, ...options }),
      dropShadow: (parent = slot.group) => stage.dropShadow(parent) };
    slot.mechanism = slot.scene.build(sceneStage, slot.group);
    if (typeof slot.mechanism?.render !== 'function') throw new Error(`Scene ${slot.scene.id} needs render().`);
    const beatFor = new Map(Object.entries(slot.mechanism.picks ?? {}).map(([id, object]) => [object, id]));
    if (beatFor.size) stage.pick([...beatFor.keys()], { onSelect: object => {
      const id = beatFor.get(object);
      if (byBeat.get(id)?.scene === active.scene) activate(id, { reveal: true });
    }});
  }

  let values = Object.fromEntries(params.map(param => [param.key, param.value]));
  let target = values;
  const paramControls = new Map();
  const anchors = [...root.querySelectorAll('[data-beat]')];
  for (const anchor of anchors) {
    if (!byBeat.has(anchor.dataset.beat)) throw new Error(`Unknown data-beat: ${anchor.dataset.beat}`);
    if (!anchor.matches('button, a[href], input, select, textarea, summary')) {
      if (!anchor.matches('tr')) anchor.setAttribute('role', 'button');
      anchor.tabIndex = 0;
      on(anchor, 'keydown', event => {
        if (event.target !== anchor || !['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        anchor.click();
      });
    }
  }
  for (const node of root.querySelectorAll('[data-tex]')) math(node, node.dataset.tex, node.hasAttribute('data-display'));

  function setCameraForBeat(immediate = false) {
    const pose = { ...home, ...slots.get(active.scene).scene.camera, ...active.camera };
    cameraMove = immediate || motionQuery.matches || sceneTransitionMs <= 0 ? null
      : { from: cameraPose(stage), to: pose, start: performance.now() };
    if (!cameraMove) placeCamera(stage, pose, pose, 1);
    dirty = true;
  }

  function setDisplayed(slot) {
    if (displayed) displayed.group.visible = false;
    displayed = slot;
    displayed.group.visible = true;
  }

  function setPosition(beat, at, immediate = false) {
    const changed = beat !== active;
    active = beat;
    time = unit(at);
    const slot = slots.get(beat.scene);
    if (immediate || !displayed || motionQuery.matches || sceneTransitionMs <= 0) {
      setDisplayed(slot);
      sceneMove = null;
      viewport.style.opacity = '';
    } else if (displayed !== slot && sceneMove?.to !== slot) {
      sceneMove = { to: slot, start: performance.now(), opacity: Number(viewport.style.opacity || 1) };
    } else if (displayed === slot && sceneMove?.to !== slot) {
      sceneMove = null;
      viewport.style.opacity = '';
    }
    if (changed || immediate) setCameraForBeat(immediate);
    if (changed) { held = false; holdLeft = 0; }
    if (changed || !title.textContent) {
      title.textContent = beat.title ?? beat.id;
      for (const anchor of anchors) {
        if (anchor.dataset.beat === beat.id) anchor.setAttribute('aria-current', 'step');
        else anchor.removeAttribute('aria-current');
      }
    }
    dirty = true;
  }

  function pause() {
    playing = false;
    playButton.textContent = ui.play;
    holdLeft = 0;
  }

  function startPlayback() {
    if (direction === 1 && active.index === graph.length - 1 && time === 1) setPosition(graph[0], 0);
    if (direction === -1 && active.index === 0 && time === 0) setPosition(graph.at(-1), 1);
    reverse.setAttribute('aria-pressed', String(direction === -1));
    playButton.textContent = ui.pause;
    held = false;
    playing = true;
  }

  function activate(id, { time: at, reveal = false, immediate = false } = {}) {
    const beat = byBeat.get(id);
    if (!beat) throw new Error(`Unknown beat: ${id}`);
    pause();
    setPosition(beat, at ?? beat.at ?? 0, immediate);
    if (reveal) anchors.find(anchor => reader.contains(anchor) && anchor.dataset.beat === id)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (immediate) paint();
  }

  function seek(id, at) { activate(id, { time: at, immediate: true }); }

  function seekTimeline(seconds) {
    const beat = graph.find(beat => seconds < beat.start + beat.duration) ?? graph.at(-1);
    pause();
    setPosition(beat, (seconds - beat.start) / beat.duration);
  }

  function weight(key, value) {
    const finish = Number(Object.is(target[key], value));
    if (!transition) return finish;
    const start = transition.weights.get(key)?.get(value) ?? Number(Object.is(transition.from[key], value));
    return lerp(start, finish, transition.eased);
  }

  function advanceParams(now) {
    if (!transition) return;
    const duration = motionQuery.matches ? Math.min(260, transitionMs) : transitionMs;
    transition.progress = duration > 0 ? unit((now - transition.start) / duration) : 1;
    transition.eased = ease(transition.progress);
    const { from, eased, progress } = transition;
    values = progress === 1 ? target : spec.interpolate?.(from, target, eased) ?? Object.fromEntries(
      Object.entries(target).map(([key, value]) => [key, typeof value === 'number' && typeof from[key] === 'number'
        ? lerp(from[key], value, eased) : eased < .5 ? from[key] : value]));
    if (progress === 1) transition = null;
    dirty = true;
  }

  function clearGhost() {
    ghost?.overlay.dispose();
    ghost = null;
    dirty = true;
  }

  function captureGhost() {
    if (spec.autoGhost === false) return;
    clearGhost();
    const slot = slots.get(active.scene);
    if (displayed !== slot) return;
    const source = slot.mechanism.ghostSource ?? slot.group;
    const overlay = createGhostOverlay(stage, { source, wireframe: true });
    ghost = { scene: active.scene, overlay, params: { ...values } };
  }

  function setParams(patch, { beat } = {}) {
    const changes = Object.entries(patch);
    if (changes.some(([key, value]) => !paramControls.has(key) || typeof value !== typeof target[key] ||
        typeof value === 'number' && !Number.isFinite(value))) throw new Error('Invalid parameter patch.');
    if (changes.every(([key, value]) => Object.is(target[key], value))) return;
    if (beat && beat !== active.id) {
      const next = byBeat.get(beat);
      activate(beat, { time: next?.parameterAt, immediate: next?.scene !== active.scene });
    }
    if (displayed !== slots.get(active.scene)) setPosition(active, time, true);
    const now = performance.now();
    if (!gesture?.captured || ghost?.scene !== active.scene) {
      if (dirty) paint();
      captureGhost();
      if (gesture) gesture.captured = true;
    }
    const next = { ...target, ...patch };
    const weights = new Map();
    for (const [key, value] of Object.entries(next)) {
      if (typeof value === 'number') continue;
      const options = new Set([...(transition?.weights.get(key)?.keys() ?? []), values[key], target[key], value]);
      weights.set(key, new Map([...options].map(option => [option, weight(key, option)])));
    }
    target = next;
    transition = { from: values, start: now, progress: 0, eased: 0, weights };
    for (const [key, value] of changes) paramControls.get(key)(value);
    dirty = true;
  }

  for (const param of params) {
    const input = root.querySelector(`[data-param="${CSS.escape(param.key)}"]`);
    if (!input || paramControls.has(param.key)) throw new Error(`Expected one control for ${param.key}.`);
    if (!['string', 'number', 'boolean'].includes(typeof param.value) ||
        typeof param.value === 'number' && !Number.isFinite(param.value)) throw new Error(`Invalid value for ${param.key}.`);
    const output = root.querySelector(`[data-param-output="${CSS.escape(param.key)}"]`);
    const write = value => {
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
      if (output) output.textContent = param.format?.(value) ?? String(value);
    };
    paramControls.set(param.key, write);
    write(param.value);
    on(input, 'input', () => {
      const value = input.type === 'checkbox' ? input.checked
        : typeof param.value === 'number' ? Number(input.value) : input.value;
      if (input.value !== '' || typeof value !== 'number') setParams({ [param.key]: value }, { beat: param.beat });
    });
    on(input, 'pointerdown', event => {
      if (event.button === 0 && input.type === 'range') gesture = { id: event.pointerId, captured: false };
    });
  }

  function setTheme(dark, manual = true) {
    manualTheme ||= manual;
    root.dataset.theme = dark ? 'dark' : 'light';
    themeButton.setAttribute('aria-pressed', String(dark));
    stage.theme(dark);
    dirty = true;
  }

  function paint() {
    const slot = slots.get(active.scene);
    if (slot !== displayed) return;
    const focus = name => focusWeight(active, name);
    const frame = { beat: active, params: values, target, weight, focus,
      ghostParams: ghost?.scene === active.scene ? ghost.params : null,
      transition: transition && { from: transition.from, to: target, progress: transition.progress, eased: transition.eased } };
    const result = slot.mechanism.render(time, frame) ?? {};
    const ghostVisible = ghost?.scene === active.scene && ghost.overlay.group.children.length > 0;
    ghost?.overlay.update({ visible: Boolean(ghostVisible) });
    ghostLabel.hidden = !ghostVisible;
    drawScene(slot, active);
    const notes = [...(result.notes ?? [])];
    const hold = active.hold;
    if (hold && Math.abs(time - hold.at) <= (hold.window ?? .035)) {
      const note = typeof hold.note === 'function' ? hold.note(time, frame, result) : hold.note;
      if (note) notes.unshift(note);
    }
    stage.projectNotes(notes);
    math(formula, (typeof active.formula === 'function' ? active.formula(time, frame, result) : active.formula) ?? '');
    timeline.value = String(active.start + time * active.duration);
    timeline.setAttribute('aria-valuetext', `${title.textContent} · ${Math.round(time * 100)}%`);
    meter.textContent = `${Math.round(time * 100)}%`;
    const actors = Object.fromEntries(Object.entries(result.actors ?? {}).map(([name, actor]) => [name, actorProbe(actor)]));
    probe = { activeScene: active.scene, activeBeat: active.id, time, transitioning: Boolean(transition),
      sceneTransitioning: Boolean(sceneMove || cameraMove), ghostActive: Boolean(ghostVisible), actors,
      metrics: structuredClone(result.metrics ?? {}) };
    paintedBeat = active;
    dirty = false;
  }

  function focusWeight(beat, name) {
    return !beat.focus || [].concat(beat.focus).includes(name) ? 1 : unit(beat.dimOthers ?? .22);
  }

  function drawScene(slot, beat) {
    const restore = beat.focus ? dimGroups(slot.mechanism.groups ?? {}, name => focusWeight(beat, name), dimMaterials) : () => {};
    try { stage.render(); } finally { restore(); }
  }

  function tick(now) {
    const delta = Math.min(.08, (now - (last ?? now)) / 1000);
    last = now;
    if (playing && delta > 0) {
      if (holdLeft > 0) holdLeft -= delta;
      else {
        const next = time + direction * delta / active.duration;
        const hold = active.hold;
        if (!held && hold && (direction > 0 ? time < hold.at && next >= hold.at : time > hold.at && next <= hold.at)) {
          held = true;
          holdLeft = hold.seconds ?? .6;
          setPosition(active, hold.at);
        } else if (next >= 0 && next <= 1) setPosition(active, next);
        else {
          const beat = graph[active.index + direction];
          if (beat) setPosition(beat, direction > 0 ? 0 : 1);
          else { setPosition(active, next); pause(); }
        }
      }
    }
    advanceParams(now);
    if (sceneMove) {
      const fraction = unit((now - sceneMove.start) / sceneTransitionMs);
      if (fraction >= .5 && displayed !== sceneMove.to) setDisplayed(sceneMove.to);
      viewport.style.opacity = fraction < .5 ? sceneMove.opacity * (1 - ease(fraction * 2)) : ease(fraction * 2 - 1);
      if (fraction === 1) { sceneMove = null; viewport.style.opacity = ''; }
      dirty = true;
    }
    if (cameraMove) {
      const fraction = unit((now - cameraMove.start) / sceneTransitionMs);
      placeCamera(stage, cameraMove.from, cameraMove.to, ease(fraction));
      if (fraction === 1) cameraMove = null;
      dirty = true;
    }
    const moved = stage.stepCamera(now);
    if (sceneMove && displayed !== slots.get(active.scene)) {
      probe.sceneTransitioning = true;
      drawScene(displayed, paintedBeat);
      stage.projectNotes([]);
    } else if (dirty || moved) paint();
    raf = requestAnimationFrame(tick);
  }

  on(root, 'click', event => {
    const anchor = event.target.closest('[data-beat]');
    if (!anchor || !root.contains(anchor) || event.target.closest('[data-param]')) return;
    if (anchor.matches('a[href]')) event.preventDefault();
    activate(anchor.dataset.beat, { reveal: pills.contains(anchor) });
  });
  on(reader, 'pointerover', event => {
    const anchor = event.target.closest('[data-beat]');
    if (event.pointerType === 'mouse' && anchor && reader.contains(anchor) &&
        !anchor.contains(event.relatedTarget) && anchor.dataset.beat !== active.id) activate(anchor.dataset.beat);
  });
  on(timeline, 'input', () => seekTimeline(timeline.valueAsNumber));
  for (const event of ['pointerup', 'pointercancel']) on(window, event, e => {
    if (gesture?.id === e.pointerId) gesture = null;
  });
  on(themeQuery, 'change', () => { if (!manualTheme) setTheme(themeQuery.matches, false); });
  setTheme(themeQuery.matches, false);
  reverse.setAttribute('aria-pressed', 'false');
  setPosition(active, time, true);
  paint();
  const inspect = () => structuredClone(probe);
  const previousProbe = window.__dimensifyProbe;
  const previousBook = window.__dimensify;
  const book = { ready: true, activate, seek, pause, setParams, setTheme, clearGhost, inspect,
    dispose() {
      events.abort();
      cancelAnimationFrame(raf);
      clearGhost();
      dimMaterials.forEach(material => material.dispose());
      stage.dispose();
      panel.remove();
      root.classList.remove('cb', 'd4');
      if (window.__dimensify === book) window.__dimensify = previousBook;
      if (window.__dimensifyProbe === inspect) window.__dimensifyProbe = previousProbe;
    } };
  window.__dimensify = book;
  window.__dimensifyProbe = inspect;
  raf = requestAnimationFrame(tick);
  return book;
}

export function createActorStream(stage, opts = {}) {
  const { parent = stage.scene, actors = [], geometry = new THREE.BoxGeometry(.32, .32, .32) } = opts;
  const paints = new Map();
  const meshes = actors.map(actor => {
    const key = actor.paint ?? 'puck';
    if (!paints.has(key)) paints.set(key, stage.material(key));
    return stage.solid(parent, actor.geometry ?? geometry, paints.get(key));
  });
  const point = new THREE.Vector3(), tangent = new THREE.Vector3();
  function update(time, data) {
    return actors.map((actor, index) => {
      const { path } = actor;
      const frame = actor.frame?.(time, data) ?? { progress: time };
      const mesh = meshes[index];
      mesh.visible = frame.visible ?? true;
      const route = frame.path ?? path;
      const progress = unit(Math.min(frame.progress ?? time, frame.stopAt ?? actor.stopAt ?? 1));
      if (frame.position) mesh.position.copy(v3(frame.position));
      else if (route?.getPointAt) mesh.position.copy(route.getPointAt(progress, point));
      else if (route) mesh.position.copy(v3(route(progress, data)));
      else mesh.position.set(0, 0, 0);
      if (actor.align && route?.getTangentAt) mesh.quaternion.setFromUnitVectors(alongY, route.getTangentAt(progress, tangent));
      else mesh.quaternion.identity();
      mesh.scale.setScalar(frame.scale ?? 1);
      return { ...frame, progress };
    });
  }
  return { meshes, update };
}

function profileSolid(stage, { parent, paint, segments, depth, z, outlinePaint = stage.line }) {
  const geometry = new THREE.BufferGeometry();
  const stride = (segments + 1) * 6;
  const positions = new Float32Array(stride * 4 + 24);
  const edges = new Float32Array((segments * 4 + 8) * 6);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const indices = [];
  for (let face = 0; face < 4; face++) {
    for (let index = 0; index < segments; index++) {
      const start = (segments + 1) * face * 2 + index * 2;
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    }
  }
  const cap = (segments + 1) * 8;
  indices.push(cap, cap + 1, cap + 2, cap + 1, cap + 3, cap + 2,
    cap + 4, cap + 6, cap + 5, cap + 5, cap + 6, cap + 7);
  geometry.setIndex(indices);
  const mesh = stage.solid(parent, geometry, paint);
  mesh.children[0].visible = false;
  const outline = new THREE.BufferGeometry();
  outline.setAttribute('position', new THREE.BufferAttribute(edges, 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(outline, outlinePaint);
  mesh.add(lines);
  mesh.frustumCulled = lines.frustumCulled = false;

  function update(start, end, sample) {
    mesh.visible = end - start > 1e-5;
    if (!mesh.visible) return;
    let previous, edgeOffset = 0;
    function edge(first, second) {
      edges.set(first, edgeOffset);
      edges.set(second, edgeOffset + 3);
      edgeOffset += 6;
    }
    for (let index = 0; index <= segments; index++) {
      const input = lerp(start, end, index / segments);
      const { x = input, top, bottom = 0, halfDepth = depth / 2, center = z } = sample(input);
      const corners = [[x, top, center + halfDepth], [x, top, center - halfDepth],
        [x, bottom, center - halfDepth], [x, bottom, center + halfDepth]];
      const pairs = [[1, 0], [2, 1], [3, 2], [0, 3]];
      pairs.forEach(([first, second], face) => {
        positions.set(corners[first], face * stride + index * 6);
        positions.set(corners[second], face * stride + index * 6 + 3);
      });
      if (previous) corners.forEach((corner, side) => edge(previous[side], corner));
      if (index === 0 || index === segments) {
        const offset = stride * 4 + (index === 0 ? 0 : 12);
        [0, 1, 3, 2].forEach((corner, vertex) => positions.set(corners[corner], offset + vertex * 3));
        corners.forEach((corner, side) => edge(corner, corners[(side + 1) % 4]));
      }
      previous = corners;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    outline.attributes.position.needsUpdate = true;
  }
  return { mesh, update };
}

export function createMorphProfile(stage, opts) {
  const { parent = stage.scene, range, from, to = from, segments = 64, depth = 1, z = 0, paint = 'paper' } = opts;
  const profile = profileSolid(stage, { parent, paint: stage.material(paint), segments, depth, z });
  function update(amount, { start = range[0], end = range[1] } = {}) {
    const mix = unit(amount);
    profile.update(start, end, x => {
      const base = from(x), target = to(x);
      return {
        x: lerp(base.x ?? x, target.x ?? x, mix),
        top: lerp(base.top, target.top, mix),
        bottom: lerp(base.bottom ?? 0, target.bottom ?? 0, mix),
        halfDepth: lerp(base.halfDepth ?? depth / 2, target.halfDepth ?? depth / 2, mix),
        center: lerp(base.center ?? z, target.center ?? z, mix),
      };
    });
  }
  update(0);
  return { mesh: profile.mesh, update };
}

export function createSliceVolume(stage, opts) {
  const { parent = stage.scene, range, profile, depth = 1, z = 0, segments = 64,
    planeHeight = 2.6, planeDepth = depth + 1 } = opts;
  const discardOutline = stage.line.clone();
  discardOutline.depthWrite = false;
  const piece = (paint, outlinePaint) => profileSolid(stage, { parent, paint: stage.material(paint), segments, depth, z, outlinePaint });
  const whole = piece('paper'), discard = piece({ preset: 'muted', alpha: .55 }, discardOutline);
  discard.mesh.material.depthWrite = false;
  const survivor = piece('paper'), accent = piece('puck');
  const planePaint = stage.material({ preset: 'accent', alpha: .26 });
  planePaint.depthWrite = false;
  const cutPlane = stage.solid(parent, new THREE.BoxGeometry(.028, planeHeight, planeDepth), planePaint, stage.ghostEdge);
  function update({ extent = range[1], cut = range[0], descent = 0, split = false, shift = 0, scale = 1,
    lift = 0, highlightAt = Infinity, plane = true, reveal = 1, discardOpacity = .55, discardOffset = [0, 0, 0] } = {}) {
    const bottom = range[0], end = clamp(extent, bottom, range[1]);
    const boundary = clamp(cut, bottom, end), highlight = clamp(highlightAt, boundary, end);
    const base = x => ({ top: profile(x) * reveal });
    const raised = x => ({ x: x + shift, top: profile(x) * scale + lift, bottom: lift });
    whole.update(bottom, split ? bottom : end, base);
    discard.update(bottom, split ? boundary : bottom, base);
    discard.mesh.position.copy(v3(discardOffset));
    discard.mesh.material.uniforms.alpha.value = unit(discardOpacity);
    discardOutline.color.copy(stage.line.color);
    discardOutline.opacity = unit(discardOpacity);
    survivor.update(boundary, split ? highlight : boundary, raised);
    accent.update(highlight, split ? end : highlight, raised);
    cutPlane.position.set(cut, planeHeight * (1.5 - unit(descent)), z);
    cutPlane.visible = plane && descent > 0;
  }
  update();
  return { whole: whole.mesh, discard: discard.mesh, survivor: survivor.mesh, accent: accent.mesh, cutPlane, update };
}

export function createStageChain(stage, opts) {
  const { parent = stage.scene, stations, width = 1.65, depth = 1.25, floor = 0, layers = 1 } = opts;
  if (!stations.length) throw new Error('A stage chain needs a station.');
  const rig = new THREE.Group();
  parent.add(rig);
  const base = stage.material('paper'), rail = stage.material('muted');
  const hot = stage.material('accent');
  const paints = ['puck', 'accent', 'hazard'].map(name => stage.material(name));
  const unitBox = new THREE.BoxGeometry();
  const positions = stations.map(station => v3(station.position));
  const slots = stations.map((station, index) => {
    const position = positions[index];
    const group = new THREE.Group();
    group.position.set(position.x, position.y + floor, position.z);
    rig.add(group);
    const slab = stage.solid(group, unitBox, base);
    slab.scale.set(width, .23, depth);
    if (station.label != null) {
      const label = createTextPlate(station.label, { width: 1, height: .42 });
      label.position.set(0, .126, depth * .24);
      group.add(label);
    }
    const stack = Array.from({ length: layers }, (_, layer) => stage.solid(group, unitBox, paints[layer % paints.length]));
    const gate = stage.solid(group, unitBox, hot);
    gate.scale.set(.075, .5, depth);
    gate.position.set(width * .5, .37, 0);
    return { group, stack, gate };
  });
  for (let index = 1; index < positions.length; index++) {
    const from = positions[index - 1], to = positions[index];
    const conduit = stage.solid(rig, unitBox, rail);
    conduit.position.copy(from).lerp(to, .5).y += floor - .055;
    conduit.scale.set(from.distanceTo(to), .105, depth * .35);
    conduit.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).normalize());
  }
  function update(occupancy = [], gates = []) {
    slots.forEach(({ stack, gate }, index) => {
      const entry = occupancy[index] ?? 0;
      const values = Array.isArray(entry) ? entry : [entry];
      let y = .115;
      stack.forEach((mesh, layer) => {
        const height = Math.max(0, values[layer] ?? 0);
        mesh.visible = height > 1e-4;
        mesh.scale.set(width * .59, Math.max(height, 1e-4), depth * .48);
        mesh.position.set(0, y + height / 2, -.19 * depth);
        y += height;
      });
      gate.scale.y = .12 + unit(gates[index] ?? 0) * .76;
      gate.position.y = .115 + gate.scale.y / 2;
    });
  }
  function sample(progress) {
    const index = unit(progress) * (positions.length - 1);
    const before = Math.floor(index);
    return positions[before].clone().lerp(positions[Math.min(before + 1, positions.length - 1)], index - before);
  }
  update();
  return { group: rig, stations: slots, sample, update };
}

export function createVectorRig(stage, opts = {}) {
  const { parent = stage.scene, count = 1, radius = .04, paint = 'accent' } = opts;
  const material = stage.material(paint);
  const shaftGeometry = new THREE.CylinderGeometry(radius, radius, 1, 8);
  const tipGeometry = new THREE.ConeGeometry(radius * 2.5, 1, 8);
  const arrows = Array.from({ length: count }, () => {
    const group = new THREE.Group();
    parent.add(group);
    return { group, shaft: stage.solid(group, shaftGeometry, material), tip: stage.solid(group, tipGeometry, material) };
  });
  function update(vectors) {
    arrows.forEach(({ group, shaft, tip }, index) => {
      const vector = vectors[index];
      const direction = vector ? v3(vector.vector) : new THREE.Vector3();
      const length = direction.length();
      group.visible = length > 1e-5;
      group.position.copy(vector ? v3(vector.origin) : direction);
      if (group.visible) group.quaternion.setFromUnitVectors(alongY, direction.clone().normalize());
      else group.quaternion.identity();
      const head = Math.min(radius * 5, length * .5);
      shaft.scale.y = Math.max(length - head, 1e-5);
      shaft.position.y = (length - head) / 2;
      tip.scale.y = Math.max(head, 1e-5);
      tip.position.y = length - head / 2;
    });
  }
  update([]);
  return { arrows, update };
}

export function createGhostOverlay(stage, options = {}) {
  const { parent = stage.scene, geometry, source, wireframe = false, opacity = .22 } = options;
  const group = new THREE.Group();
  parent.add(group);
  const fill = stage.ghostFill.clone();
  const edge = stage.ghostEdge.clone();
  const dots = new THREE.PointsMaterial({ size: .06, transparent: true, opacity: edge.opacity, depthWrite: false });
  fill.opacity = opacity;
  edge.depthWrite = false;
  const geometries = new Set();
  const vertex = new THREE.Vector3(), instance = new THREE.Matrix4();

  function snapshot(input, matrix, object) {
    const frozen = input.clone();
    geometries.add(frozen);
    if (object?.isSkinnedMesh || object?.morphTargetInfluences?.length) {
      const positions = frozen.attributes.position;
      for (let index = 0; index < positions.count; index++) {
        object.getVertexPosition(index, vertex);
        positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
      }
      frozen.morphAttributes = {};
      frozen.computeBoundingSphere();
    }
    let copy;
    if (object?.isPoints) copy = new THREE.Points(frozen, dots);
    else if (object?.isLine) copy = new object.constructor(frozen, edge);
    else {
      copy = new THREE.Mesh(frozen, fill);
      const outline = wireframe ? new THREE.WireframeGeometry(frozen) : new THREE.EdgesGeometry(frozen);
      geometries.add(outline);
      copy.add(new THREE.LineSegments(outline, edge));
    }
    copy.matrix.copy(matrix);
    copy.matrixAutoUpdate = false;
    copy.renderOrder = 3;
    group.add(copy);
  }

  if (geometry) snapshot(geometry, new THREE.Matrix4());
  if (source) {
    parent.updateWorldMatrix(true, false);
    source.updateWorldMatrix(true, true);
    const inverse = parent.matrixWorld.clone().invert();
    source.traverseVisible(object => {
      if (!object.geometry || object === group || object.parent === group) return;
      if (object.isLine && object.parent?.isMesh && object.material === stage.line) return;
      if (object.material?.visible === false) return;
      const transform = inverse.clone().multiply(object.matrixWorld);
      if (object.isInstancedMesh) {
        for (let index = 0; index < object.count; index++) {
          object.getMatrixAt(index, instance);
          snapshot(object.geometry, transform.clone().multiply(instance));
        }
      } else snapshot(object.geometry, transform, object);
    });
  }

  function update({ visible = true, position, scale } = {}) {
    group.visible = visible;
    if (position) group.position.copy(v3(position));
    if (scale) group.scale.copy(v3(scale));
    syncColors();
  }

  function syncColors() {
    fill.color.copy(stage.ghostFill.color);
    edge.color.copy(stage.ghostEdge.color);
    dots.color.copy(edge.color);
  }

  function dispose() {
    group.removeFromParent();
    geometries.forEach(asset => asset.dispose());
    fill.dispose();
    edge.dispose();
    dots.dispose();
  }

  group.userData.theme = syncColors;
  update();
  return { group, update, dispose };
}

