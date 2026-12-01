const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

export const PITCH = 2.15;
export const STEPS = 6;
export const DURATION = STEPS;
export const ACTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0], [0, 0]];
export const STATES = Array.from({ length: 9 }, (_, i) => ({
  id: i + 1,
  x: (i % 3 - 1) * PITCH,
  z: (Math.floor(i / 3) - 1) * PITCH,
  hazard: i === 5 || i === 6,
}));
export const ACCESSIBLE_TABLE = [
  '12411', '23512', '33623', '15744', '26845', '36956', '48777', '59878', '69989',
].map((row) => Array.from(row, Number));
export const WALL_TABLE = ACCESSIBLE_TABLE.map((row, i) =>
  row.map((id) => STATES[i].hazard || STATES[id - 1].hazard ? i + 1 : id));

export const DEFAULTS = {
  pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', restrictedA1: false,
  trapCycle: false, policyOverrides: {}, startState: null,
};
export const PRESETS = {
  default: {},
  wall: { forbiddenMode: 'wall' },
  trap: { trapCycle: true },
  wind: { pRight: 1, windProb: 0.35 },
};

const BASE_ACTION = [null, 2, 3, 1, 2, 2, 1, 1, 4];
const unit = (x) => clamp(x, 0, 1);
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

export function solve(params = DEFAULTS) {
  const startState = STATES[params.startState - 1]?.id ?? 1;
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

  return { pRight, windProb, wall, restrictedA1: Boolean(params.restrictedA1),
    trapCycle: Boolean(params.trapCycle), startState, locked, policy, transitionTable,
    environment, kernel, distributions, transitions };
}
