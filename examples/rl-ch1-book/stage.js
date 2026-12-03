import { ACCESSIBLE_TABLE, ACTIONS, STATES, STEPS, DEFAULTS, PRESETS, solve as distribution } from './model.js';
import { createCoralBoard, ramp } from '../../kit/coral-book-4d.js';

const clamp = x => Math.max(0, Math.min(1, x));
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
    policy: snapshot.policy[i].map((prob, act) => ({ action: act, prob })).filter(x => x.prob > .01),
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
  const maxArr = Math.max(...arrival);
  const tied = arrival.reduce((acc, v, i) => (Math.abs(v - maxArr) < 1e-6 ? [...acc, i] : acc), []);
  const end = tied[0] ?? 0;
  const first = edges[0];
  const note = action && edges.length === 1
    ? ({ boundary: '越界弹回', wall: '撞墙弹回', stay: '原地停留' }[first.kind] || 's' + (action.from + 1) + ' + a' + (action.action + 1) + ' →') + ' s' + (end + 1)
    : action ? edges.map(e => 's' + (e.to + 1) + ' · ' + e.mass.toFixed(2)).join(' ／ ')
    : tied.length > 1
      ? 'd' + '₀₁₂₃₄₅₆'[step + 1] + ': ' + tied.map(i => 's' + (i + 1) + '=' + arrival[i].toFixed(2)).join(' · ')
      : 'd' + '₀₁₂₃₄₅₆'[step + 1] + '(s' + (end + 1) + ') = ' + arrival[end].toFixed(2);
  const focusIdx = selected >= 0 ? selected : end;
  const contrib = [];
  for (const e of edges) {
    if (e.to === focusIdx && e.mass > 1e-6) {
      const idx = contrib.findIndex(c => c.from === e.from);
      if (idx >= 0) contrib[idx].mass += e.mass;
      else contrib.push({ from: e.from, mass: e.mass });
    }
  }
  const eqTerms = contrib.map(c => c.mass.toFixed(2) + '(s' + (c.from + 1) + ')');
  let equation = '';
  if (action) {
    equation = 's' + (action.from + 1) + ' + a' + (action.action + 1) + ' → ' +
      edges.map(e => e.mass.toFixed(2) + '(s' + (e.to + 1) + ')').join(' + ');
  } else if (time === 0 && (!ghost || Math.abs(tiles[focusIdx].mass - tiles[focusIdx].base) <= 0.004)) {
    const initIdx = selected >= 0 ? selected : 0;
    equation = '初始分布：d₀(s' + (initIdx + 1) + ') = ' + tiles[initIdx].mass.toFixed(2);
  } else if (eqTerms.length || (ghost && Math.abs(tiles[focusIdx].mass - tiles[focusIdx].base) > 0.004)) {
    const currVal = tiles[focusIdx].mass;
    const rhs = eqTerms.length ? eqTerms.join(' + ') + ' → ' + currVal.toFixed(2) : currVal.toFixed(2);
    equation = 'd' + '₀₁₂₃₄₅₆'[step + 1] + '(s' + (focusIdx + 1) + ') = ' + rhs;
    if (ghost) {
      const baseVal = tiles[focusIdx].base;
      const diff = currVal - baseVal;
      if (Math.abs(diff) > 0.004) {
        const sign = diff > 0 ? '+' : '−';
        equation += ' ｜ 对照 ' + baseVal.toFixed(2) + ' · Δ ' + sign + Math.abs(diff).toFixed(2);
      }
    }
  }
  return { tiles, routes, end, note, equation, ghostActive: Boolean(ghost),
    noteAlpha: ramp(u, .72, .81) * (action || step === STEPS - 1 ? 1 : 1 - ramp(u, .96, 1)),
    step, u, phase, phaseName: phase === 1 && rebound ? '撞击与反弹' : phases[phase],
    airborne: sum(edges.map(e => e.mass)) * airborne, deckMass: sum(tiles.map(t => t.mass)) };
}

export { STEPS as DURATION, DEFAULTS, PRESETS };
export function solve(params, time) {
  return evaluateStep(distribution(params, 0), distribution(DEFAULTS, 0), time, null, -1, true);
}

export function createStage(host, handlers) {
  let params = { ...DEFAULTS }, snapshot = distribution(params);
  const defaultBaseline = snapshot;
  let baseline = defaultBaseline;
  let customBaseline = false;
  const board = createCoralBoard(host, STATES, ACTIONS, handlers);
  let selected = -1;
  return {
    duration: STEPS, phases, board,
    get snapshot() { return snapshot; },
    get baselineSnapshot() { return baseline; },
    get isCustomBaseline() { return customBaseline; },
    getParams() { return { ...params }; },
    pinBaseline() { baseline = snapshot; customBaseline = true; },
    resetBaseline() { baseline = defaultBaseline; customBaseline = false; },
    divergenceStep() {
      for (let k = 0; k <= STEPS; k++) {
        for (let i = 0; i < STATES.length; i++) {
          if (Math.abs(snapshot.distributions[k][i] - baseline.distributions[k][i]) > 1e-4) return k;
        }
      }
      return null;
    },
    focusTile(i) {
      const s = STATES[i];
      if (s) board.focusOn([s.x, 0.38, s.z]);
    },
    allows(from, action) {
      const row = snapshot.locked[from];
      return row?.[action] === false;
    },
    setParams(patch) { params = { ...params, ...patch }; snapshot = distribution(params); },
    select: index => { selected = index; },
    evaluate(time, action, ghost) {
      return evaluateStep(snapshot, baseline, time, action, selected, ghost);
    },
    dispose() { board.dispose(); },
  };
}
