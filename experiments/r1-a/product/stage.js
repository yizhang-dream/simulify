import * as THREE from 'three';
import {
  createActorStream, createSliceVolume, createMorphProfile, createStageChain,
  createVectorRig, createGhostOverlay, createTextPlate, ramp,
} from '../kit/action-kit.js';
import {
  age, deviceTail, erlangTail, raceTimes, repairActors, repairConditional, repairPosition, repairStages, repairWeights,
} from './model.js';

const { clamp, lerp } = THREE.MathUtils;
const probability = value => value.toFixed(4);
const percent = value => `${Math.round(value * 100)}%`;
const stageOptions = { spanMin: 6.7, spanAspect: 13.8, home: [0, .30, 0], offset: [-3.25, 8.7, 12.4], gridSize: 15, gridDivisions: 24 };
const lanePaints = ['puck', 'hazard'];
const groupPaints = ['puck', 'accent', 'hazard'];

function makeFixtures(stage) {
  const cube = new THREE.BoxGeometry();
  const paints = new Map();
  function box(position, size, paint = 'paper', parent = stage.scene) {
    if (!paints.has(paint)) paints.set(paint, stage.material(paint));
    const mesh = stage.solid(parent, cube, paints.get(paint));
    mesh.position.set(...position);
    mesh.scale.set(...size);
    return mesh;
  }
  function label(text, position, width = 1, height = .4) {
    const plate = createTextPlate(text, { width, height });
    plate.position.set(...position);
    stage.scene.add(plate);
    return plate;
  }
  return { box, label, cube };
}

function buildRace(stage) {
  const { box, label } = makeFixtures(stage);
  const x = hours => -5.65 + hours * .109;
  const laneCenters = [-1.95, -.75];
  const ridgeZ = 1.3;
  const shape = position => 2.12 * deviceTail((position - x(0)) / .109);
  const endpoint = x(100);
  for (const [index, laneZ] of laneCenters.entries()) {
    box([-.05, -.10, laneZ], [11.45, .19, .91], 'paper');
    box([-.05, .012, laneZ], [11.14, .035, .052], 'muted');
    label(`T${index + 1}`, [-5.17, .014, laneZ + .32], .85, .38);
  }
  box([-.2, -.18, ridgeZ], [11.45, .25, 1.72], 'paper');
  box([-.2, -.14, 2.53], [11.25, .08, .075], 'muted');
  for (const hours of [0, 20, 40, 60, 80, 100]) {
    box([x(hours), -.074, 2.53], [.027, .045, .24], hours === age ? 'accent' : 'muted');
    label(String(hours), [x(hours), -.10, 2.89], .75, .44);
  }
  label('h', [5.65, -.10, 2.89], .38, .43);
  label('min(T1, T2)', [-4.02, -.03, .18], 2.6, .46);

  const volume = createSliceVolume(stage, {
    range: [x(0), x(100 + age)], profile: shape, depth: 1.37, z: ridgeZ, planeHeight: 2.65, planeDepth: 2.30,
  });
  const baseline = createMorphProfile(stage, { range: [x(0), endpoint], from: point => ({ top: shape(point) }),
    depth: 1.37, z: ridgeZ });
  baseline.mesh.visible = false;
  const ghostRidge = createGhostOverlay(stage, { geometry: baseline.mesh.geometry, opacity: .085 });
  const contact = createVectorRig(stage, { radius: .045, paint: 'accent' });
  const marker = box([x(age), .07, 2.52], [.06, .34, .39], 'accent');
  const label20 = label('20 h', [x(age), .015, 2.1], 1.0, .45);
  const markDelta = label('Δt', [0, .0, 2.20], .86, .5);
  const firstTrip = Math.min(...raceTimes[0]);
  const raceLatch = box([x(firstTrip), .015, (laneCenters[0] + laneCenters[1]) / 2], [.065, .04, 2.15], 'accent');
  const sampledMarkers = raceTimes.map((pairs, index) => box([x(Math.min(...pairs)), -.045, .47],
    [.066, .13 + (index === 0 ? .11 : 0), .24], index === 0 ? 'accent' : 'muted'));
  const movers = createActorStream(stage, {
    geometry: new THREE.CylinderGeometry(.23, .26, .34, 8),
    actors: raceTimes.flatMap((pair, index) => {
      const trip = Math.min(...pair);
      return pair.map((failure, lane) => {
        const height = index === 0 ? .20 : .13;
        const collapse = clock => failure === trip ? ramp(clock, trip, trip + 4) : 0;
        return {
          paint: lanePaints[lane],
          path: (progress, { clock }) => [x(progress * 100), height * (1 - .35 * collapse(clock)),
            laneCenters[lane] + (index - 3.5) * .084],
          frame: (time, { clock }) => ({
            progress: clock / 100, stopAt: Math.min(trip, 100) / 100,
            scale: (index === 0 ? 1 : .58) * (1 - .29 * ramp(time, .36, .61)) * (1 - .35 * collapse(clock)),
          }),
        };
      });
    }),
  });

  return { update(time, { ghost, data }) {
    const delta = data.delta;
    const clock = Math.min(100, 100 * time / .32);
    const cutProgress = ramp(time, .32, .58);
    const reset = ramp(time, .64, .90);
    const shift = -age * .109 * reset;
    const heightScale = lerp(1, 1 / deviceTail(age), reset);
    const split = time >= .48;
    movers.update(time, { clock });
    sampledMarkers.forEach((mesh, index) => { mesh.visible = clock >= Math.min(...raceTimes[index]); });
    volume.update({ extent: Math.min(x(clock) - shift, x(100 + age)), cut: x(age), descent: cutProgress,
      split, shift, scale: heightScale, lift: Math.sin(reset * Math.PI) * .32,
      highlightAt: time >= .64 ? x(age + delta) : Infinity, plane: time < .76,
      discardOpacity: .56 * (1 - reset), discardOffset: [0, -.34 * reset, -.61 * reset] });
    marker.visible = cutProgress > 0;
    label20.visible = time >= .37 && time < .83;
    markDelta.visible = time >= .64;
    markDelta.position.x = x(age + delta) + shift;
    const touched = ramp(clock, firstTrip - 2, firstTrip + 7) * (1 - ramp(time, .32, .46));
    raceLatch.visible = touched > .05;
    contact.update([{ origin: [x(firstTrip), .17, laneCenters[0] + .36], vector: [0, .16 * touched, 1.88 * touched] }]);
    ghostRidge.update({ visible: ghost && time >= .64, position: [0, .038, 0] });
    if (time >= .64) stage.projectNotes([{ pos: new THREE.Vector3(x(age + delta) + shift, .36, 2.21),
      text: `Δt = ${delta} h`, alpha: reset }]);
    else stage.projectNotes([]);
    const [phase, caption] = time < .32
      ? ['两路竞争 · 取首次失效', '同一次试验里的两只元件成对推进。任一元件先坏，两路同时停下，落点累积成设备的寿命轮廓。']
      : time < .64
        ? ['20 h 条件截切', '沿 20 h 压下切面。灰色部分是已经失效的设备，后续计算只使用切面右边的剩余体积。']
        : ['幸存尾部 · 抬升并归零', '把幸存尾部按剩余质量抬升，再左移 20 h。轮廓与原始 Ghost 对齐，珊瑚色体积对应额外等待 Δt 的尾概率。'];
    return { phase, caption, readouts: { rate: '1/24 h⁻¹', delta: `${delta} h`, tail: probability(deviceTail(delta)) } };
  } };
}

function buildRepair(stage) {
  const { box, label, cube } = makeFixtures(stage);
  const centers = [-3.60, 0, 3.60];
  const z = -1.24;
  const chain = createStageChain(stage, { stations: centers.map(position => ({ position: [position, -.14, z] })),
    width: 2.44, depth: 1.9, layers: 3 });
  box([0, -.24, z], [11.55, .18, .38], 'muted');
  const inlet = label('IN', [-5.42, -.135, z + .33], .74, .46);
  const outlet = label('OUT', [5.43, -.136, z + .35], .98, .46);
  const gate = box([5.02, .51, z], [.065, 1.02, 2.1], 'accent');
  const rulerH = .13;
  const base = 0;
  const layerZ = 1.59;
  const layerX = -1.12;
  const width = 2.54;
  const depth = 1.24;
  const fullHeight = 2.75;
  const baseplate = box([.0, -.067, layerZ], [7.28, .134, 1.85], 'paper');
  const stack = groupPaints.map(paint => box([layerX, 0, layerZ], [width, 1, depth], paint));
  const reference = createGhostOverlay(stage, { geometry: cube, wireframe: true, opacity: .14 });
  const compareMarker = createGhostOverlay(stage, { geometry: cube, wireframe: true, opacity: .12 });
  const arrow = createVectorRig(stage, { radius: .035, paint: 'accent' });
  const labels = ['1', '2', '3'].map((text, index) => label(text, [centers[index], -.13, .15], .4, .4));
  const layerName = label('1 / 2 / 3', [layerX, .016, 2.39], 2.30, .43);
  const ghostName = label('Ghost', [1.91, .016, 2.39], 1.68, .46);
  const actors = createActorStream(stage, { geometry: new THREE.BoxGeometry(.23, .23, .27), actors: repairActors.map(actor => ({
    paint: actor.station === -1 ? 'muted' : groupPaints[actor.station],
    frame: (time, state) => {
      const { index, fraction } = state.positions.get(actor);
      const past = index >= repairStages;
      const center = centers[Math.min(index, repairStages - 1)];
      const x = past ? lerp(4.78, 5.55, fraction) : center + lerp(-1.76, 1.77, fraction);
      const depthOffset = ((actor.index % 5) - 2) * .29;
      const elevation = (Math.floor(actor.index / 5) + (actor.station % 2) * .27) * .28;
      return { position: [x, .15 + elevation + (past ? .05 : .10), z + depthOffset],
        scale: past ? 1 - .57 * fraction : 1,
        visible: !(past && state.splitting > .72 && state.resume < .02) && !(past && fraction >= .999) };
    },
  })) });

  return { update(time, { ghost, data }) {
    const delta = data.delta;
    const splitting = ramp(time, .35, .63);
    const resume = ramp(time, .68, .90);
    const minutes = age * Math.min(1, time / .35) + delta * resume;
    const positions = new Map(repairActors.map(actor => [actor, repairPosition(minutes, actor.durations)]));
    const counts = centers.map(() => [0, 0, 0]);
    for (const [actor, { index }] of positions) {
      if (index < repairStages) counts[index][Math.max(0, actor.station)] += .033;
    }
    chain.update(counts, centers.map((_, index) => (index === 2 ? 1 : .65) * splitting * (1 - ramp(time, .68, .76))));
    actors.update(time, { positions, splitting, resume });
    const shown = splitting > .002;
    gate.visible = time >= .35 && time < .81;
    gate.scale.y = Math.max(rulerH, splitting * (1 - ramp(time, .68, .81)) * 1.12);
    gate.position.y = gate.scale.y / 2;
    baseplate.visible = layerName.visible = shown;
    ghostName.visible = ghost && time >= .68;
    inlet.visible = outlet.visible = true;
    labels.forEach(plate => { plate.visible = splitting < .8; });
    let elevation = base;
    const elapsedDelta = delta * resume;
    const masses = repairWeights.map((weight, index) => weight * erlangTail(elapsedDelta, repairStages - index));
    stack.forEach((mesh, index) => {
      const height = Math.max(.001, fullHeight * masses[index] * splitting);
      mesh.visible = shown;
      mesh.scale.y = height;
      mesh.position.y = elevation + height / 2;
      elevation += height + .045 * splitting;
    });
    const naiveHeight = fullHeight * erlangTail(elapsedDelta, 1);
    reference.update({ visible: ghost && time >= .68, position: [1.91, naiveHeight / 2, layerZ], scale: [width, naiveHeight, depth] });
    compareMarker.update({ visible: ghost && time >= .68, position: [layerX, naiveHeight / 2, layerZ],
      scale: [width + .032, naiveHeight + .012, depth + .032] });
    arrow.update([{ origin: [-3.65, .008, .41], vector: [1.05 * splitting, 0, 1.09 * splitting] }]);
    const posterior = repairWeights.map(percent).join(' / ');
    if (time >= .45 && time < .68) stage.projectNotes([{ pos: new THREE.Vector3(layerX, elevation, layerZ + .6),
      text: '20% / 40% / 40%', alpha: ramp(time, .45, .51) }]);
    else stage.projectNotes([]);
    const [phase, caption] = time < .35
      ? ['三站串联 · 逐站维修', '方块必须依序通过三个工位。经过某一站不会跳到终点，站内立柱随当前实体数量变化。']
      : time < .68
        ? ['20 min 冻结 · 按工位分层', '只保留未完成的实体。由下而上，三层分别来自第 1、2、3 站，厚度按精确后验 20%、40%、40% 绘制。']
        : ['继续维修 · 比较两种余时', '实体从原工位继续，三层逐渐收薄。Ghost 假设所有实体只剩一站，并和真实余时使用同一个体积刻度。'];
    return { phase, caption, readouts: { clock: `${minutes.toFixed(1)} min`, naive: probability(erlangTail(delta, 1)),
      tail: probability(repairConditional(delta)), posterior } };
  } };
}

export const sceneSpecs = [
  { id: 'race', short: '§10.1 两只元件', title: '两只元件，一台设备', build: buildRace, stage: stageOptions,
    data: { delta: 15 }, initial: .15, duration: 11, readouts: { rate: '设备失效率', delta: '额外等待 Δt', tail: '条件生存概率' },
    keyframes: [{ at: .15, label: '竞争' }, { at: .50, label: '截切' }, { at: .90, label: '归零' }] },
  { id: 'repair', short: '§10.3 三段维修', title: '维修到了哪一段', build: buildRepair, stage: stageOptions,
    data: { delta: 20 }, initial: .15, duration: 12, readouts: { clock: '维修时钟', naive: '单站 Ghost', tail: '条件生存概率' },
    keyframes: [{ at: .15, label: '串联' }, { at: .50, label: '分层' }, { at: .90, label: '余时' }] },
];
