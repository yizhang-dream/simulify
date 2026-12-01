import { clamp, createSimModel } from '../../kit/model-core.js';

export const PITCH = 2.15;
export const DURATION = 28;
export const STEPS = 6;
export const FLOOR_Y = -0.42;
export const DECK_Y = 0.04;
export const ACTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0], [0, 0]];
export const STATES = Array.from({ length: 9 }, (_, i) => ({
  id: i + 1,
  x: (i % 3 - 1) * PITCH,
  z: (Math.floor(i / 3) - 1) * PITCH,
  hazard: i === 5 || i === 6,
}));
export const BEATS = [
  { id: 'actions', label: '状态动作', start: 0, end: 6 },
  { id: 'environment', label: '转移规则', start: 6, end: 13 },
  { id: 'policy', label: '全场策略', start: 13, end: 20 },
  { id: 'distribution', label: '概率演化', start: 20, end: 28 },
];
export const ACCESSIBLE_TABLE = [
  '12411', '23512', '33623', '15744', '26845', '36956', '48777', '59878', '69989',
].map((row) => Array.from(row, Number));
export const WALL_TABLE = ACCESSIBLE_TABLE.map((row, i) =>
  row.map((id) => STATES[i].hazard || STATES[id - 1].hazard ? i + 1 : id));

export const DEFAULTS = {
  pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', restrictedA1: false,
  trapCycle: false, policyOverrides: {}, stepOverride: null, layerExplode: 1, startState: null,
};
export const PRESETS = {
  default: {},
  wall: { forbiddenMode: 'wall' },
  trap: { trapCycle: true },
  wind: { pRight: 1, windProb: 0.35 },
};
export const STARTS = [1, 3, 7];

const BASE_ACTION = [null, 2, 3, 1, 2, 2, 1, 1, 4];
const unit = (x) => clamp(x, 0, 1);
const smooth = (x) => { const t = unit(x); return t * t * (3 - 2 * t); };
const numberOr = (value, fallback) => Number.isFinite(value) ? value : fallback;
const zero = () => Array(9).fill(0);

function policyRow(index, params, locked, pRight) {
  const override = params.policyOverrides?.[index + 1];
  const baseAction = index === 4 && params.trapCycle ? 0 : BASE_ACTION[index];
  let row = index === 0 ? [0, pRight, 1 - pRight, 0, 0]
    : ACTIONS.map((_, action) => Number(action === baseAction));
  if (Array.isArray(override) && override.length === ACTIONS.length) row = override;
  row = ACTIONS.map((_, action) => locked[action] ? 0 : unit(numberOr(row[action], 0)));
  const sum = row.reduce((total, value) => total + value, 0);
  return sum ? row.map((value) => value / sum) : [0, 0, 0, 0, 1];
}

function outcomes(index, action, table, wall, w) {
  const source = STATES[index];
  const intended = ACCESSIBLE_TABLE[index][action] - 1;
  const to = table[index][action] - 1;
  let kind = 'move';
  if (to === index) {
    kind = action === 4 || (wall && source.hazard) ? 'stay'
      : intended === index ? 'boundary' : 'wall';
  }
  const ordinary = { to, probability: 1, kind };
  if (action !== 1 || !w || index % 3 === 2 || index >= 6 || (wall && source.hazard)) return [ordinary];
  const diagonal = index + 4;
  if (wall && STATES[diagonal].hazard) return [ordinary];
  return [{ ...ordinary, probability: 1 - w }, { to: diagonal, probability: w, kind: 'wind' }];
}

// Radius along the well slope, measured from the pod center.
function groundAt(state, distance) {
  return state.hazard ? FLOOR_Y + (DECK_Y - FLOOR_Y) * smooth((distance - 0.29) / 0.39) : DECK_Y;
}

function roverCenter(state) {
  // The target has a docking spot beside the lighthouse pedestal.
  return state.id === 9 ? [state.x - 0.43, state.z + 0.43] : [state.x, state.z];
}

function pathPoint(edge, phase) {
  const from = STATES[edge.from];
  const to = STATES[edge.to];
  const [x0, z0] = roverCenter(from);
  const [x1, z1] = roverCenter(to);
  if (edge.kind === 'stay') return [x0, groundAt(from, 0), z0];
  if (edge.to === edge.from) {
    const [dx, dz] = ACTIONS[edge.action];
    const bounce = Math.sin(Math.PI * phase);
    const reach = edge.kind === 'wall' ? 1.31 : 0.78;
    return [x0 + dx * reach * bounce, groundAt(from, reach * bounce) + 0.12 * bounce ** 2,
      z0 + dz * reach * bounce];
  }
  const x = x0 + (x1 - x0) * phase;
  const z = z0 + (z1 - z0) * (edge.kind === 'wind' ? smooth((phase - 0.20) / 0.80) : phase);
  const y = Math.min(groundAt(from, Math.hypot(x - from.x, z - from.z)),
    groundAt(to, Math.hypot(to.x - x, to.z - z)));
  return [x, y + (edge.kind === 'wind' ? 0.18 : 0.025) * Math.sin(Math.PI * phase), z];
}

function probePose(edge, phase) {
  const position = pathPoint(edge, phase);
  // At the impact apex use the incoming heading.
  const direction = pathPoint(edge, Math.min(1, phase + 0.005))
    .map((coordinate, axis) => coordinate - pathPoint(edge, Math.max(0, phase - 0.005))[axis]);
  const [dx, dz] = ACTIONS[edge.action];
  if (Math.hypot(direction[0], direction[2]) < 1e-8) {
    direction[0] = dx;
    direction[2] = dz;
  }
  return { position, direction, edge };
}

function routeFrom(edges, start) {
  const route = [];
  for (let i = 0, from = start; i < STEPS; i++) {
    const edge = edges[from].reduce((best, next) => next.probability > best.probability ? next : best);
    route.push(edge);
    from = edge.to;
  }
  return route;
}

function demonstration(tau, table, wall, windProb) {
  const from = tau < 8.6 || tau >= 11.4 ? 0 : 4;
  const action = tau < 8.6 ? 0 : 1;
  const gust = tau >= 11.4;
  const branches = outcomes(from, action, table, wall, gust ? windProb || 0.35 : windProb);
  const edge = { from, action, ...branches.at(gust ? -1 : 0) };
  const [begin, end] = tau < 8.6 ? [6, 8.6] : gust ? [11.4, 13] : [8.6, 11.4];
  return { ...probePose(edge, smooth((tau - begin) / (end - begin))), branches };
}

export function solve(params, t) {
  const tau = clamp(t, 0, DURATION);
  const beatIndex = BEATS.findIndex(({ end }, i) => tau < end || i === BEATS.length - 1);
  const beat = BEATS[beatIndex];
  const beatPhase = (tau - beat.start) / (beat.end - beat.start);
  const chapterRun = Math.min(2, Math.floor(beatPhase * 3));
  const startState = STATES[params.startState - 1]?.id ?? (beatIndex === 2 ? STARTS[chapterRun] : 1);
  const distributionStep = tau < 23 ? (tau - 20) / 3
    : tau < 24.5 ? 1 + (tau - 23) / 1.5 : 2 + 4 * (tau - 24.5) / 3.5;
  const timelineStep = beatIndex === 3 ? distributionStep
    : beatIndex === 2 ? Math.min(4, (beatPhase * 3 - chapterRun) * 5) : 0;
  const u = clamp(numberOr(params.stepOverride, timelineStep), 0, STEPS);
  const step = Math.floor(u);
  const phase = u - step;
  const wall = params.forbiddenMode === 'wall';
  const windProb = clamp(numberOr(params.windProb, 0), 0, 0.8);
  const pRight = unit(numberOr(params.pRight, 0.5));
  const transitionTable = wall ? WALL_TABLE : ACCESSIBLE_TABLE;
  const locked = STATES.map((_, i) => ACTIONS.map((__, j) => Boolean(params.restrictedA1 && i === 0 && (j === 0 || j === 3))));
  const policy = STATES.map((_, i) => policyRow(i, params, locked[i], pRight));
  const environment = STATES.map((_, i) => ACTIONS.map((__, a) => outcomes(i, a, transitionTable, wall, windProb)));
  const kernel = STATES.map(() => zero());
  const edges = environment.map((actions, from) => actions.flatMap((branches, action) =>
    branches.map((branch) => {
      const probability = branch.probability * policy[from][action];
      kernel[from][branch.to] += probability;
      return { ...branch, from, action, probability };
    }).filter(({ probability }) => probability > 0)));

  const distributions = [STATES.map(({ id }) => Number(id === startState))];
  const transitions = [];
  for (let k = 0; k < STEPS; k++) {
    const next = zero();
    const active = distributions[k].flatMap((mass, from) => mass > 0
      ? edges[from].map((edge) => ({ ...edge, mass: mass * edge.probability })) : []);
    for (const { to, mass } of active) next[to] += mass;
    transitions.push(active);
    distributions.push(next);
  }

  // Bernstein weights partition each edge's mass into source, transit, and arrival.
  const activeTransitions = transitions[step] ?? [];
  const vesselFill = distributions[step].map((mass) => mass * (1 - phase) ** 2);
  const inTransit = activeTransitions.map((edge) => {
    vesselFill[edge.to] += edge.mass * phase ** 2;
    const transit = edge.mass * 2 * phase * (1 - phase);
    if (edge.kind === 'stay') vesselFill[edge.to] += transit;
    return { ...edge, mass: edge.kind === 'stay' ? 0 : transit };
  });
  const probePath = routeFrom(edges, startState - 1);
  const demo = beatIndex === 1 ? demonstration(tau, transitionTable, wall, windProb) : null;
  const probe = demo ?? probePose(probePath[Math.min(step, STEPS - 1)], step === STEPS ? 1 : phase);
  const ghosts = activeTransitions.filter(({ from, to, action, kind }) =>
    from !== probe.edge.from || to !== probe.edge.to || action !== probe.edge.action || kind !== probe.edge.kind)
    .map((edge) => probePose(edge, phase));

  return {
    tau, beatIndex, beatPhase, step, phase, u, pRight, windProb, wall, restrictedA1: Boolean(params.restrictedA1),
    trapCycle: Boolean(params.trapCycle), startState, demo,
    wallLift: wall ? (beatIndex === 1 ? smooth((tau - 8.6) / 1.3) : 1) : 0,
    layerExplode: clamp(numberOr(params.layerExplode, 1), 0.82, 1.35),
    locked, policy, transitionTable, environment, kernel, distributions, transitions,
    activeTransitions, vesselFill, inTransit, probePath, probe, ghosts,
    trails: beatIndex === 2 ? (params.startState ? [startState] : STARTS.slice(0, chapterRun + 1))
      .map((id) => ({ id, points: routeFrom(edges, id - 1).slice(0, 4).flatMap((edge) =>
        Array.from({ length: 13 }, (_, i) => pathPoint(edge, i / 12))) })) : [],
  };
}

const near = (a, b) => Math.abs(a - b) < 1e-10;
const sum = (row) => row.reduce((a, b) => a + b, 0);
const valid = (row) => row.every((p) => p >= 0 && Number.isFinite(p)) && near(sum(row), 1);

const falsifyCases = [
  {
    name: 'Probability stays non-negative and conserved',
    run(evaluate) {
      evaluate(0);
      let checked = 0;
      for (const pRight of [0, 0.19, 0.5, 1]) {
        for (const windProb of [0, 0.35, 0.8]) {
          for (const forbiddenMode of ['accessible', 'wall']) {
            for (const stepOverride of [0, 0.23, 1, 1.48, 2.9, 4, 5.99, 6]) {
              const s = evaluate(0, { ...DEFAULTS, pRight, windProb, forbiddenMode, stepOverride });
              if (![...s.kernel, ...s.distributions, [...s.vesselFill, ...s.inTransit.map(({ mass }) => mass)]].every(valid)) {
                return { passed: false, detail: 'A kernel, distribution, or conserved frame was invalid.' };
              }
              checked++;
            }
          }
        }
      }
      const [, split, reunion, , , , finish] = evaluate(0, DEFAULTS).distributions;
      return { passed: checked === 192 && near(split[1], 0.5) && near(split[3], 0.5)
        && near(reunion[4], 1) && near(finish[8], 1), detail: checked + ' conserved frames and three textbook milestones' };
    },
  },
  {
    name: 'Wall redirects the s5 right action',
    params: PRESETS.wall,
    run(evaluate) {
      evaluate(0);
      const open = evaluate(0, DEFAULTS);
      const wall = evaluate(0, { ...DEFAULTS, ...PRESETS.wall });
      const baseMetric = open.environment[4][1][0].to + 1;
      const mutantMetric = wall.environment[4][1][0].to + 1;
      return { passed: baseMetric === 6 && mutantMetric === 5, baseMetric, mutantMetric };
    },
  },
  {
    name: 'The s2–s5 cycle prevents arrival at s9',
    params: PRESETS.trap,
    run(evaluate) {
      evaluate(0);
      const baseMetric = evaluate(0, DEFAULTS).distributions[6][8];
      const trapped = evaluate(0, { ...DEFAULTS, trapCycle: true });
      const mutantMetric = trapped.distributions[6][8];
      return { passed: near(baseMetric, 1) && near(mutantMetric, 0)
        && near(trapped.distributions[6][4], 1) && near(trapped.distributions[5][1], 1), baseMetric, mutantMetric };
    },
  },
  {
    name: 'Crosswind splits a deterministic right action',
    params: PRESETS.wind,
    run(evaluate) {
      evaluate(0);
      const calm = evaluate(0, { ...DEFAULTS, pRight: 1 });
      const gust = evaluate(0, { ...DEFAULTS, pRight: 1, windProb: 0.35 });
      const row = gust.distributions[1];
      return { passed: near(calm.distributions[1][1], 1) && near(row[1], 0.65) && near(row[4], 0.35)
        && row.filter((p) => p > 0).length === 2, baseMetric: calm.distributions[1][1], mutantMetric: row[1] };
    },
  },
];

export function createModel(clock) {
  return createSimModel({ clock, params: DEFAULTS, solve, falsifyCases });
}


