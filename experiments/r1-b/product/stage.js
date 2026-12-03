import * as THREE from 'three';
import { deviceCut, deviceMeans, deviceSurvival, exponential, repairCut, repairMean,
  repairConditional, repairDensity, repairLayers, repairPosterior, repairSurvival } from './model.js';

const samples = 64;
const chartEnd = 65;
const chartLeft = -3.65;
const scaleX = .116;
const scaleY = 2.58;
const height = value => value * scaleY;
const timeX = time => chartLeft + scaleX * time;
const zero = () => 0;
const layerPalette = [
  { preset: 'paper', light: { cap: '#F8D1BB', side: '#F5B49B' }, dark: { cap: '#8F5745', side: '#6D4539' } },
  { preset: 'puck', light: { cap: '#EE9078', side: '#D97B63' }, dark: { cap: '#B96A54', side: '#8C5244' } },
  { preset: 'accent', light: { cap: '#D85947', side: '#B94B3B' }, dark: { cap: '#E28169', side: '#A85747' } },
];

export function createProbabilityScene(stage, { createTextPlate, mix }) {
  const { scene, material, solid } = stage;
  const focus = new Map();
  const palettes = {
    paper: ['#6b5a4f', '#daceba'],
    red: ['#a53e2c', '#ffa68a'],
    ghost: ['#a74734', '#ffac8f'],
    graphite: ['#343630', '#e2d7bf'],
  };
  const pale = { preset: 'muted', light: { cap: '#E9DDD0', side: '#D6C2AE' } };
  const ghostPaint = { preset: 'puck', light: { cap: '#F8D2BC', side: '#EDA88E' }, dark: { cap: '#854A3D', side: '#694037' } };

  function group(name) {
    const node = new THREE.Group();
    scene.add(node);
    focus.set(name, node);
    return node;
  }

  function linePaint(kind, dashed = false) {
    const options = { color: palettes[kind][0], transparent: true, depthWrite: false };
    const paint = dashed ? new THREE.LineDashedMaterial({ ...options, dashSize: .13, gapSize: .080 })
      : new THREE.LineBasicMaterial(options);
    paint.userData.theme = dark => paint.color.set(palettes[kind][Number(dark)]);
    return paint;
  }

  function finishLine(node) {
    node.userData.theme = dark => node.material.userData.theme(dark);
    node.frustumCulled = false;
    return node;
  }

  function axisLine(parent, first, second, palette = 'paper') {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...first), new THREE.Vector3(...second)]);
    const node = finishLine(new THREE.Line(geometry, linePaint(palette)));
    parent.add(node);
    return node;
  }

  function plate(parent, text, width, position, options = {}) {
    const label = createTextPlate(text, { width, height: .37, ...options });
    label.position.set(...position);
    parent.add(label);
    return label;
  }

  function box(parent, palette = 'paper', edge = 'paper') {
    const paint = material(palette);
    const outline = linePaint(edge);
    const body = solid(parent, new THREE.BoxGeometry(), paint, outline);
    body.userData.theme = dark => outline.userData.theme(dark);
    return (position, dimensions, alpha = 1) => {
      body.visible = alpha > .005;
      body.position.set(...position);
      body.scale.set(...dimensions);
      paint.uniforms.alpha.value = alpha;
      paint.depthWrite = alpha > .97;
      outline.opacity = Math.min(.85, alpha * 1.5);
    };
  }

  function ribbon(parent, palette, { edge = 'red', dashed = false } = {}) {
    const geometry = new THREE.BufferGeometry();
    const vertices = new THREE.BufferAttribute(new Float32Array((samples + 1) * 12), 3);
    const points = new THREE.BufferAttribute(new Float32Array((samples + 1) * 3), 3);
    const indices = [];
    for (let sample = 0; sample < samples; sample++) {
      const first = sample * 4;
      for (const [left, right] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
        indices.push(first + left, first + right, first + left + 4, first + right, first + right + 4, first + left + 4);
      }
    }
    geometry.setAttribute('position', vertices);
    geometry.setIndex(indices);
    const paint = material(palette);
    paint.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.frustumCulled = false;
    const outline = finishLine(new THREE.Line(new THREE.BufferGeometry().setAttribute('position', points), linePaint(edge, dashed)));
    outline.renderOrder = dashed ? 4 : 2;
    parent.add(mesh, outline);
    return ({ start = 0, end = chartEnd, visualStart = start, low = zero, high,
      z = 0, depth = .30, alpha = 1, lineAlpha = alpha }) => {
      mesh.visible = alpha > .004 && end - start > .002;
      outline.visible = lineAlpha > .004 && end - start > .002;
      if (!mesh.visible && !outline.visible) return;
      for (let sample = 0; sample <= samples; sample++) {
        const t = mix(start, end, sample / samples);
        const x = timeX(visualStart + t - start);
        const bottom = height(low(t)), top = height(high(t));
        const row = sample * 4;
        vertices.setXYZ(row, x, bottom, z + depth / 2);
        vertices.setXYZ(row + 1, x, top, z + depth / 2);
        vertices.setXYZ(row + 2, x, top, z - depth / 2);
        vertices.setXYZ(row + 3, x, bottom, z - depth / 2);
        points.setXYZ(sample, x, top + .015, z + depth / 2 + .005);
      }
      vertices.needsUpdate = points.needsUpdate = true;
      geometry.computeVertexNormals();
      paint.uniforms.alpha.value = alpha;
      paint.depthWrite = alpha > .97;
      outline.material.opacity = lineAlpha;
      if (dashed) outline.computeLineDistances();
    };
  }

  const floor = new THREE.Group();
  scene.add(floor);
  box(floor, pale)([.05, -.17, .04], [8.18, .30, 2.95]);
  axisLine(floor, [timeX(0), .008, 1.21], [timeX(65), .008, 1.21], 'graphite');
  const absolute = new THREE.Group(), residual = new THREE.Group();
  floor.add(absolute, residual);
  for (const parent of [absolute, residual]) {
    for (let time = 0; time <= 60; time += 10) {
      const x = timeX(time);
      axisLine(parent, [x, .010, 1.14], [x, .010, 1.27], 'graphite');
      plate(parent, String(time + (parent === residual ? 20 : 0)), .68, [x, .014, 1.43]);
    }
  }
  const hour = plate(floor, 'h', .47, [3.74, .015, 1.43]);
  const minute = plate(floor, 'min', .78, [3.78, .015, 1.43]);

  const race = group('race'), series = group('series');
  const first = ribbon(race, pale, { edge: 'graphite' });
  const second = ribbon(race, layerPalette[0], { edge: 'paper' });
  const combined = ribbon(series, layerPalette[2]);

  const cut = group('cut'), ghost = group('ghost');
  const cutHead = ribbon(cut, pale, { edge: 'graphite' });
  const cutTail = ribbon(cut, layerPalette[2]);
  const original = ribbon(ghost, ghostPaint, { edge: 'ghost', dashed: true });
  const cutBlade = box(cut, 'accent', 'red');

  const tail = group('tail');
  const tailBody = ribbon(tail, layerPalette[0], { edge: 'paper' });
  const tailSelected = ribbon(tail, layerPalette[2]);
  const tailDensity = ribbon(tail, layerPalette[1]);
  const tailMarker = box(tail, 'accent', 'red');
  const oldMarker = box(ghost, ghostPaint, 'ghost');
  const oldTail = ribbon(ghost, ghostPaint, { edge: 'ghost', dashed: true });

  const layers = group('layers'), posterior = group('posterior');
  const layerBands = layerPalette.map(paint => ribbon(layers, paint));
  const remaining = layerPalette.map(paint => ribbon(posterior, paint));
  const posteriorBlocks = layerPalette.map(paint => box(posterior, paint, 'red'));
  const repairBlade = box(posterior, 'accent', 'red');

  const compare = group('compare');
  const compareBack = ribbon(compare, layerPalette[0], { edge: 'paper' });
  const compareTail = ribbon(compare, layerPalette[2]);
  const actualDensity = ribbon(compare, layerPalette[1]);
  const naive = ribbon(ghost, ghostPaint, { edge: 'ghost', dashed: true });
  const oldRepair = ribbon(ghost, ghostPaint, { edge: 'ghost', dashed: true });
  const compareMarker = box(compare, 'accent', 'red');
  const massLeft = box(compare, pale, 'paper');
  const massRight = box(compare, layerPalette[2], 'red');

  function stacked(bands, amounts, start = 0, context = 1) {
    const lower = (time, band) => repairLayers(time).slice(0, band)
      .reduce((sum, value, index) => sum + value * amounts[index], 0);
    bands.forEach((draw, band) => draw({ start, depth: .93, z: -.12,
      low: time => lower(time, band), high: time => lower(time, band + 1),
      alpha: amounts[band] > .002 ? .98 * context : 0 }));
  }

  const note = (time, probability, z, text, alpha = 1) => ({ pos: [timeX(time), height(probability), z], text, alpha });

  function draw(payload, frame) {
    const { mode } = payload;
    for (const node of focus.values()) node.visible = false;
    absolute.visible = !['tail', 'compare'].includes(mode);
    residual.visible = !absolute.visible;
    hour.visible = ['race', 'cut', 'tail'].includes(mode);
    minute.visible = !hour.visible;
    const show = name => { focus.get(name).visible = true; return frame.focus(name); };
    const notes = [];

    if (mode === 'race' || mode === 'cut') {
      const context = show('race');
      const reveal = mode === 'race' ? payload.reveal : 1;
      const converge = mode === 'race' ? payload.convergence : 1;
      const reach = 5 + (chartEnd - 5) * reveal;
      const front = mix(1.05, .68, converge), back = mix(-1.12, -.72, converge);
      const opacity = context * mix(.90, .69, converge);
      first({ end: reach, high: time => exponential(time, deviceMeans[0]), z: front, alpha: opacity });
      second({ end: reach, high: time => exponential(time, deviceMeans[1]), z: back, alpha: opacity });
      if (mode === 'race') {
        const strength = show('series') * payload.combine;
        combined({ end: reach, high: deviceSurvival, depth: .42, alpha: strength });
        notes.push(note(10, .86, front, '元件 1 · 1/40 h⁻¹', reveal),
          note(28, .75, back, '元件 2 · 1/60 h⁻¹', reveal),
          note(37, .36, .16, '同时存活 · 1/24 h⁻¹', payload.combine));
      } else {
        const strength = show('cut');
        show('ghost');
        const { cut: stroke, remove, shift, scale } = payload;
        const plane = timeX(deviceCut);
        cutBlade([plane, mix(2.8, 1.15, stroke), 0], [.07, 2.3, 1.30], strength * (.52 - .37 * shift) * stroke);
        cutHead({ end: deviceCut, high: deviceSurvival, alpha: strength * (.78 - .67 * remove) });
        const origin = deviceCut * (1 - shift);
        const gain = mix(1, 1 / deviceSurvival(deviceCut), scale);
        cutTail({ start: deviceCut, end: chartEnd + deviceCut, visualStart: origin,
          high: time => deviceSurvival(time) * gain, depth: .58, alpha: .97 });
        original({ end: chartEnd, high: deviceSurvival, z: .055, depth: .66, alpha: .18 * shift, lineAlpha: shift });
        oldMarker([0, 0, 0], [1, 1, 1], 0);
        oldTail({ high: zero, alpha: 0 });
        naive({ high: zero, alpha: 0 });
        oldRepair({ high: zero, alpha: 0 });
        notes.push(note(deviceCut, .48, .52, 't = 20 h', stroke * (1 - shift)));
      }
    }

    if (mode === 'layers' || mode === 'posterior') {
      const context = show('layers');
      stacked(layerBands, payload.unfolds ?? [1, 1, 1], 0, context);
      if (mode === 'layers') {
        notes.push(note(7, .42, .45, '1 · 完成 0 次', payload.unfolds[0]),
          note(21, .48, .45, 't/10 · 完成 1 次', payload.unfolds[1]),
          note(34, .44, .45, 't²/200 · 完成 2 次', payload.unfolds[2]));
      } else {
        const strength = show('posterior');
        const cutAt = repairCut * payload.cut;
        stacked(remaining, [1, 1, 1], cutAt, strength);
        repairBlade([timeX(cutAt), 1.20, -.12], [.055, 2.40, 1.38], .45 * payload.cut);
        let offset = 0;
        posteriorBlocks.forEach((update, index) => {
          const amount = height(repairPosterior[index]) * payload.isolate;
          update([timeX(repairCut), offset + amount / 2, .87], [.41, Math.max(.001, amount), .62], payload.isolate);
          offset += amount;
        });
        notes.push(note(repairCut, .10, 1.21, 't = 20 min', payload.cut));
      }
    }

    if (mode === 'tail' || mode === 'compare') {
      const isRepair = mode === 'compare';
      const strength = show(mode), oldStrength = show('ghost');
      const survival = isRepair ? repairConditional : deviceSurvival;
      const { extra, old, sweep, changing } = payload;
      const boundary = extra * sweep;
      const oldBoundary = old === undefined ? boundary : old * sweep;
      const value = survival(boundary);
      const marker = isRepair ? compareMarker : tailMarker;
      const front = isRepair ? compareTail : tailSelected;
      const back = isRepair ? compareBack : tailBody;
      const density = isRepair ? actualDensity : tailDensity;
      marker([timeX(boundary), 1.11, -.09], [.06, 2.23, 1.19], (.32 + .15 * Number(changing)) * strength);
      back({ end: boundary, high: survival, z: -.15, depth: .65, alpha: .58 * strength });
      front({ start: boundary, high: survival, z: -.15, depth: .65, alpha: .98 * strength });
      density({ start: boundary, high: time => isRepair ? repairDensity(repairCut + time) / repairSurvival(repairCut) * 9
        : deviceSurvival(time) * .34, z: .68, depth: .30, alpha: .69 * strength });
      original({ high: zero, alpha: 0 });
      const oldRibbon = isRepair ? oldRepair : oldTail;
      (isRepair ? oldTail : oldRepair)({ high: zero, alpha: 0 });
      oldRibbon({ start: oldBoundary, high: survival, z: .28, depth: .34, alpha: old === undefined ? 0 : .20 * oldStrength,
        lineAlpha: old === undefined ? 0 : .73 * oldStrength });
      oldMarker([timeX(oldBoundary), 1.02, .67], [.045, 2.04, .22], old === undefined ? 0 : .46 * oldStrength);
      if (isRepair) {
        naive({ high: time => exponential(time, repairMean), z: .43, depth: .32, alpha: .12, lineAlpha: .97 });
        const startLength = Math.max(.004, boundary * scaleX);
        const endLength = Math.max(.004, (chartEnd - boundary) * scaleX);
        massLeft([timeX(boundary / 2), .12 * (1 - value), 1.02], [startLength, Math.max(.005, .24 * (1 - value)), .33], sweep);
        massRight([timeX((boundary + chartEnd) / 2), .12 * value, 1.02], [endLength, .24 * value, .33], sweep);
        const endpoint = Math.round(repairCut + boundary);
        notes.push(note(38, .29, .58, `单阶段 Ghost ${payload.baseline.toFixed(4)}`, sweep),
          note(boundary / 2, .14, 1.13, `${repairCut}–${endpoint} min · ${((1 - value) * 100).toFixed(2)}%`, sweep),
          note(49, .19, -.19, `${endpoint} min 后 · ${(value * 100).toFixed(2)}%`, sweep));
      } else {
        naive({ high: zero, alpha: 0 });
        notes.push(note(boundary + 9, value * .91, -.19, `右尾 ${value.toFixed(4)}`, sweep));
      }
      payload.inspect = { boundary, oldBoundary, markerX: timeX(boundary), value, oldVisible: old !== undefined };
    }

    payload.notes = notes;
    payload.inspect ??= { mode };
  }

  return { draw };
}
