import * as THREE from 'three';
import { ease } from '../../../kit/coral-book-4d.js';
import { createConduitBlock, createExtrudedRibbon, createProgressiveStage,
  createSteppedPrismStack, limitNotes } from '../kit/progressive-kit.js';
import { defaultExtraMinutes, evidence, observationMinutes, observedMasses, poissonMasses,
  posterior, residual, sum, survival } from './model.js';

const { lerp } = THREE.MathUtils;
const [series, single, bridge, erlang, t20, normalize, t40, check, sweep] = [
  'step-series', 'step-single-exp', 'step-poisson-bridge', 'step-erlang-sum',
  'step-t20-denom', 'step-posterior', 'step-t40-num', 'step-cross-check', 'step-param-sweep',
];
const ribbons = ['zero', 'one', 'two'];
const profiles = ['plotDeck', ...ribbons];
const steps = [
  { id: series, add: ['conduit'] },
  { id: single, add: ['plotDeck', 'zero'], settle: ['conduit'] },
  { id: bridge, add: ['counters'], settle: ['conduit', 'plotDeck', 'zero'] },
  { id: erlang, add: ['one', 'two'], focus: ['plotDeck', 'zero'], hide: ['conduit', 'counters'] },
  { id: t20, add: ['cut20'], settle: ribbons, focus: ['plotDeck'] },
  { id: normalize, add: ['posteriorDeck', 'posteriorSlabs'], hide: [...profiles, 'cut20'] },
  { id: t40, add: ['cut40'], focus: ['plotDeck', 'cut20'], settle: ribbons,
    hide: ['posteriorDeck', 'posteriorSlabs'] },
  { id: check, add: ['residualDeck', 'residualSlabs', 'comparison'], hide: [...profiles, 'cut20', 'cut40'] },
  { id: sweep, focus: ['residualDeck', 'residualSlabs', 'comparison'] },
];

const pigment = (cap, side, darkCap, darkSide, hatch, ink = '#715A48') => ({
  cap, side, hatch, ink, dark: { cap: darkCap, side: darkSide, hatch, ink: '#29221F' },
});
const band = [
  pigment('#E9D5BD', '#C99E7F', '#BB967B', '#83604D', '#F7C4AA', '#845740'),
  pigment('#E9957A', '#BB624D', '#D0816D', '#A24E41', '#F0A386', '#733F34'),
  pigment('#AC5549', '#79352E', '#A9524B', '#722F2E', '#E67C68', '#5E332E'),
];
const neutral = pigment('#F7EEE1', '#D9C7B1', '#4B443B', '#39302A', '#CF977A');
const cool = pigment('#D9DECC', '#879780', '#A5AA91', '#616D5D', '#C6D0A5');
const slicePaint = pigment('#F7E2C3', '#D5A981', '#B68A65', '#806649', '#E6AC80');
const area = 2.9;
const plotCenter = -.64;
const plotBase = .22;
const left = -3.72;
const right = 3.72;
const plotX = minutes => lerp(left, right, minutes / 50);
const plotTime = x => (x - left) / (right - left) * 50;

export function buildRepairStage(stage) {
  stage.grid.visible = false;
  const layers = Object.fromEntries([...new Set(steps.flatMap(({ add = [] }) => add))]
    .map(name => [name, new THREE.Group()]));
  const box = (parent, paint, width, height, depth, x, y, z) => {
    const mesh = stage.solid(parent, new THREE.BoxGeometry(width, height, depth), stage.material(paint));
    mesh.position.set(x, y, z);
    return mesh;
  };
  const bench = (parent, width, depth, x = 0, z = 0) => box(parent, neutral, width, .19, depth, x, .095, z);
  const conduit = createConduitBlock(stage, { parent: layers.conduit, count: 3, paint: neutral,
    tokenPaint: band[2], position: [0, 0, 1.4], spacing: 2.32 });

  bench(layers.plotDeck, 8.06, 2.04, 0, plotCenter);
  box(layers.plotDeck, cool, .075, 3.06, .085, left - .115, 1.71, plotCenter - .55);
  for (const minute of [0, 10, 20, 30, 40, 50]) {
    box(layers.plotDeck, cool, .052, .033, minute % 20 === 0 ? .33 : .18,
      plotX(minute), .205, plotCenter + .65);
  }
  for (const [index, name] of ribbons.entries()) {
    const partial = (x, count) => area * sum(poissonMasses(plotTime(x)).slice(0, count));
    createExtrudedRibbon(stage, { parent: layers[name], range: [left, right],
      lower: x => partial(x, index),
      upper: x => Math.max(partial(x, index + 1), partial(x, index) + .001),
      paint: band[index], depth: .83 - index * .052, bevel: .009, position: [0, plotBase, plotCenter] });
  }

  const counterX = [-2.32, 0, 2.32];
  for (const [index, x] of counterX.entries()) {
    bench(layers.counters, 1.55, .84, x, 2.78);
    for (let marker = 0; marker < 2; marker++) {
      box(layers.counters, marker < index ? band[index] : neutral,
        .36, marker < index ? .37 : .1, .39, x + (marker - .5) * .51,
        marker < index ? .38 : .25, 2.78);
    }
  }

  function createCut(parent, minutes) {
    const cut = new THREE.Group();
    parent.add(cut);
    const plane = box(cut, slicePaint, .055, 1, .9, 0, plotBase, plotCenter);
    box(cut, slicePaint, .14, .075, 1.19, 0, plotBase, plotCenter + .2);
    const slice = createSteppedPrismStack(stage, { parent: cut, position: [0, plotBase + .034, plotCenter + .67],
      width: .195, depth: .48, blocks: band.map(paint => ({ height: 1, paint })) });
    function update(at) {
      const masses = poissonMasses(at);
      cut.position.x = plotX(at);
      plane.scale.y = area * sum(masses) + .08;
      plane.position.y = plotBase + plane.scale.y / 2;
      slice.update(masses.map(mass => ({ height: mass * area })));
    }
    update(minutes);
    return update;
  }
  createCut(layers.cut20, observationMinutes);
  const moveCut = createCut(layers.cut40, observationMinutes + defaultExtraMinutes);

  const posteriorX = [-2.33, 0, 2.33];
  bench(layers.posteriorDeck, 7.4, 1.9);
  const extracted = createSteppedPrismStack(stage, { parent: layers.posteriorSlabs,
    width: 1.44, depth: 1.12, blocks: posterior.map((weight, index) => ({ height: weight * 4.9, paint: band[index] })) });

  const contributionX = [-3.35, -2.15, -.95];
  const comparisonX = [1.25, 3.09];
  bench(layers.residualDeck, 4.05, 1.57, -2.15);
  bench(layers.residualDeck, 3.42, 1.57, 2.17);
  const contributions = createSteppedPrismStack(stage, { parent: layers.residualSlabs,
    width: .83, depth: .94, blocks: posterior.map((weight, index) => ({ height: weight, paint: band[index] })) });
  const comparison = createSteppedPrismStack(stage, { parent: layers.comparison,
    width: 1.23, depth: 1.08, blocks: [...band, cool].map(paint => ({ height: 1, paint })) });

  const progressive = createProgressiveStage(stage, { steps, durationMs: 570, muted: .68 }, layers);
  let previous, extra = 0, fromExtra = 0;
  const note = (pos, text, alpha = 1) => ({ pos, text, alpha });
  const decimal = value => value.toFixed(4);
  const percent = value => `${Math.round(value * 100)}%`;

  return { render(time, { beat, params }) {
    const { fraction, layers: states } = progressive.update(beat.id);
    const progress = ease(fraction);
    if (previous !== beat.id) {
      fromExtra = previous === check || previous === sweep ? extra : 0;
      previous = beat.id;
    }
    let notes;
    switch (beat.id) {
      case series:
        conduit.update(time);
        notes = conduit.stations.map(({ x }, index) => note([x, 1, 1.4], `第 ${index + 1} 阶段`));
        break;
      case single:
        notes = [note([left, 3.37, plotCenter], '生存概率 1'),
          note([-1.9, 1.52, plotCenter], '一阶段生存量', progress), note([right, .2, .25], '时间（分钟）')];
        break;
      case bridge:
        notes = counterX.map((x, index) => note([x, .65, 2.78], `已完成 ${index} 段`, progress));
        break;
      case erlang:
        notes = [-2.85, -.95, 1.15].map((x, index) => {
          const masses = poissonMasses(plotTime(x));
          const y = plotBase + area * (sum(masses.slice(0, index)) + .58 * masses[index]);
          return note([x, y, plotCenter + .45], `${index} 段 · ${['底', '中', '顶'][index]}层`, progress);
        });
        break;
      case t20:
      case t40: {
        notes = [note([plotX(observationMinutes), .48 + area * evidence, .35],
          `${observationMinutes} 分钟 · ${decimal(evidence)}`, beat.id === t20 ? progress : 1)];
        if (beat.id === t40) {
          const at = observationMinutes + defaultExtraMinutes * progress;
          moveCut(at);
          notes.push(note([plotX(at), .53 + area * survival(at), .35],
            `${Math.round(at)} 分钟 · ${decimal(survival(at))}`, progress));
        }
        break;
      }
      case normalize: {
        const layout = posterior.map((weight, index) => ({
          x: lerp(plotX(observationMinutes), posteriorX[index], progress),
          y: lerp(plotBase + area * sum(observedMasses.slice(0, index)), .19, progress),
          z: lerp(plotCenter + .67, 0, progress),
          width: lerp(.195, 1.44, progress),
          height: lerp(area * observedMasses[index], 4.9 * weight, progress),
        }));
        extracted.update(layout);
        notes = layout.map(({ x, y, height }, index) =>
          note([x, y + height + .2, 0], `剩 ${3 - index} 段 · ${percent(posterior[index])}`, progress));
        break;
      }
      case check:
      case sweep: {
        const target = beat.id === check ? defaultExtraMinutes : params.extra;
        extra = lerp(fromExtra, target, progress);
        const { weighted, total, reference } = residual(extra);
        contributions.update(weighted.map((weight, index) => ({ x: contributionX[index], y: .19, height: weight * 2.9 })));
        comparison.update([...weighted.map(weight => ({ x: comparisonX[0], height: weight * 2.9 })),
          { x: comparisonX[1], y: 0, height: reference * 2.9 }].map((block, index) =>
          ({ ...block, y: .19 + (index < 3 ? 2.9 * sum(weighted.slice(0, index)) : 0) })));
        notes = [note([-2.15, .42 + Math.max(...weighted) * 2.9, 0], '三条分支的贡献', progress),
          note([comparisonX[0], .44 + total * 2.9, 0], `合计 ${decimal(total)}`, progress),
          note([comparisonX[1], .44 + reference * 2.9, 0], `单阶段 ${decimal(reference)}`, progress)];
        break;
      }
    }
    const activeResidual = beat.id === check || beat.id === sweep;
    return { notes: limitNotes(notes),
      actors: { ...Object.fromEntries(Object.entries(layers).map(([name, object]) =>
        [name, { object, value: object.scale.y }])),
      packet: conduit.packet, mixture: comparison.meshes[0], reference: comparison.meshes[3] },
      metrics: { layerStates: states, buildFraction: fraction,
        ...(activeResidual ? { extraMinutes: extra, ...residual(extra) } : {}) } };
  } };
}
