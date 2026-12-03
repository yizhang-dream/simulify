import * as THREE from 'three';
import { createActorStream, createGhostOverlay, createStageChain, createVectorRig } from '../kit/dimensify-4d.js';
import { blend, diffraction, doubleSlitFrame, interference, phasors, polarizationFrame, progress, slitFrame } from './model.js';

const box = new THREE.BoxGeometry();
const sphere = new THREE.SphereGeometry(1, 12, 8);
const ring = new THREE.TorusGeometry(1, .15, 6, 18);
const vertical = new THREE.Vector3(0, 1, 0);
const coral = ['#e05a47', '#ff9983'];
const ink = ['#1c1b19', '#eee6d9'];
const inkMuted = ['#79716a', '#b8a998'];
const vector = point => new THREE.Vector3(...point);

function group(parent) {
  const node = new THREE.Group();
  parent.add(node);
  return node;
}

function solid(stage, parent, geometry, paint, position, scale) {
  const mesh = stage.solid(parent, geometry, paint);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}

function colorMaterial(Type, palette, options = {}) {
  const material = new Type({ color: palette[0], ...options });
  material.userData.changePalette = dark => material.color.set(palette[Number(dark)]);
  return material;
}

function line(parent, count, palette, options = {}) {
  const { dashed = false, opacity = 1 } = options;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(count * 3, 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const material = colorMaterial(THREE.LineBasicMaterial, palette, { transparent: opacity < 1, opacity });
  const object = dashed ? new THREE.LineSegments(geometry, material) : new THREE.Line(geometry, material);
  object.frustumCulled = false;
  object.userData.theme = material.userData.changePalette;
  parent.add(object);
  function update(sample) {
    for (let index = 0; index < count; index++) positions.setXYZ(index, ...sample(index / (count - 1), index));
    positions.needsUpdate = true;
  }
  return { object, update };
}

function segment(parent, from, to, palette = inkMuted, opacity = 1) {
  const path = line(parent, 2, palette, { opacity });
  path.update((_, index) => index ? to : from);
  return path.object;
}

function screen(stage, parent, center, halfWidth, floor, height, depth) {
  const paper = stage.material('paper');
  const axisLeft = center - halfWidth;
  const axisRight = center + halfWidth;
  solid(stage, parent, box, paper, [center, floor + height / 2, depth - .09], [halfWidth * 2 + .32, height + .29, .13]);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 2 + .27, height + .24),
    colorMaterial(THREE.MeshBasicMaterial, ['#faf6ee', '#302c28']));
  face.material.side = THREE.DoubleSide;
  face.userData.theme = face.material.userData.changePalette;
  face.position.set(center, floor + height / 2, depth - .021);
  parent.add(face);
  for (const fraction of [0, .25, .5, .75, 1]) {
    const position = floor + fraction * height;
    segment(parent, [axisLeft, position, depth], [axisRight, position, depth], inkMuted, fraction ? .35 : .9);
  }
  segment(parent, [center, floor, depth], [center, floor + height, depth], inkMuted, .65);
}

function plot(parent, range, place, opacity, outlineParent = parent) {
  const count = 481;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(count * 6, 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const indices = [];
  for (let index = 0; index < count - 1; index++) {
    const bottom = 2 * index;
    indices.push(bottom, bottom + 2, bottom + 1, bottom + 1, bottom + 2, bottom + 3);
  }
  geometry.setAttribute('position', positions);
  geometry.setIndex(indices);
  const material = colorMaterial(THREE.MeshBasicMaterial, coral, {
    transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
  });
  const area = new THREE.Mesh(geometry, material);
  area.frustumCulled = false;
  area.userData.theme = material.userData.changePalette;
  parent.add(area);
  const outline = line(outlineParent, count, coral);

  function update(sample) {
    outline.update((fraction, index) => {
      const coordinate = blend(range[0], range[1], fraction);
      const top = place(coordinate, sample(coordinate));
      positions.setXYZ(2 * index, ...place(coordinate, 0));
      positions.setXYZ(2 * index + 1, ...top);
      return top;
    });
    positions.needsUpdate = true;
  }
  return { update };
}

function sightRay(path, from, target) {
  path.update(fraction => from.map((value, index) => blend(value, target[index], fraction)));
}

function marker(stage, parent, paint, size, geometry = sphere) {
  return solid(stage, parent, geometry, paint, [0, 0, 0], [size, size, size]);
}

export function buildSingleSlit(stage, scene) {
  const paper = stage.material('paper');
  const muted = stage.material('muted');
  const accent = stage.material('accent');
  const sourceX = -2.64, slitZ = .75, beamY = .64;
  const center = 1.52, halfWidth = 2.66, sineRange = .68, floor = .4, height = 1.85, screenZ = -1.34;
  const position = (sine, intensity, depth = screenZ + .045) => [center + halfWidth * sine / sineRange, floor + height * intensity, depth];

  const aperture = group(scene);
  solid(stage, aperture, box, paper, [sourceX, -.24, 1.05], [3.4, .24, 3.0]);
  const panels = [-1, 1].map(() => solid(stage, aperture, box, muted, [sourceX, beamY, slitZ], [1, 1.38, .17]));
  const wavefront = group(aperture);
  const wavePaint = stage.material({ preset: 'accent', alpha: .26 });
  for (const offset of [0, .27, .54]) {
    solid(stage, wavefront, box, wavePaint, [sourceX, beamY, offset], [2.52, .92, .023]);
  }
  const rays = Array.from({ length: 9 }, () => line(aperture, 2, coral, { opacity: .67 }));
  const wavelets = Array.from({ length: 5 }, () => line(aperture, 27, coral, { opacity: .52 }));
  const phaseGuides = Array.from({ length: rays.length }, () => line(aperture, 2, inkMuted, { opacity: .55 }));
  const points = rays.map(() => marker(stage, aperture, accent, .044));
  const normal = line(aperture, 38, inkMuted, { dashed: true, opacity: .66 });
  normal.update(fraction => [sourceX, beamY, blend(slitZ, -1.34, fraction)]);
  const detector = marker(stage, aperture, accent, .09);

  screen(stage, scene, center, halfWidth, floor, height, screenZ);
  const ghostSource = group(scene);
  const intensity = plot(scene, [-sineRange, sineRange], position, .28, ghostSource);
  const centralBand = new THREE.Mesh(box, colorMaterial(THREE.MeshBasicMaterial, coral, { transparent: true, opacity: .24 }));
  centralBand.userData.theme = centralBand.material.userData.changePalette;
  centralBand.position.set(center, floor - .08, screenZ + .07);
  ghostSource.add(centralBand);
  const sample = marker(stage, scene, accent, .076);
  const trace = line(scene, 100, ink);
  const zeros = [-1, 1].map(() => marker(stage, ghostSource, accent, .072, ring));

  const phasorOrigin = [0, .46, 2.46];
  const phasorCount = 16, phasorLength = 3.3;
  const phasorTray = solid(stage, scene, box, paper, [1.64, .34, 2.53], [4.1, .15, 2.08]);
  segment(scene, [-.29, .43, 2.46], [3.56, .43, 2.46], inkMuted, .5);
  segment(scene, [0, .43, 1.61], [0, .43, 3.46], inkMuted, .5);
  const chain = createVectorRig(stage, { count: phasorCount, radius: .018 });
  const resultant = createVectorRig(stage, { radius: .026, paint: 'hazard' });
  const phasorTail = marker(stage, scene, muted, .076);
  const phasorHead = marker(stage, scene, accent, .061);
  phasorTail.position.set(...phasorOrigin);
  const world = ([real, imaginary]) => [phasorOrigin[0] + real, phasorOrigin[1], phasorOrigin[2] - imaginary];

  return {
    ghostSource,
    picks: { wavelets: panels[0], 'phasor-curl': phasorTray, 'slit-check': centralBand },
    render(time, frame) {
      const width = frame.params.width;
      const { firstMinimum, sine, beta, field, intensity: sampleIntensity } = slitFrame(frame.beat.id, time, width);
      const gap = .99 * width;
      const panelWidth = (3.12 - gap) / 2;
      panels.forEach((panel, index) => {
        panel.scale.x = panelWidth;
        panel.position.x = sourceX + (index ? 1 : -1) * (gap + panelWidth) / 2;
      });
      const traveling = frame.beat.id === 'wavelets';
      wavefront.position.z = traveling ? blend(2.18, .83, time) : 1.03;
      const passed = progress(time, .5, 1);
      for (const [index, wavelet] of wavelets.entries()) {
        wavelet.object.visible = traveling && passed > 0;
        const x = sourceX + (index / (wavelets.length - 1) - .5) * gap * .93;
        const radius = .16 + .66 * passed;
        wavelet.update(fraction => {
          const direction = Math.PI * (fraction - .5) * .80;
          return [x + radius * Math.sin(direction), beamY, slitZ - radius * Math.cos(direction)];
        });
      }
      const angle = Math.asin(sine);
      const intercept = [sourceX + 2.15 * Math.tan(angle), beamY, -1.40];
      detector.position.set(...intercept);
      rays.forEach((path, index) => {
        const across = (index / (rays.length - 1) - .5) * gap * .93;
        const launch = [sourceX + across, beamY, slitZ - .1];
        points[index].position.set(...launch);
        const length = traveling ? blend(.30, 1, progress(time, .14, .85)) : 1;
        const arrival = [intercept[0] + across * .5, beamY, intercept[2]];
        sightRay(path, launch, launch.map((value, axis) => blend(value, arrival[axis], length)));
        const phaseOffset = (index / (rays.length - 1) - .5) * width * sine;
        sightRay(phaseGuides[index], arrival, [arrival[0] + phaseOffset * Math.sin(angle), beamY, arrival[2] - phaseOffset * Math.cos(angle)]);
        phaseGuides[index].object.visible = beta > .05;
      });
      intensity.update(value => diffraction(value / firstMinimum));
      trace.update(fraction => position(fraction * sine, diffraction(fraction * sine / firstMinimum), screenZ + .064));
      sample.position.set(...position(sine, sampleIntensity, screenZ + .12));
      centralBand.scale.set(halfWidth * 2 * firstMinimum / sineRange, .095, .027);
      zeros.forEach((zero, index) => zero.position.set(...position((index ? 1 : -1) * firstMinimum, 0)));

      const vertices = phasors(beta, phasorCount, phasorLength).map(world);
      chain.update(vertices.slice(0, -1).map((origin, index) => ({
        origin, vector: vertices[index + 1].map((value, axis) => value - origin[axis]),
      })));
      phasorHead.position.set(...vertices.at(-1));
      resultant.update([{ origin: [0, .49, 2.41], vector: [phasorLength * field, 0, 0] }]);

      return {
        actors: { wavefront, sample, phasorTail, phasorHead, centralBand },
        metrics: { beta, sampleIntensity, centralSineWidth: 2 * firstMinimum, theta: angle },
        notes: [
          { pos: [sourceX, 1.62, .9], text: '平面波 → 狭缝 a' },
          { pos: [intercept[0], beamY + .5, intercept[2]], text: `θ = ${(angle * 180 / Math.PI).toFixed(1)}°` },
          { pos: [center, floor + height + .36, screenZ], text: '观察屏 · I / Iₘₐₓ' },
          { pos: [center + halfWidth - .4, floor - .12, screenZ], text: 'sin θ' },
          { pos: [1.65, .41, 3.89], text: beta >= Math.PI ? '相量首尾闭合 · E = 0' : '相量链 · 深色箭头为合场 E' },
        ],
      };
    },
  };
}

export function buildDoubleSlit(stage, scene) {
  const paper = stage.material('paper'), muted = stage.material('muted'), accent = stage.material('accent');
  const extent = 2.23, floor = .37, height = 1.9, halfWidth = 4.05, frontZ = .29, backZ = -1.58;
  const position = (coordinate, intensity, depth = frontZ) => [halfWidth * coordinate / extent, floor + height * intensity, depth];
  screen(stage, scene, 0, halfWidth, floor, height, backZ - .035);
  for (const depth of [frontZ, backZ]) {
    solid(stage, scene, box, paper, [0, floor - .11, depth], [8.46, .18, .42]);
    segment(scene, position(-extent, 0, depth + .033), position(extent, 0, depth + .033));
  }
  const fast = plot(scene, [-extent, extent], (coordinate, intensity) => position(coordinate, intensity, backZ + .045), .16);
  const ghostSource = group(scene);
  const product = plot(scene, [-extent, extent], position, .39, ghostSource);
  const envelope = line(scene, 162, ink, { dashed: true, opacity: .88 });
  envelope.update(fraction => {
    const coordinate = blend(-extent, extent, fraction);
    return position(coordinate, diffraction(coordinate), frontZ + .03);
  });
  const minima = [-2, -1, 1, 2].map(order => {
    const zero = marker(stage, scene, muted, .11, ring);
    zero.position.set(...position(order, 0));
    segment(scene, position(order, 0, backZ), position(order, 0, frontZ), inkMuted, .7);
    return zero;
  });
  const tracked = [-1, 1].map(() => marker(stage, scene, accent, .075));
  const guides = [-1, 1].map(() => line(scene, 2, inkMuted, { opacity: .72 }));
  const orderFoci = Array.from({ length: 37 }, () => marker(stage, scene, accent, .032));

  const sourceZ = 1.78, sourceY = .22, apertureWidth = .33;
  solid(stage, scene, box, paper, [0, -.21, sourceZ], [4.66, .22, 1.15]);
  const shutters = Array.from({ length: 3 }, () => solid(stage, scene, box, muted, [0, sourceY, sourceZ], [1, .68, .18]));
  const slits = [-1, 1].map(() => marker(stage, scene, accent, .095));
  const illumination = slits.map(() => line(scene, 2, coral, { opacity: .72 }));

  return {
    ghostSource,
    picks: { 'two-slit-mod': shutters[1], 'missing-order': minima[2] },
    render(time, frame) {
      const ratio = frame.params.ratio;
      const { weighting, order, at, spacing, orderHeight } = doubleSlitFrame(frame.beat.id, time, ratio);
      const missing = weighting === 1 && Math.abs(order - ratio) < 1e-8;
      const modulated = coordinate => interference(coordinate, ratio) * blend(1, diffraction(coordinate), weighting);
      const highlight = 1 - progress(Math.abs(order - ratio), .19, .5);
      fast.update(coordinate => interference(coordinate, ratio));
      product.update(modulated);
      const gap = apertureWidth * ratio;
      const inner = gap - apertureWidth;
      const outer = (4.44 - gap - apertureWidth) / 2;
      shutters.forEach((shutter, index) => {
        const side = index - 1;
        shutter.position.x = side * (gap + apertureWidth + outer) / 2;
        shutter.scale.x = side ? outer : inner;
      });
      slits.forEach((slit, index) => {
        const sign = index ? 1 : -1;
        slit.position.set(sign * gap / 2, sourceY, sourceZ);
        sightRay(illumination[index], slit.position.toArray(), position(0, .22, frontZ));
        tracked[index].position.set(...position(sign * at, orderHeight));
        tracked[index].scale.setScalar(.075 * highlight);
        sightRay(guides[index], position(sign * at, 1, backZ + .05), tracked[index].position.toArray());
        guides[index].object.material.opacity = .72 * highlight;
      });
      orderFoci.forEach((focus, index) => {
        const coordinate = (index - 18) * spacing;
        focus.visible = Math.abs(coordinate) <= extent;
        focus.position.set(...position(coordinate, modulated(coordinate), frontZ + .008));
      });
      return {
        actors: { slitRight: slits[1], orderPositive: tracked[1], orderNegative: tracked[0], zeroPositive: minima[2] },
        metrics: { trackedOrder: order, orderHeight, orderSpacing: spacing, weighting },
        notes: [
          { pos: [-2.5, 2.54, backZ], text: '快因子 · 双缝干涉' },
          { pos: [0, 2.47, frontZ], text: weighting === 1 ? '慢包络 × 快因子' : '逐步乘入单缝包络' },
          { pos: position(at, orderHeight + .12), text: `m = ±${order}${missing ? ' · 缺级' : ''}`, alpha: highlight },
          { pos: [3.39, .33, frontZ], text: 'a sin θ / λ' },
          { pos: [0, .21, 2.46], text: `d/a = ${ratio.toFixed(2)}` },
        ],
      };
    },
  };
}

function polarizer(stage, parent, position, name) {
  const mount = group(parent);
  mount.position.copy(vector(position));
  const disc = solid(stage, mount, new THREE.CylinderGeometry(.95, .95, .07, 38),
    stage.material({ preset: 'paper', alpha: .44 }), [0, 0, 0], [1, 1, 1]);
  disc.rotation.z = -Math.PI / 2;
  const rim = solid(stage, mount, new THREE.TorusGeometry(.95, .042, 6, 38),
    stage.material('muted'), [0, 0, 0], [1, 1, 1]);
  rim.rotation.y = Math.PI / 2;
  const axis = group(mount);
  for (const offset of [-.65, -.43, -.22, 0, .22, .43, .65]) {
    const length = 2 * Math.sqrt(.87 ** 2 - offset ** 2);
    solid(stage, axis, box, stage.material(offset ? 'muted' : 'accent'), [0, 0, offset], [.09, length, offset ? .019 : .055]);
  }
  mount.name = name;
  return { mount, axis, disc };
}

export function buildPolarization(stage, scene) {
  const beamY = 1.12, left = -4.32, right = 4.28, stations = [-2.28, 0, 2.15];
  createStageChain(stage, {
    stations: stations.map((position, index) => ({ position: [position, -.29, 0], label: `P${index + 1}` })),
    width: 1.31, depth: 1.57, layers: 0,
  });
  segment(scene, [left, beamY, 0], [right, beamY, 0], inkMuted, .62);
  const propagation = createVectorRig(stage, { radius: .026, paint: 'hazard' });
  propagation.update([{ origin: [right - 1.16, -.24, .97], vector: [1.15, 0, 0] }]);

  const ghostSource = group(scene);
  const p1 = polarizer(stage, scene, [stations[0], beamY, 0], 'P1');
  const p2 = polarizer(stage, ghostSource, [stations[1], beamY, 0], 'P2');
  const p3 = polarizer(stage, scene, [stations[2], beamY, 0], 'P3');
  p3.axis.rotation.x = Math.PI / 2;
  const input = [
    { range: [left, -3.72], components: [.45, .52], phase: .42 },
    { range: [-3.64, -3.04], components: [-.54, .47], phase: 2.2 },
    { range: [-2.97, stations[0] - .08], components: [.68, -.24], phase: 4.4 },
  ];
  const output = [
    { range: [stations[0] + .07, stations[1] - .07] },
    { range: [stations[1] + .07, stations[2] - .07] },
    { range: [stations[2] + .07, right] },
  ];
  const waves = [...input, ...output].map((section, index) => {
    const parent = index < 4 ? scene : ghostSource;
    return { ...section, path: line(parent, 111, index < 3 ? inkMuted : coral),
      field: createVectorRig(stage, { parent, count: index < 3 ? 3 : 7, radius: .023, paint: index < 3 ? 'hazard' : 'accent' }) };
  });
  const referenceLine = line(scene, 26, inkMuted, { dashed: true });
  referenceLine.update(fraction => [blend(stations[2] + .10, right, fraction), beamY, 0]);
  const crossedReference = createGhostOverlay(stage, { source: referenceLine.object, parent: scene, opacity: .45 });
  referenceLine.object.visible = false;
  const packet = createActorStream(stage, {
    geometry: new THREE.SphereGeometry(.089, 12, 8),
    actors: [{ path: fraction => [blend(left, right, fraction), beamY, 0], paint: 'accent' }],
  });

  return {
    ghostSource,
    picks: { 'transverse-e': p1.disc, 'crossed-zero': p3.disc, 'malus-revive': p2.disc },
    render(time, frame) {
      const middleAngle = frame.params.angle;
      const { radians, insertion, packet: distance, components, afterFirst, transmission } = polarizationFrame(frame.beat.id, time, middleAngle);
      const insertionBeat = frame.beat.id === 'malus-revive';
      p2.mount.visible = insertionBeat;
      p2.mount.position.set(0, beamY + (1 - insertion) * 2.47, (1 - insertion) * .36);
      p2.axis.rotation.x = radians;
      const observed = blend(left, right, distance);
      const revealTo = insertionBeat ? blend(stations[2] + .08, right, progress(time, .39, .85)) : Math.max(stations[0] + .58, observed);
      const phase = 9 * time + (frame.beat.id === 'transverse-e' ? 0 : 9);
      waves.forEach((wave, index) => {
        const [verticalPart, horizontalPart] = wave.components ?? components[index - input.length];
        const visibleEnd = index < input.length ? wave.range[1] : Math.min(wave.range[1], revealTo);
        const travelingWave = x => Math.sin(8.4 * x - phase + (wave.phase ?? 0));
        const valueAt = x => [x, beamY + verticalPart * travelingWave(x), horizontalPart * travelingWave(x)];
        const visible = visibleEnd > wave.range[0] && Math.hypot(verticalPart, horizontalPart) > 1e-5;
        wave.path.object.visible = visible;
        wave.path.update(fraction => valueAt(blend(wave.range[0], visibleEnd, fraction)));
        wave.field.update(visible ? wave.field.arrows.map((_, arrowIndex, arrows) => {
          const x = blend(wave.range[0], wave.range[1], (arrowIndex + .5) / arrows.length);
          const [, y, z] = valueAt(x);
          return x <= visibleEnd ? { origin: [x, beamY, 0], vector: [0, y - beamY, z] } : null;
        }) : []);
      });
      crossedReference.update({ visible: frame.beat.id !== 'transverse-e' });
      const p3Progress = (stations[2] - left) / (right - left);
      packet.update(transmission === 0 ? Math.min(distance, p3Progress) : distance);
      const wavePacket = packet.meshes[0];
      wavePacket.scale.setScalar(observed > stations[2] ? .48 + Math.sqrt(transmission) : 1);
      return {
        actors: { middlePlate: p2.mount, wavePacket, outputField: waves.at(-1).path.object, crossedReference: crossedReference.group },
        metrics: { afterFirst, transmission, middleAngle, insertion },
        notes: [
          { pos: [-3.44, beamY + .75, .55], text: '入射自然光 · I₀' },
          { pos: [stations[0], beamY + 1.05, 0], text: 'P1 · 0°' },
          { pos: [0, beamY + 1.08, 0], text: `P2 · ${middleAngle.toFixed(0)}°`, alpha: insertion },
          { pos: [stations[2], beamY + 1.05, 0], text: 'P3 · 90°' },
          { pos: [3.36, beamY - .79, .91], text: `I₃/I₀ = ${transmission.toFixed(3)}`, alpha: frame.beat.id === 'transverse-e' ? 0 : 1 },
          { pos: [4.14, -.08, 1.06], text: 'k' },
        ],
      };
    },
  };
}
