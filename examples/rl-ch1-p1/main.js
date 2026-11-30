import { ChartCard } from '../../kit/chart-card.js';
import { mountViewCube } from '../../kit/layout-shell.js';
import { LinkBus } from '../../kit/link-bus.js';
import { renderTex } from '../../kit/live-maths.js';
import { SimulationTape, SpacetimeClock } from '../../kit/spacetime.js';
import { exposeTestHooks, mountTimelineBar, parseUrlState } from '../../kit/timeline-director.js';
import { ACTIONS, BEATS, createModel, DEFAULTS, DURATION, PRESETS, STARTS, STATES, STEPS } from './model.js';
import { mountApparatus } from './scene.js';

const byId = (id) => document.getElementById(id);
const clock = new SpacetimeClock({ duration: DURATION, beats: BEATS });
const url = parseUrlState(location.search);
const requestedBeat = typeof url.stage === 'number' ? BEATS[url.stage - 1] : BEATS.find(({ id }) => id === url.stage);
const presetName = new URLSearchParams(location.search).get('preset');
const presetDetails = {
  default: ['表 1.2 默认分合', 21.5],
  wall: ['禁区升墙阻挡', 10.5],
  trap: ['策略 2-循环死锁', 25],
  wind: ['确定策略 + 阵风', 22.5],
};
const initialPreset = Object.hasOwn(PRESETS, presetName) ? presetName : 'default';
clock.seek(url.t ?? (url.end ? DURATION : requestedBeat?.start ?? (presetName ? presetDetails[initialPreset][1] : 0)));
const model = createModel(clock);
const links = new LinkBus();
const tape = new SimulationTape();
let ghost = null;
let selectedAction = null;
let activePreset = initialPreset;

function captureGhost(distributions, label) {
  tape.clear();
  distributions.forEach((row, step) => tape.record(step, row));
  ghost = tape.captureGhost(label);
}

function applyPreset(name, navigate) {
  if (name === 'default') {
    if (navigate) captureGhost(model.getSnapshot().distributions, '变更前');
  } else {
    captureGhost(model.evaluate(0, DEFAULTS).distributions, '表 1.2');
  }
  activePreset = name;
  selectedAction = null;
  links.select(null, 'preset');
  model.setParams({ ...DEFAULTS, ...PRESETS[name] });
  if (navigate) {
    clock.pause();
    clock.seek(presetDetails[name][1]);
  }
}

function editPolicy(state, action) {
  const { policy, locked } = model.getSnapshot();
  const i = state - 1;
  if (locked[i][action]) return;
  const row = policy[i];
  const value = row[action] < 0.49 ? 0.5 : row[action] < 0.99 ? 1 : 0;
  const remainder = row.reduce((total, p, a) => total + (a === action ? 0 : p), 0);
  const fallback = action !== 4 ? 4 : locked[i].findIndex((blocked, a) => a !== action && !blocked);
  const edit = row.map((p, a) => a === action ? value
    : (1 - value) * (remainder > 0 ? p / remainder : Number(a === fallback)));
  captureGhost(model.getSnapshot().distributions, '变更前');
  activePreset = null;
  selectedAction = action;
  links.select(String(state), 'policy');
  model.setParams({ policyOverrides: { ...model.getParams().policyOverrides, [state]: edit } });
}

applyPreset(initialPreset, false);
const { stage, choreographer, update } = await mountApparatus(byId('stage-canvas'), byId('state-badges'), links, editPolicy);
mountViewCube(byId('views'), stage, {
  showAngles: false, zenShell: document.querySelector('.artboard-shell'),
});
mountTimelineBar(byId('transport'), clock, { lang: 'zh', showStages: false, speeds: [0.5, 1, 2] });
if (url.thumb) document.documentElement.dataset.thumb = '1';
if (url.exportMode) document.documentElement.dataset.export = url.exportMode;

function button(parent, label, action) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', action);
  parent.append(node);
  return node;
}

const chapterButtons = BEATS.map(({ label, start }, i) => button(byId('chapters'), (i + 1) + '. ' + label, () => {
  clock.pause();
  model.setParams({ stepOverride: null });
  clock.seek(start);
}));
const presetButtons = Object.entries(presetDetails).map(([key, [label]]) =>
  [key, button(byId('presets'), label, () => applyPreset(key, true))]);
const startButtons = STARTS.map((state) => button(byId('starts'), 's' + state, () => setStart(state)));

function setStart(state) {
  links.select(String(state), 'start');
  model.setParams({ startState: state });
}

let inspectedState = 1;
byId('use-start').addEventListener('click', () => setStart(inspectedState));
byId('follow').addEventListener('click', () => model.setParams({ stepOverride: null }));
byId('restrictedA1').addEventListener('change', (event) => {
  captureGhost(model.getSnapshot().distributions, '变更前');
  activePreset = null;
  model.setParams({ restrictedA1: event.target.checked });
});
const controls = ['stepOverride', 'pRight', 'windProb', 'layerExplode'].map((key) => {
  const input = byId(key);
  const output = document.querySelector('output[for="' + key + '"]');
  input.addEventListener('pointerdown', () => {
    if (key === 'pRight' || key === 'windProb') captureGhost(model.getSnapshot().distributions, '变更前');
  });
  input.addEventListener('keydown', (event) => {
    if ((key === 'pRight' || key === 'windProb') && /^(Arrow|Home|End|Page)/.test(event.key) && !event.repeat) {
      captureGhost(model.getSnapshot().distributions, '变更前');
    }
  });
  input.addEventListener('input', () => {
    const patch = { [key]: input.valueAsNumber };
    if (key === 'stepOverride') {
      clock.pause();
      if (clock.t < 20.85) clock.seek(20.85);
    } else if (key === 'pRight' || key === 'windProb') {
      if (!ghost) captureGhost(model.getSnapshot().distributions, '变更前');
      activePreset = null;
      if (key === 'pRight') {
        patch.policyOverrides = { ...model.getParams().policyOverrides };
        delete patch.policyOverrides[1];
      }
    }
    model.setParams(patch);
  });
  return { key, input, output };
});

const tabs = ['transition', 'policy'].map((id) => byId(id + '-tab'));
function showTable(index) {
  tabs.forEach((tab, i) => {
    const selected = i === index;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    byId(tab.id.replace('-tab', '-panel')).hidden = !selected;
  });
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => showTable(i));
  tab.addEventListener('keydown', (event) => {
    const target = { ArrowLeft: 1 - i, ArrowRight: 1 - i, Home: 0, End: 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    showTable(target);
    tabs[target].focus();
  });
});

const number = (value) => String(Number(value.toFixed(3)));
function buildTable(name) {
  const table = document.createElement('table');
  table.className = 'textbook-table';
  const titles = ['状态', ...ACTIONS.map((_, i) => 'a' + (i + 1))];
  const header = table.createTHead().insertRow();
  for (const title of titles) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = title;
    header.append(th);
  }
  const body = table.createTBody();
  byId(name + '-panel').append(table);
  return STATES.map(({ id }) => {
    const row = body.insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    button(label, 's' + id, () => {
      selectedAction = null;
      links.select(String(id), 'table');
      syncPanel(model.getSnapshot(), model.getParams());
    });
    row.append(label);
    const cells = ACTIONS.map((_, action) => {
      const cell = row.insertCell();
      const control = button(cell, '', () => {
        selectedAction = action;
        links.select(String(id), name);
        if (name === 'policy') editPolicy(id, action);
        else syncPanel(model.getSnapshot(), model.getParams());
      });
      control.setAttribute('aria-label', 's' + id + '，a' + (action + 1));
      return { cell, control };
    });
    return { row, cells };
  });
}
const transitionRows = buildTable('transition');
const policyRows = buildTable('policy');

const chart = new ChartCard(byId('trend'), { title: '占用概率 · 0–6 步', mode: 'xy' });
const legend = document.createElement('div');
legend.className = 'trend-key';
byId('trend').append(legend);
const metrics = [
  { label: '目标 s9', tone: '#0072b2', width: 2.1, read: (row) => row[8] },
  { label: '禁区 s6+s7', tone: '#a44516', width: 2.1, read: (row) => row[5] + row[6] },
  { label: '单格峰值', tone: '#17765d', width: 3.7, read: (row) => Math.max(...row) },
];
for (const { label, tone } of metrics) {
  const item = document.createElement('span');
  item.style.setProperty('--series-color', tone);
  item.textContent = label;
  legend.append(item);
}
const series = (rows) => metrics.toReversed().map(({ tone, width, read }) => ({
  tone, width, points: rows.map((row, x) => ({ x, y: read(row) })),
}));
const math = byId('math');
const mathLines = Array.from({ length: 3 }, () => math.appendChild(document.createElement('div')));

function setMath(lines) {
  mathLines.forEach((node, i) => {
    const tex = lines[i] ?? '';
    node.hidden = !tex;
    if (tex && node.dataset.formula !== tex) {
      renderTex(tex, node);
      node.dataset.formula = tex;
    }
  });
}

function transitionTex(branches, id, action) {
  return branches.map(({ to, probability }) =>
    'p(s_{' + (to + 1) + '}\\mid s_{' + id + '},a_{' + (action + 1) + '})=' + number(probability));
}

let matrixKey = '';
let lastBeat = -1;
function syncPanel(snapshot, params) {
  const { beatIndex, demo, probe, policy, kernel, step, startState, distributions, inTransit, vesselFill } = snapshot;
  const { from, to } = probe.edge;
  const id = Number(links.selectedId) || from + 1;
  const index = id - 1;
  const action = selectedAction ?? (index === from ? probe.edge.action : policy[index].indexOf(Math.max(...policy[index])));
  const useDemo = demo && index === demo.edge.from && action === demo.edge.action;
  const environment = snapshot.environment.map((row, r) => row.map((branches, a) =>
    demo && r === demo.edge.from && a === demo.edge.action ? demo.branches : branches));
  const branches = environment[index][action];
  const destination = index === from && action === probe.edge.action ? to : branches[0].to;
  const descriptions = [
    snapshot.restrictedA1 ? '上、左拨片锁住。探车在 s1 仍可向右、向下或停留。' : '五个动作拨片从 s1 的底座升起。蓝色向右，橙色向下。',
    demo?.edge.kind === 'boundary' ? '探车向上碰到边界弹簧，退回 s1。'
      : demo?.edge.kind === 'wind' ? '阵风拨动叶片，把向右行驶的探车斜推到 s5。'
        : snapshot.wall ? 's6 的玄武岩塔升起，探车从墙前退回 s5。' : '探车从 s5 向右越过铜桥，驶入 s6 的凹槽。',
    '探车本轮从 s' + startState + ' 出发。虚线留在同一策略走过的路线。',
    activePreset === 'trap' ? 's5 的向上拨片把探车送回 s2，灯塔收不到质量。'
      : snapshot.windProb > 0 ? '策略让探车向右，阵风把一部分质量送进斜向导管。'
        : activePreset === 'default' && startState === 1 ? '质量从 s1 分到 s2、s4，在 s5 汇合，再流向 s9。'
          : '液柱留住已到达的质量，导管中的珠子运送在途质量。',
  ];
  byId('beat-description').textContent = descriptions[beatIndex];
  chapterButtons.forEach((node, i) => {
    if (i === beatIndex) node.setAttribute('aria-current', 'step');
    else node.removeAttribute('aria-current');
  });
  if (beatIndex !== lastBeat) {
    showTable(beatIndex < 2 ? 0 : 1);
    lastBeat = beatIndex;
  }
  presetButtons.forEach(([key, node]) => node.setAttribute('aria-pressed', String(key === activePreset)));
  startButtons.forEach((node, i) => node.setAttribute('aria-pressed', String(STARTS[i] === startState)));

  inspectedState = id;
  byId('math-heading').textContent = '状态 s' + id + ' · 动作 a' + (action + 1);
  const policyEquation = '\\pi(a_{' + (action + 1) + '}\\mid s_{' + id + '})=' + number(policy[index][action]);
  const endStep = Math.min(STEPS, step + 1);
  const kernelTex = 'P_\\pi(s_{' + (destination + 1) + '}\\mid s_{' + id + '})=' + number(kernel[index][destination]);
  const occupancyTex = '\\mu_{' + endStep + '}(s_{' + (destination + 1) + '})=';
  if (beatIndex === 0) {
    setMath([snapshot.restrictedA1 ? '\\mathcal A(s_1)=\\{a_2,a_3,a_5\\}' : '\\mathcal A(s_1)=\\{a_1,a_2,a_3,a_4,a_5\\}', policyEquation]);
  } else if (beatIndex === 1) {
    setMath(transitionTex(useDemo ? demo.branches : branches, id, action));
  } else if (beatIndex === 2) {
    setMath([policyEquation, 'P_\\pi(s\'\\mid s)=\\sum_a\\pi(a\\mid s)p(s\'\\mid s,a)', kernelTex]);
  } else {
    const terms = distributions[Math.max(0, endStep - 1)]
      .map((mass, r) => [mass, kernel[r][destination]]).filter(([mass, p]) => mass > 0 && p > 0)
      .map(([mass, p]) => number(mass) + '\\cdot ' + number(p));
    const substitution = terms.length > 0 && terms.length < 3 ? terms.join('+') + '=' : '';
    setMath([kernelTex, '\\mu_{t+1}(s\')=\\sum_s\\mu_t(s)P_\\pi(s\'\\mid s)',
      occupancyTex + substitution + number(distributions[endStep][destination])]);
  }

  const transit = inTransit.reduce((total, { mass }) => total + mass, 0);
  const mass = byId('mass');
  mass.hidden = beatIndex !== 3;
  mass.textContent = '容器 ' + vesselFill.reduce((a, b) => a + b, 0).toFixed(3)
    + ' + 在途 ' + transit.toFixed(3) + ' = 1.000';

  const nextMatrixKey = JSON.stringify([environment, policy, snapshot.locked]);
  for (const [r, { row, cells }] of transitionRows.entries()) {
    row.dataset.active = String(r === index);
    policyRows[r].row.dataset.active = String(r === index);
    for (const [a, { cell, control }] of cells.entries()) {
      const policyEntry = policyRows[r].cells[a];
      cell.dataset.transition = policyEntry.cell.dataset.transition = String(r === index && a === action);
      if (nextMatrixKey === matrixKey) continue;
      const outcomes = environment[r][a];
      control.replaceChildren(...outcomes.map(({ to, probability }) => {
        const part = document.createElement('span');
        part.className = 'outcome';
        part.textContent = 's' + (to + 1) + (outcomes.length > 1 ? '·' + number(probability).replace(/^0/, '') : '');
        return part;
      }));
      control.setAttribute('aria-label', 's' + (r + 1) + '，a' + (a + 1) + '，' + outcomes
        .map(({ to, probability }) => '到 s' + (to + 1) + ' 的概率 ' + number(probability)).join('，'));
      policyEntry.control.textContent = snapshot.locked[r][a] ? '锁' : number(policy[r][a]);
      policyEntry.control.disabled = snapshot.locked[r][a];
      policyEntry.control.setAttribute('aria-label', '调整 s' + (r + 1) + ' 的 a' + (a + 1) + '，当前概率 ' + number(policy[r][a]));
    }
  }
  matrixKey = nextMatrixKey;

  chart.updateXY({
    badge: ghost ? '虚线 · ' + ghost.label : '',
    xMax: STEPS, yMax: 1, xLabel: '步 t', scrubX: snapshot.u,
    series: series(distributions),
    ghosts: ghost ? series(ghost.frames.map(({ state }) => state)).map((line) => ({ ...line, width: 4, opacity: 0.65 })) : null,
    ariaLabel: '目标、禁区与单格峰值随步数变化',
  });
  for (const { key, input, output } of controls) {
    const value = key === 'stepOverride' ? snapshot.u : key === 'pRight' ? policy[0][1] : snapshot[key];
    input.value = value.toFixed(2);
    output.value = value.toFixed(2);
  }
  byId('restrictedA1').checked = snapshot.restrictedA1;
  byId('follow').disabled = params.stepOverride === null;
}

links.onSelect((_, source) => {
  if (source === 'pod' || source === 'badge' || source === 'start') selectedAction = null;
  syncPanel(model.getSnapshot(), model.getParams());
});
model.subscribe((snapshot, params) => {
  update(snapshot);
  syncPanel(snapshot, params);
});

exposeTestHooks({ version: 3, profile: 'field-math', clock, stage, choreographer, model });
