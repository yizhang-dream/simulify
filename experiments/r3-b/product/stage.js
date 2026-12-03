import * as THREE from 'three';
import { ramp } from '../../r2-unified/kit/dimensify-4d.js';
import {
  continuedRepair, defaultWait, denominator, fixed, maxWait, meanStageMinutes,
  numerator, observedMasses, observedMinutes, posterior, stageMasses,
} from './model.js';

const lerp = THREE.MathUtils.lerp;
const left = -3.1;
const width = 6.2;
const graphHeight = 2.05;
const palette = [
  'accent',
  { light: { cap: '#D8AC70', side: '#CFB58D', hatch: '#916132' }, dark: { cap: '#C69761', side: '#735B43', hatch: '#E3B578' } },
  { light: { cap: '#9BAFA7', side: '#B8C8BF', hatch: '#4C7065' }, dark: { cap: '#89A79B', side: '#405D53', hatch: '#95B6A8' } },
];
const note = (text, x, y, z = 0) => ({ text, pos: [x, y, z] });
const symbolic = ['X₁', 'X₂', 'X₃'];

function studio(stage) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const colors = palette.map(color => stage.material(color));
  const paper = stage.material('paper');
  const muted = stage.material('muted');
  const glass = stage.material({ preset: 'muted', alpha: .33 });
  glass.depthWrite = false;

  function box(paint, parent = stage.scene) {
    return stage.solid(parent, geometry, paint);
  }

  const table = box(paper);
  place(table, 0, -.20, 0, 6.95, .27, 3.62);
  return { box, colors, paper, muted, glass };
}

function place(mesh, x, y, z, width, height, depth) {
  mesh.visible = width > .004 && height > .004 && depth > .004;
  mesh.position.set(x, y, z);
  mesh.scale.set(Math.max(width, .004), Math.max(height, .004), Math.max(depth, .004));
}

function bar(mesh, start, length, z, depth = .56, floor = 0, height = .29) {
  place(mesh, start + length / 2, floor + height / 2, z, length, height, depth);
}

function profile(stage, paint, evaluate, z, extent = 45) {
  const shape = new THREE.Shape();
  shape.moveTo(left, 0);
  for (let index = 0; index <= 40; index++) {
    const fraction = index / 40;
    shape.lineTo(left + width * fraction, graphHeight * evaluate(fraction * extent));
  }
  shape.lineTo(left + width, 0);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: .49, bevelEnabled: false });
  const mesh = stage.solid(stage.scene, geometry, paint);
  mesh.position.z = z;
  return mesh;
}

function series(stage) {
  const { box, colors, muted, paper } = studio(stage);
  const blocks = colors.map(color => box(color));
  const rail = box(muted);
  const carrier = box(paper);
  const lengths = [1.55, 2.05, 2.35];
  const starts = [left, left + lengths[0] + .12, left + lengths[0] + lengths[1] + .24];
  bar(rail, left, width, 0, 1.04, 0, .14);
  return (time) => {
    const traveled = width * ramp(time, 0, 1);
    const notes = [];
    blocks.forEach((mesh, index) => {
      const length = THREE.MathUtils.clamp(left + traveled - starts[index], 0, lengths[index]);
      bar(mesh, starts[index], length, 0, .9, .14, .54);
      if (length > .25) notes.push(note(symbolic[index], starts[index] + length / 2, .84));
    });
    place(carrier, left + traveled, .18, .75, .15, .30, .26);
    return { notes, metrics: { traveled } };
  };
}

function singleStage(stage) {
  const { box, colors, glass, muted } = studio(stage);
  const survival = minutes => Math.exp(-minutes / meanStageMinutes);
  const curve = profile(stage, colors[0], survival, -.30, 36);
  const slice = box(glass);
  const witness = box(muted);
  return time => {
    const minutes = lerp(0, 12, ramp(time, 0, 1));
    const x = left + width * minutes / 36;
    const height = graphHeight * survival(minutes);
    place(slice, x, .71, -.11, .055, 1.42, 1.13);
    place(witness, x, height / 2, .62, .19, height, .27);
    return { notes: [note('单段生存曲线', left + .13, 2.13, -.12), note(`t = ${Math.round(minutes)} · ${fixed(survival(minutes))}`, x, height + .2, .75)],
      actors: { curve, slice }, metrics: { minutes } };
  };
}

function poissonBridge(stage) {
  const { box, muted, colors, glass } = studio(stage);
  const track = box(muted);
  bar(track, left, width, 0, .63, 0, .15);
  const arrivals = [-1.8, -.1, 2.2];
  const completed = colors.map(color => box(color));
  const upcoming = arrivals.map(x => {
    const gate = box(muted);
    place(gate, x, .58, 0, .22, .85, .96);
    return gate;
  });
  const slice = box(glass);
  return time => {
    const x = lerp(left, 1.42, ramp(time, .02, .96));
    const count = arrivals.filter(position => position <= x).length;
    completed.forEach((gate, index) => {
      place(gate, arrivals[index], .58, 0, .22, .85, .96);
      gate.visible = index < count;
      upcoming[index].visible = !gate.visible;
    });
    place(slice, x, .74, 0, .075, 1.48, 1.72);
    return { notes: [note(`切面内 N(t) = ${count}`, x, 1.52, 0), note('第 3 次到达 · 完工', arrivals[2], 1.12, 0)],
      actors: { slice }, metrics: { count } };
  };
}

function erlangSum(stage) {
  const { box, colors, muted } = studio(stage);
  const tiles = colors.map(color => box(color));
  const bays = [-2.35, -.16, 2.04];
  const mass = stageMasses(27);
  const heights = mass.map(value => value * 5.9);
  bays.forEach(x => place(box(muted), x, .045, 0, 1.42, .09, 1.15));
  return time => {
    const stack = ramp(time, .36, 1);
    const reveal = ramp(time, 0, .31);
    let elevation = .09;
    const notes = tiles.map((mesh, index) => {
      const height = heights[index] * reveal;
      const x = lerp(bays[index], .65, stack);
      const y = lerp(.09, elevation, stack) + height / 2;
      place(mesh, x, y, 0, 1.18, height, .94);
      elevation += height;
      return stack < .54 ? note(`N(t) = ${index}`, x, y + height / 2 + .12)
        : note(`N(t) = ${index}`, x + .87, y + .10, .3);
    });
    return { notes, metrics: { stack, mass } };
  };
}

function denominatorCut(stage) {
  const { box, colors, muted, glass } = studio(stage);
  const slabs = [...colors, muted].map(color => box(color));
  const slice = box(glass);
  const lengths = [...observedMasses, 1 - denominator].map(mass => mass * width);
  return time => {
    const separate = ramp(time, .2, .96);
    let x = left;
    slabs.forEach((mesh, index) => {
      const retired = index === 3;
      const offset = retired ? separate : 0;
      bar(mesh, x, lengths[index] - .04, -offset, .93, .03, lerp(.51, .24, offset));
      x += lengths[index];
    });
    const cut = left + denominator * width;
    place(slice, cut, .52, 0, .06, 1.07, 1.32);
    return { notes: [note('20 分钟仍未完工 · 67.67%', left + denominator * width / 2, .72),
      note('已完工 · 32.33%', cut + lengths[3] / 2, .63, -separate)], metrics: { separate, denominator } };
  };
}

function posteriorWeights(stage) {
  const { box, colors, muted } = studio(stage);
  const slabs = colors.map(color => box(color));
  const original = box(muted);
  bar(original, left, width, -.98, .45, 0, .12);
  return time => {
    const normalize = ramp(time, .13, .94);
    let x = left;
    const notes = slabs.map((mesh, index) => {
      const length = width * lerp(observedMasses[index], posterior[index], normalize);
      bar(mesh, x, length - .06, .22, .93, .03, .54);
      const entry = note(`第 ${index + 1} 段 · ${Math.round(100 * length / width)}%`, x + length / 2, .74, .36);
      x += length;
      return entry;
    });
    return { notes, metrics: { normalize, posterior } };
  };
}

function nestedEvents(stage) {
  const { box, colors, muted } = studio(stage);
  const outer = box(muted);
  const inner = box(colors[0]);
  const lower = box(colors[0]);
  const outerLength = denominator * width;
  bar(outer, left, outerLength, -.64, 1.08, 0, .28);
  return time => {
    const narrow = ramp(time, .12, .94);
    const innerLength = width * lerp(denominator, numerator, narrow);
    bar(inner, left, innerLength, -.64, .96, .28, .15);
    bar(lower, left, innerLength, .67, .82, 0, lerp(.12, .46, narrow));
    return { notes: [note('S > 20 · 仍未完工', left + outerLength / 2, .63, -.83),
      note('S > 40 · 全部包含在内', left + innerLength / 2, .70, .84)],
      metrics: { narrow, numerator } };
  };
}

function forwardMixture(stage) {
  const { box, colors, muted } = studio(stage);
  const repair = continuedRepair(defaultWait);
  const lanes = [-1.06, 0, 1.06];
  const priors = lanes.map(() => box(muted));
  const results = colors.map(color => box(color));
  const remaining = colors.map((color, index) => Array.from({ length: 3 - index }, () => box(color)));
  return time => {
    const advance = ramp(time, .12, 1);
    const notes = lanes.map((z, index) => {
      const prior = posterior[index] * 10;
      const retained = lerp(posterior[index], repair.contributions[index], advance) * 10;
      bar(priors[index], left, prior, z, .54, 0, .16);
      bar(results[index], left, retained, z, .54, .16, .34);
      remaining[index].forEach((mesh, stageIndex) => {
        place(mesh, 1.2 + stageIndex * .69, .24 + .13 * ramp(time, stageIndex * .17, .60 + stageIndex * .12), z, .50, .48, .48);
      });
      return note(`${Math.round(posterior[index] * 100)}% × ${fixed(repair.survival[index])}`, left + prior / 2, .80, z);
    });
    return { notes, metrics: { advance, ...repair } };
  };
}

function parameterSweep(stage, onWait) {
  const { box, colors, muted, glass } = studio(stage);
  profile(stage, colors[0], minutes => continuedRepair(minutes).total, -.88, maxWait);
  profile(stage, muted, minutes => continuedRepair(minutes).exponential, .42, maxWait);
  const markers = new THREE.Group();
  stage.scene.add(markers);
  const slice = box(glass, markers);
  const conditional = box(colors[0], markers);
  const single = box(muted, markers);
  return {
    ghostSource: markers,
    render(time, { params }) {
      const repair = continuedRepair(params.wait);
      const x = left + width * params.wait / maxWait;
      const lift = ramp(time, 0, .72);
      const top = graphHeight * repair.total;
      const bottom = graphHeight * repair.exponential;
      place(slice, x, 1.07 * lift, .02, .07, 2.13 * lift, 2.02);
      place(conditional, x, top * lift / 2, -.19, .17, top * lift, .24);
      place(single, x, bottom * lift / 2, 1.08, .17, bottom * lift, .24);
      onWait(repair);
      return { notes: [note(`三阶段 · ${fixed(repair.total)}`, x, top + .22, -.21),
        note(`单阶段 · ${fixed(repair.exponential)}`, x, bottom + .21, 1.08)],
        actors: { slice, conditional, single }, metrics: repair };
    },
  };
}

export const stageBuilders = {
  'step-series': series,
  'step-single-exp': singleStage,
  'step-poisson-bridge': poissonBridge,
  'step-erlang-sum': erlangSum,
  'step-t20-denom': denominatorCut,
  'step-posterior': posteriorWeights,
  'step-t40-num': nestedEvents,
  'step-cross-check': forwardMixture,
  'step-param-sweep': parameterSweep,
};
