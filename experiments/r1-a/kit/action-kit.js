import * as THREE from 'three';
import { createCoralStage, createTextPlate, ease, ramp } from '../../../kit/coral-book-4d.js';

export { createTextPlate, ease, ramp };

const { clamp, lerp } = THREE.MathUtils;
const unit = value => clamp(value, 0, 1);
const v3 = value => value.isVector3 ? value : new THREE.Vector3(...value);
const alongY = new THREE.Vector3(0, 1, 0);

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text, action) {
  const node = element('button', '', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function createSceneDeck(host, scenes, opts = {}) {
  const ids = new Set(scenes.map(scene => scene.id));
  if (!scenes.length || ids.size !== scenes.length) throw new Error('Scene IDs must be unique.');
  const panel = element('div', 'sd-viewport');
  const heading = element('h2', 'sd-heading');
  const phase = element('span', 'sd-phase');
  const selection = element('div', 'sd-scenes');
  selection.setAttribute('role', 'group');
  selection.setAttribute('aria-label', '场景');
  const head = element('div', 'sd-head');
  head.append(selection, heading);
  const camera = element('div', 'sd-cameras cb-cameras');
  camera.setAttribute('role', 'group');
  camera.setAttribute('aria-label', '视角');
  const cameraButtons = new Map(['等轴', '正视', '俯视', '复位'].map(name => [name, button(name, () => {
    preset = name === '复位' ? '等轴' : name;
    active.stage.view(name);
    syncButtons();
  })]));
  camera.append(...cameraButtons.values());
  panel.append(camera);

  const transport = element('div', 'sd-transport');
  const trackHead = element('div', 'sd-trackhead');
  const time = element('span', 'sd-time');
  const trackLabel = element('label', 'sd-tracklabel', '场景进度');
  const track = element('input', 'sd-timeline');
  Object.assign(track, { type: 'range', min: 0, max: 1, step: .001 });
  track.addEventListener('input', () => { setPlaying(false); seek(Number(track.value)); });
  trackLabel.append(track);
  trackHead.append(phase, time);
  const controls = element('div', 'sd-controls');
  const play = button('播放', () => setPlaying(!playing));
  play.className = 'sd-play';
  const speed = element('select', 'sd-speed');
  speed.setAttribute('aria-label', '播放速度');
  for (const value of [.5, 1, 1.5, 2]) speed.add(new Option(`${value}×`, value, false, value === 1));
  const ghostLabel = element('label', 'sd-ghost', 'Ghost 对照');
  const ghostInput = element('input', '');
  Object.assign(ghostInput, { type: 'checkbox', checked: opts.ghost ?? true });
  ghostInput.addEventListener('change', () => draw());
  ghostLabel.prepend(ghostInput);
  const jumps = element('div', 'sd-jumps');
  jumps.setAttribute('role', 'group');
  jumps.setAttribute('aria-label', '关键帧');
  const measures = element('dl', 'sd-measures');
  const caption = element('p', 'sd-caption');
  controls.append(play, speed, jumps, ghostLabel);
  transport.append(trackHead, trackLabel, controls);
  host.classList.add('sd-deck');
  host.replaceChildren(head, panel, measures, caption, transport);

  const slots = new Map(scenes.map(spec => {
    const mount = element('div', 'sd-stage');
    mount.inert = true;
    mount.setAttribute('aria-hidden', 'true');
    panel.insertBefore(mount, camera);
    const tab = button(spec.short ?? spec.title, () => {
      select(spec.id);
      const reader = opts.scrollRoot;
      if (!spec.section) return;
      if (reader && reader.scrollHeight > reader.clientHeight) {
        const padding = Number.parseFloat(getComputedStyle(reader).scrollPaddingBlockStart) || 0;
        const delta = spec.section.getBoundingClientRect().top - reader.getBoundingClientRect().top;
        reader.scrollTop += delta - padding;
      } else spec.section.scrollIntoView({ block: 'start' });
    });
    selection.append(tab);
    return [spec.id, { spec, mount, tab, time: unit(spec.initial ?? 0), data: { ...spec.data } }];
  }));

  let active, preset = '等轴', playing = false, last = 0, raf, readingRAF;
  let dark = opts.dark ?? false;

  function syncButtons() {
    for (const slot of slots.values()) {
      if (slot === active) slot.tab.setAttribute('aria-current', 'location');
      else slot.tab.removeAttribute('aria-current');
    }
    for (const [name, node] of cameraButtons) node.setAttribute('aria-pressed', String(name === preset));
  }

  function draw() {
    const { spec, stage, time: value, data, mechanism, outputs } = active;
    const frame = mechanism.update(value, { ghost: ghostInput.checked, data }) ?? {};
    if (phase.textContent !== (frame.phase ?? spec.title)) phase.textContent = frame.phase ?? spec.title;
    if (caption.textContent !== (frame.caption ?? '')) caption.textContent = frame.caption ?? '';
    for (const [key, { value }] of outputs) {
      const text = String(frame.readouts?.[key] ?? '—');
      if (value.textContent !== text) value.textContent = text;
    }
    stage.render();
    track.value = value;
    track.setAttribute('aria-valuetext', `${Math.round(value * 100)}%`);
    time.textContent = `t = ${value.toFixed(2)}`;
  }

  function seek(value) {
    active.time = unit(value);
    draw();
  }

  function setPlaying(value) {
    playing = value;
    last = 0;
    if (playing && active.time >= 1) seek(0);
    play.textContent = playing ? '暂停' : '播放';
  }

  function select(id) {
    const slot = slots.get(id);
    if (!slot || slot === active) return;
    if (active) {
      active.mount.inert = true;
      active.mount.setAttribute('aria-hidden', 'true');
      active.mount.classList.remove('is-active');
      active.mount.classList.toggle('sd-forward', scenes.indexOf(slot.spec) > scenes.indexOf(active.spec));
    }
    setPlaying(false);
    if (!slot.stage) {
      slot.stage = createCoralStage(slot.mount, {
        ...slot.spec.stage,
        onOrbitStart: () => { preset = null; syncButtons(); },
      });
      slot.mechanism = slot.spec.build(slot.stage);
      slot.stage.theme(dark);
      slot.outputs = new Map(Object.entries(slot.spec.readouts ?? {}).map(([key, name]) => [key, {
        term: element('dt', '', name), value: element('dd', ''),
      }]));
    }
    active = slot;
    heading.textContent = slot.spec.title;
    measures.replaceChildren(...Array.from(slot.outputs.values(), ({ term, value }) => {
      const row = element('div', 'sd-measure');
      row.append(term, value);
      return row;
    }));
    draw();
    if (preset) slot.stage.view(preset);
    const keyframes = slot.spec.keyframes ?? [];
    jumps.replaceChildren(...keyframes.map(({ at, label }) => button(label, () => { setPlaying(false); seek(at); })));
    slot.mount.inert = false;
    slot.mount.removeAttribute('aria-hidden');
    slot.mount.classList.remove('sd-forward');
    slot.mount.classList.add('is-active');
    syncButtons();
    opts.onSelect?.(id);
  }

  function tick(now) {
    const moving = active.stage.stepCamera(now);
    if (playing) {
      const elapsed = last ? Math.min(now - last, 80) : 0;
      last = now;
      seek(active.time + elapsed * Number(speed.value) / (1000 * (active.spec.duration ?? 10)));
      if (active.time === 1) setPlaying(false);
    } else if (moving) draw();
    raf = requestAnimationFrame(tick);
  }

  function follow() {
    cancelAnimationFrame(readingRAF);
    readingRAF = requestAnimationFrame(() => {
      const reader = opts.scrollRoot;
      const bounds = reader && reader.scrollHeight > reader.clientHeight ? reader.getBoundingClientRect() : null;
      const line = bounds ? bounds.top + Math.min(110, bounds.height * .24) : 120;
      let current = scenes[0];
      for (const spec of scenes) if (spec.section?.getBoundingClientRect().top <= line) current = spec;
      select(current.id);
    });
  }

  const scrollTargets = opts.scrollRoot ? [opts.scrollRoot, window] : [window];
  if (scenes.some(spec => spec.section)) {
    for (const target of scrollTargets) target.addEventListener('scroll', follow, { passive: true });
  }
  select(slots.has(opts.initial) ? opts.initial : scenes[0].id);
  raf = requestAnimationFrame(tick);

  return {
    select, seek, setPlaying,
    get current() { return { id: active.spec.id, time: active.time }; },
    setGhost(value) { ghostInput.checked = value; draw(); },
    setData(id, patch) {
      const slot = slots.get(id);
      Object.assign(slot.data, patch);
      if (slot === active) draw();
    },
    setTheme(value) {
      dark = value;
      for (const slot of slots.values()) slot.stage?.theme(value);
      draw();
    },
    destroy() {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(readingRAF);
      for (const target of scrollTargets) target.removeEventListener('scroll', follow);
      for (const slot of slots.values()) slot.stage?.dispose();
      host.replaceChildren();
    },
  };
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
      if (!mesh.visible) return frame;
      const route = frame.path ?? path;
      const progress = unit(Math.min(frame.progress ?? time, frame.stopAt ?? actor.stopAt ?? 1));
      if (frame.position) mesh.position.copy(v3(frame.position));
      else if (route.isCurve || route.getPointAt) mesh.position.copy(route.getPointAt(progress, point));
      else mesh.position.copy(v3(route(progress, data)));
      if (actor.align && route?.getTangentAt) mesh.quaternion.setFromUnitVectors(alongY, route.getTangentAt(progress, tangent));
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
    const label = createTextPlate(station.label ?? String(index + 1), { width: 1, height: .42 });
    label.position.set(0, .126, depth * .24);
    group.add(label);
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
      if (!group.visible) return;
      group.position.copy(v3(vector.origin));
      group.quaternion.setFromUnitVectors(alongY, direction.clone().normalize());
      const head = Math.min(radius * 5, length * .5);
      shaft.scale.y = length - head;
      shaft.position.y = (length - head) / 2;
      tip.scale.y = head;
      tip.position.y = length - head / 2;
    });
  }
  update([]);
  return { arrows, update };
}

export function createGhostOverlay(stage, opts) {
  const { parent = stage.scene, geometry, source, wireframe = false, opacity = .2 } = opts;
  const group = new THREE.Group();
  parent.add(group);
  const paint = stage.material({ preset: 'puck', alpha: opacity });
  paint.depthWrite = false;
  const add = geom => {
    const mesh = stage.solid(group, geom, paint, stage.ghostEdge);
    mesh.renderOrder = 3;
    if (wireframe) mesh.add(new THREE.LineSegments(new THREE.WireframeGeometry(geom), stage.ghostEdge));
    return mesh;
  };
  if (geometry) add(geometry);
  if (source) {
    source.updateWorldMatrix(true, true);
    const inverse = source.matrixWorld.clone().invert();
    source.traverse(mesh => {
      if (!mesh.isMesh) return;
      const copy = add(mesh.geometry);
      copy.matrix.multiplyMatrices(inverse, mesh.matrixWorld);
      copy.matrixAutoUpdate = false;
    });
  }
  function update({ visible = true, position, scale } = {}) {
    group.visible = visible;
    if (position) group.position.copy(v3(position));
    if (scale) group.scale.copy(v3(scale));
  }
  return { group, update };
}
