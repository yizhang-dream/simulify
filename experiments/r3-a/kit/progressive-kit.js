import * as THREE from 'three';
import { ease } from '../../../kit/coral-book-4d.js';
import { mountDimensifyBook } from '../../r2-unified/kit/dimensify-4d.js';

export function mountProgressiveBook(root, spec) {
  root.classList.add('progressive-book');
  return mountDimensifyBook(root, spec);
}

export function createProgressiveStage(stage, scene, layers) {
  const { steps, durationMs = 480, muted = .74 } = scene;
  const names = Object.keys(layers);
  const states = Object.fromEntries(names.map(name => [name, 0]));
  const introduced = new Set();
  const snapshots = new Map();
  for (const { id, add = [], focus = [], settle = [], hide = [] } of steps) {
    if (!id || snapshots.has(id)) throw new Error(`Invalid progressive step ID: ${id}`);
    for (const name of add) introduced.add(name);
    for (const name of names) if (states[name] === 2) states[name] = 1;
    for (const [list, state] of [[add, 2], [focus, 2], [settle, 1], [hide, 0]]) {
      for (const name of list) {
        if (!Object.hasOwn(states, name)) throw new Error(`Unknown layer: ${name}`);
        if (!introduced.has(name)) throw new Error(`Step ${id} must introduce ${name} with add`);
        states[name] = state;
      }
    }
    snapshots.set(id, { ...states });
  }

  const mutedPaint = stage.material({ preset: 'muted', light: { hatch: '#C8B9A9', ink: '#887C6C' },
    dark: { hatch: '#51483F', ink: '#3E3730' } });
  const { clamp, lerp } = THREE.MathUtils;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const entries = Object.entries(layers).map(([name, object]) => {
    if (!object.parent) stage.scene.add(object);
    const normalScale = object.scale.clone();
    const tints = [];
    object.traverse(part => {
      if (!part.material) return;
      const isolate = material => {
        const copy = material.clone();
        if (material.uniforms?.dpr) copy.uniforms.dpr = material.uniforms.dpr;
        const colors = ['cap', 'side', 'hatch', 'ink'].filter(key => material.uniforms?.[key]?.value?.isColor);
        const neutralInk = new THREE.Color();
        tints.push((amount, calm) => {
          for (const key of colors) {
            copy.uniforms[key].value.copy(material.uniforms[key].value).lerp(mutedPaint.uniforms[key].value, calm);
          }
          if (copy.color) {
            neutralInk.copy(mutedPaint.uniforms.side.value).lerp(mutedPaint.uniforms.ink.value, .35);
            copy.color.copy(material.color).lerp(neutralInk, calm);
          }
          const opacity = amount * (1 - calm * .15);
          if (copy.uniforms?.alpha) copy.uniforms.alpha.value = material.uniforms.alpha.value * opacity;
          else copy.opacity = material.opacity * opacity;
          const transparent = material.transparent || opacity < .999;
          if (copy.transparent !== transparent) {
            copy.transparent = transparent;
            copy.needsUpdate = true;
          }
          copy.depthWrite = material.depthWrite && amount >= .999;
        });
        return copy;
      };
      part.material = Array.isArray(part.material) ? part.material.map(isolate) : isolate(part.material);
    });
    object.visible = false;
    object.scale.setScalar(0);
    return { name, object, normalScale, tints, amount: 0, calm: 0 };
  });
  let active, from, start;

  function update(id, { immediate = false, now = performance.now() } = {}) {
    const snapshot = snapshots.get(id);
    if (!snapshot) throw new Error(`Unknown progressive step: ${id}`);
    if (active !== id) {
      start = active ? now : now - durationMs;
      active = id;
      from = entries.map(({ amount, calm }) => ({ amount, calm }));
    }
    const fraction = immediate || reducedMotion.matches || durationMs <= 0
      ? 1 : clamp((now - start) / durationMs, 0, 1);
    const eased = ease(fraction);
    for (const [index, entry] of entries.entries()) {
      const { name, object, normalScale, tints } = entry;
      const state = snapshot[name];
      entry.amount = lerp(from[index].amount, Number(state > 0), eased);
      entry.calm = lerp(from[index].calm, state === 1 ? muted : 0, eased);
      object.visible = entry.amount > .001;
      if (object.visible) {
        const spread = lerp(.94, 1, entry.amount);
        object.scale.set(normalScale.x * spread, normalScale.y * entry.amount, normalScale.z * spread);
        for (const tint of tints) tint(entry.amount, entry.calm);
      } else object.scale.setScalar(0);
    }
    if (fraction < 1) stage.markDirty();
    return { fraction, layers: { ...snapshot } };
  }

  return { update };
}

export function createExtrudedRibbon(stage, opts) {
  const { parent = stage.scene, range, lower = () => 0, upper, depth = .6,
    bevel = .025, segments = 64, paint = 'paper', position = [0, 0, 0] } = opts;
  const [start, end] = range;
  const shape = new THREE.Shape();
  const samples = Array.from({ length: segments + 1 }, (_, index) =>
    THREE.MathUtils.lerp(start, end, index / segments));
  shape.moveTo(start, lower(start));
  for (const x of samples.slice(1)) shape.lineTo(x, lower(x));
  for (const x of samples.reverse()) shape.lineTo(x, upper(x));
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  const mesh = stage.solid(parent, geometry, stage.material(paint));
  mesh.position.fromArray(position);
  return mesh;
}

export function createSteppedPrismStack(stage, opts) {
  const { parent = stage.scene, position = [0, 0, 0], width = 1, depth = .8, blocks } = opts;
  const group = new THREE.Group();
  group.position.fromArray(position);
  parent.add(group);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const meshes = blocks.map(({ paint = 'paper' }) => stage.solid(group, unit, stage.material(paint)));

  function update(layout = blocks) {
    let bottom = 0;
    for (const [index, entry] of layout.entries()) {
      const { height, x = 0, y = bottom, z = 0, width: span = width, depth: thickness = depth } = entry;
      const mesh = meshes[index];
      mesh.visible = height > .001;
      mesh.scale.set(span, Math.max(0, height), thickness);
      mesh.position.set(x, y + height / 2, z);
      bottom = y + height;
    }
  }

  update();
  return { group, meshes, update };
}

export function createConduitBlock(stage, opts) {
  const { parent = stage.scene, position = [0, 0, 0], count, spacing = 2.15, width = 1.65,
    depth = 1.5, paint = 'paper', tokenPaint = 'accent' } = opts;
  const group = new THREE.Group();
  group.position.fromArray(position);
  parent.add(group);
  const bench = stage.material('muted');
  const frame = stage.material(paint);
  const rail = stage.material('hazard');
  const token = stage.material(tokenPaint);
  const box = (span, height, thickness, material, x, y, z = 0) => {
    const mesh = stage.solid(group, new THREE.BoxGeometry(span, height, thickness), material);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const span = (count - 1) * spacing + width + .55;
  box(span, .22, depth + .46, bench, 0, .11);
  for (const z of [-.28, .28]) box(span - .17, .075, .12, rail, 0, .28, z);
  const stations = Array.from({ length: count }, (_, index) => {
    const x = (index - (count - 1) / 2) * spacing;
    box(width, .24, depth, frame, x, .36);
    for (const z of [-(depth - .22) / 2, (depth - .22) / 2]) {
      box(width, .24, .22, frame, x, .6, z);
    }
    return new THREE.Vector3(x, .48, 0);
  });
  const packet = stage.solid(group, new THREE.BoxGeometry(.56, .32, .58), token);
  function update(progress) {
    const at = THREE.MathUtils.clamp(progress, 0, 1) * (stations.length - 1);
    packet.position.copy(stations[Math.floor(at)]);
    packet.position.lerp(stations[Math.ceil(at)], at % 1);
    packet.position.y += .16 + .12 * Math.sin(Math.PI * (at % 1));
  }
  update(0);
  return { group, stations, packet, update };
}

export function limitNotes(notes, max = 3) {
  return notes.filter(({ text, pos, alpha = 1 }) => text && pos && alpha > .001)
    .sort((first, second) => (second.priority ?? 0) - (first.priority ?? 0))
    .slice(0, Math.min(3, Math.max(0, Math.trunc(max))));
}
