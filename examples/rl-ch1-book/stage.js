import { ACCESSIBLE_TABLE, ACTIONS, STATES, STEPS, DEFAULTS, PRESETS, solve as distribution, createModel } from '../rl-ch1-p1/model.js';
import { createCoralBoard } from '../../kit/coral-book-4d.js';

const clamp = x => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => {
  const f = clamp((x - a) / (b - a));
  return f * f * (3 - 2 * f);
};
const sum = row => row.reduce((a, b) => a + b, 0);
export const phases = ['展开动作弧线', '实体跃迁', '落点反馈', '概率柱生长'];

// Each edge carries a share of the source mass. Outgoing, airborne and
// deposited shares form a partition of unity even during a self-loop.
export function evaluateStep(snapshot, baseline, time, action, selected, ghost) {
  const step = Math.min(STEPS - 1, Math.floor(time));
  const u = action ? action.u : time - step;
  const start = action ? STATES.map((_, i) => Number(i === action.from)) : snapshot.distributions[step];
  const edges = action ? snapshot.environment[action.from][action.action].map(branch => ({
    ...branch, from: action.from, action: action.action, mass: branch.probability,
  })) : snapshot.transitions[step];
  const drain = ramp(u, .20, .65), deposit = ramp(u, .68, .98);
  const airborne = drain - deposit, flight = ramp(u, .22, .65);
  const arrival = STATES.map(() => 0);
  for (const edge of edges) arrival[edge.to] += edge.mass;
  const involved = new Set(action ? [action.from, ...edges.map(e => e.to)] : []);
  for (const e of edges) {
    if (e.kind === 'wall') involved.add(ACCESSIBLE_TABLE[e.from][e.action] - 1);
  }
  let baseStart = baseline.distributions[step], baseEnd = baseline.distributions[step + 1];
  if (action && ghost) {
    baseStart = start;
    baseEnd = STATES.map(() => 0);
    for (const e of baseline.environment[action.from][action.action]) baseEnd[e.to] += e.probability;
  }
  const rebound = edges.some(e => ['boundary', 'wall'].includes(e.kind));
  const phase = u < .22 ? 0 : u < .65 ? 1 : u < .82 ? 2 : 3;
  const spring = clamp((u - .65) / .17);
  const tiles = STATES.map(({ hazard }, i) => ({
    mass: start[i] * (1 - drain) + arrival[i] * deposit,
    base: ghost ? baseStart[i] * (1 - drain) + baseEnd[i] * deposit : 0,
    lift: Number(snapshot.wall && hazard),
    alpha: action && !involved.has(i) ? .24 : 1,
    dip: arrival[i] ? -.06 * Math.sin(2 * Math.PI * spring) * (1 - spring) ** 2 * 2 : 0,
    ring: arrival[i] ? Math.sin(Math.PI * clamp((u - .65) / .25)) : 0,
    focus: Number(selected === i),
  }));
  const routes = edges.map(e => ({
    ...e, key: [e.from, e.action, e.to, e.kind].join('-'),
    draw: ramp(u, 0, .22), opacity: 1 - ramp(u, .80, 1),
    flight, load: e.mass * airborne,
    impact: ['wall', 'boundary'].includes(e.kind) ? Math.max(0, 1 - Math.abs(flight - .5) * 7) : 0,
  }));
  // The wind branch acquires its volume from its sibling after launch.
  // Before the fork there is just one visible carrier for this chosen action.
  for (const branch of routes.filter(e => e.kind === 'wind')) {
    const parent = routes.find(e => e !== branch && e.from === branch.from && e.action === branch.action);
    const sharedLoad = branch.load * (1 - ramp(flight, .24, .48));
    parent.load += sharedLoad;
    branch.load -= sharedLoad;
    branch.parentKind = parent.kind;
    branch.key += '-' + parent.kind;
  }
  const end = arrival.indexOf(Math.max(...arrival));
  const first = edges[0];
  const note = action && edges.length === 1
    ? ({ boundary: '越界弹回', wall: '撞墙弹回', stay: '原地停留' }[first.kind] || 's' + (action.from + 1) + ' + a' + (action.action + 1) + ' →') + ' s' + (end + 1)
    : action ? edges.map(e => 's' + (e.to + 1) + ' · ' + e.mass.toFixed(2)).join(' ／ ')
    : 'd' + '₀₁₂₃₄₅₆'[step + 1] + '(s' + (end + 1) + ') = ' + arrival[end].toFixed(2);
  return { tiles, routes, end, note, noteAlpha: ramp(u, .72, .81) * (action || step === STEPS - 1 ? 1 : 1 - ramp(u, .96, 1)),
    step, u, phase, phaseName: phase === 1 && rebound ? '撞击与反弹' : phases[phase],
    airborne: sum(edges.map(e => e.mass)) * airborne, deckMass: sum(tiles.map(t => t.mass)) };
}

export { STEPS as DURATION, DEFAULTS, PRESETS };
export function solve(params, time) {
  return evaluateStep(distribution(params, 0), distribution(DEFAULTS, 0), time, null, -1, true);
}

export function createStage(host) {
  const model = createModel();
  const baseline = model.getSnapshot();
  const board = createCoralBoard(host, STATES, ACTIONS);
  let selected = -1;
  return {
    duration: STEPS, phases, board,
    get snapshot() { return model.getSnapshot(); },
    allows(from, action) {
      const row = model.getSnapshot().locked[from];
      return row?.[action] === false;
    },
    setParams: patch => model.setParams(patch),
    select: index => { selected = index; },
    evaluate(time, action, ghost) {
      return evaluateStep(model.getSnapshot(), baseline, time, action, selected, ghost);
    },
    dispose() { board.dispose(); model.dispose(); },
  };
}
