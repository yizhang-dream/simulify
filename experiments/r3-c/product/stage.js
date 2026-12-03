import * as THREE from 'three';
import { ramp } from '../../r2-unified/kit/dimensify-4d.js';
import { conditionalTail, contributions, countTerms, observedAt, requestedDelta, sweepElapsed, tail } from './model.js';

const axisStart = -3.35;
const axisSpan = 6.7;
const graphX = elapsed => axisStart + axisSpan * elapsed / 60;
const graphY = probability => .05 + 2.65 * probability;
const colors = ['muted', 'puck', 'hazard'];

function group(parent) {
  const node = new THREE.Group();
  parent.add(node);
  return node;
}

function block(parent, paint, size, center) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), paint);
  mesh.position.fromArray(center);
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, paint, radius, height, center) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 42), paint);
  mesh.position.fromArray(center);
  parent.add(mesh);
  return mesh;
}

function curveSolid(parent, paint, sample) {
  const points = Array.from({ length: 61 }, (_, elapsed) => new THREE.Vector3(graphX(elapsed), graphY(sample(elapsed)), 0));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 90, .065, 8, false), paint);
  parent.add(mesh);
  return mesh;
}

function note(x, y, z, text) {
  return { pos: [x, y, z], text };
}

function visibleStats(root) {
  let solidCount = 0, rawLineCount = 0;
  root.traverseVisible(object => {
    if (object.isLine) rawLineCount += 1;
    else if (object.isMesh) solidCount += 1;
  });
  return { solidCount, rawLineCount };
}

export function buildRepairStage(stage, root) {
  const paint = Object.fromEntries(['paper', 'muted', 'puck', 'accent', 'hazard']
    .map(name => [name, stage.material(name)]));
  const actors = Object.fromEntries(['chain', 'singleClock', 'eventRail', 'tailCurve', 'weightBars',
    'posteriorFrame', 'nestedWindows', 'mixtureBars', 'sweepCursor'].map(name => [name, group(root)]));
  const platforms = [-2.45, 0, 2.45];
  const settled = countTerms(observedAt);
  const weightedTerms = contributions(requestedDelta);

  block(actors.chain, paint.paper, [7.5, .14, 1.6], [0, -.2, 0]);
  const stations = platforms.map((x, index) => {
    const station = group(actors.chain);
    station.position.x = x;
    block(station, paint[colors[index]], [1.63, .52, 1.11], [0, .12, 0]);
    cylinder(station, paint.paper, .34, .15, [0, .46, 0]);
    cylinder(station, paint[colors[index]], .25, .12, [0, .58, 0]);
    return station;
  });

  const single = actors.singleClock;
  block(single, paint.paper, [7.25, .18, .8], [0, -.13, 0]);
  curveSolid(single, paint.accent, elapsed => tail(elapsed, 1));
  const clock = cylinder(single, paint.hazard, .17, .24, [0, .2, 0]);

  block(actors.eventRail, paint.muted, [7.25, .13, .52], [0, .05, 1.52]);
  const eventPosts = platforms.map(x => block(actors.eventRail, paint.accent, [.18, .48, .59], [x, .32, 1.52]));
  const eventMarker = cylinder(actors.eventRail, paint.hazard, .22, .22, [0, .23, 1.52]);

  const graph = actors.tailCurve;
  block(graph, paint.paper, [7.3, .13, 1.1], [0, -.11, 0]);
  const completeCurve = curveSolid(graph, paint.accent, elapsed => tail(elapsed));
  const conditionalCurve = curveSolid(graph, paint.accent, elapsed => conditionalTail(elapsed));
  const integralMarker = cylinder(graph, paint.hazard, .14, .19, [0, .15, 0]);

  function makeBars(parent, widths, heights) {
    block(parent, paint.paper, [7.2, .14, 1.65], [0, -.11, 0]);
    return platforms.map((x, index) => {
      const mesh = block(parent, paint[colors[index]], [widths[index], 1, 1.05], [x, heights[index] / 2, 0]);
      mesh.scale.y = heights[index];
      return mesh;
    });
  }
  const bars = makeBars(actors.weightBars, [1.35, 1.35, 1.35], settled);
  block(actors.posteriorFrame, paint.accent, [7.25, .17, .26], [0, .13, 1.33]);
  platforms.forEach(x => block(actors.posteriorFrame, paint.accent, [.13, .36, .26], [x, .3, 1.33]));

  const nested = actors.nestedWindows;
  block(nested, paint.muted, [6.6, .22, 1.88], [0, -.02, 0]);
  const rangeOuter = block(nested, paint.puck, [5.58, .21, 1.2], [.51, .19, 0]);
  const rangeInner = block(nested, paint.hazard, [3.05, .25, .65], [1.775, .43, 0]);
  const mixture = makeBars(actors.mixtureBars, [1.35, 1.35, 1.35], weightedTerms.map(term => term * 18));

  const cursor = actors.sweepCursor;
  cylinder(cursor, paint.hazard, .15, .24, [0, 0, 0]);
  const stem = block(cursor, paint.puck, [.09, 1, .09], [0, 0, 0]);

  return {
    render(time, { beat, params }) {
      const { id, activeActors } = beat;
      for (const [name, actor] of Object.entries(actors)) actor.visible = activeActors.includes(name);
      const notes = [];
      const delta = params.delta;
      if (id === 'series' || id === 'count') {
        stations.forEach((station, index) => {
          station.position.y = id === 'series' ? .34 * Math.sin(Math.PI * ramp(time, index * .16, .72 + index * .12)) : 0;
          notes.push(note(station.position.x, 1.15 + station.position.y, -.05, `阶段 ${index + 1}`));
        });
      }
      if (id === 'exponential') {
        const elapsed = 6 + 26 * time;
        clock.position.set(graphX(elapsed), graphY(tail(elapsed, 1)), 0);
        notes.push(note(-2.08, 2.4, 0, '单阶段存活率'), note(clock.position.x, clock.position.y + .5, 0, `${elapsed.toFixed(1)} 分`));
      }
      if (id === 'count') {
        const position = -3.1 + 5.8 * time;
        eventPosts.forEach(post => { post.scale.y = post.position.x <= position ? 1 : .22; });
        eventMarker.position.x = position;
      }
      if (id === 'erlang' || id === 'sweep') {
        const sweep = id === 'sweep';
        const elapsed = sweep ? sweepElapsed(delta, time) : 11 + 30 * time;
        const probability = sweep ? conditionalTail(elapsed) : tail(elapsed);
        completeCurve.visible = !sweep;
        integralMarker.visible = !sweep;
        conditionalCurve.visible = sweep;
        integralMarker.position.set(graphX(elapsed), graphY(probability), 0);
        cursor.position.set(graphX(elapsed), graphY(probability), 0);
        stem.scale.y = 2.65 * probability;
        stem.position.y = -stem.scale.y / 2;
        notes.push(note(-2.0, 2.65, 0, sweep ? '从第 20 分钟计时' : '三阶段存活曲线'),
          note(graphX(elapsed), graphY(probability) + .48, 0, `${(100 * probability).toFixed(2)}%`));
      }
      if (id === 'denominator' || id === 'posterior' || id === 'mixture') {
        const isMixture = id === 'mixture';
        const isPosterior = id === 'posterior';
        const heights = isMixture ? weightedTerms.map(term => term * 18) : settled;
        const labels = isMixture ? ['e⁻²', '6/5 · e⁻²', '2/5 · e⁻²'] : isPosterior ? ['1/5', '2/5', '2/5'] : ['e⁻²', '2e⁻²', '2e⁻²'];
        (isMixture ? mixture : bars).forEach((bar, index) => {
          const height = heights[index] * (.30 + .70 * ramp(time, index * .08, .8));
          bar.scale.y = height;
          bar.position.y = height / 2;
          notes.push(note(bar.position.x, height + .55, 0, labels[index]));
        });
      }
      if (id === 'numerator') {
        rangeOuter.scale.x = .7 + .3 * time;
        rangeInner.scale.x = .36 + .64 * time;
        notes.push(note(-1.6, .95, 0, 'T > 20'), note(2.1, 1.2, 0, 'T > 40'));
      }
      return { actors, notes, metrics: { sceneStats: visibleStats(root), conditionalTail: conditionalTail(delta) } };
    },
  };
}
