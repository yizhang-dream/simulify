import { mountDimensifyBook } from '../../r2-unified/kit/dimensify-4d.js';
import { continuedRepair, defaultWait, fixed, posterior } from './model.js';
import { stageBuilders } from './stage.js';

const tex = String.raw;
const root = document.querySelector('#book');
const series = [...root.querySelectorAll('.reader-beat')];
const lookup = name => [...root.querySelectorAll(`[data-${name}]`)];
const weightCells = lookup('weight');
const survivalCells = lookup('survival');
const contributionCells = lookup('contribution');
const totalCell = root.querySelector('#live-total');
const exponentialCell = root.querySelector('#live-exponential');
let shownWait;

function writeReadout(repair) {
  if (shownWait === repair.minutes) return;
  shownWait = repair.minutes;
  for (const [index, survival] of repair.survival.entries()) {
    weightCells[index].textContent = fixed(posterior[index]);
    survivalCells[index].textContent = fixed(survival);
    contributionCells[index].textContent = fixed(repair.contributions[index]);
  }
  totalCell.textContent = fixed(repair.total);
  exponentialCell.textContent = fixed(repair.exponential);
}

const beatDetails = [
  ['三段接力', '接力', tex`S=X_1+X_2+X_3`],
  ['单段指数生存曲线', '单段', tex`P(X_i>t)=e^{-t/10}`],
  ['从完工时刻到泊松计数', '计数', tex`\{S>t\}\iff\{N(t)\le 2\}`],
  ['合并三个互斥状态', '求和', tex`P(S>t)=\sum_{k=0}^{2} P(N(t)=k)`],
  ['20 分钟切面 · 分母', '分母', tex`P(S>20)=5e^{-2}\approx 0.6767`],
  ['未完工群体的后验权重', '后验', tex`P(N(20)=k\mid S>20):\quad \tfrac15,\ \tfrac25,\ \tfrac25`],
  ['40 分钟切面 · 分子', '分子', tex`\{S>40\}\subset\{S>20\},\quad P(S>40)=13e^{-4}`],
  ['三层续跑 · 加权合并', '续跑', tex`\tfrac{1}{5}(5e^{-2})+\tfrac{2}{5}(3e^{-2})+\tfrac{2}{5}(e^{-2})\approx 0.3519`],
  ['拖动等待时长 · 比较两条曲线', '等待', (_time, _frame, { metrics }) =>
    tex`\Delta s=${Number(metrics.minutes.toFixed(1))},\qquad P=${fixed(metrics.total)}`],
];

const beats = series.map(({ id }, index) => {
  const [title, short, formula] = beatDetails[index];
  return { id, scene: id, title, short: `${index + 1} ${short}`, formula, duration: 3.4, at: 1, parameterAt: 1 };
});

const graphScenes = new Set(['step-single-exp', 'step-erlang-sum', 'step-param-sweep']);
const scenes = Object.entries(stageBuilders).map(([id, build]) => ({
  id,
  camera: graphScenes.has(id) ? { target: [0, .84, 0], phi: 1.04, theta: -.35 }
    : { target: [0, .25, 0], phi: .87, theta: -.24 },
  build(stage) {
    const mechanism = build(stage, writeReadout);
    const render = typeof mechanism === 'function' ? mechanism : mechanism.render;
    return { ...mechanism, render(time, frame) {
      const result = render(time, frame);
      return { ...result, metrics: { ...result.metrics, noteCount: result.notes.length } };
    } };
  },
}));

writeReadout(continuedRepair(defaultWait));
const book = mountDimensifyBook(root, {
  scenes, beats,
  params: [{ key: 'wait', value: defaultWait, beat: 'step-param-sweep' }],
  initialTime: 1,
  transitionMs: 680,
  sceneTransitionMs: 300,
  stageOptions: { spanMin: 5.35, spanAspect: 8.45, gridSize: 11, gridDivisions: 16, gridY: -.34,
    ariaLabel: '维修阶段推导的三维舞台，可拖动旋转并用时间轴回看' },
  labels: { play: '播放', pause: '暂停', reverse: '倒放', timeline: '推导时间轴', beats: '推导步骤',
    theme: '深色', ghost: '前一状态', resetView: '复位视角' },
});

const panel = root.querySelector('.d4-stage');
const navigation = panel.querySelector('.d4-beats');
const compact = matchMedia('(max-width: 760px)');
let scheduled = false;
let previousScrollBeat;

function readerInset() {
  return compact.matches && getComputedStyle(panel).position === 'sticky'
    ? Math.max(panel.getBoundingClientRect().bottom, 0) : 0;
}

function followReader() {
  scheduled = false;
  const panelBottom = readerInset();
  const readingLine = panelBottom + Math.min(160, (innerHeight - panelBottom) * .31);
  const section = series.find(section => {
    const { top, bottom } = section.getBoundingClientRect();
    return top <= readingLine && bottom > readingLine;
  });
  if (section?.id === previousScrollBeat) return;
  previousScrollBeat = section?.id;
  if (section && section.id !== book.inspect().activeBeat) book.activate(section.id);
}

function scheduleReader() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(followReader);
}

new MutationObserver(() => {
  const selected = navigation.querySelector('[aria-current="step"]');
  if (selected && navigation.scrollWidth > navigation.clientWidth) {
    const bounds = navigation.getBoundingClientRect();
    const position = selected.getBoundingClientRect();
    if (position.left < bounds.left || position.right > bounds.right) {
      navigation.scrollLeft += (position.left + position.right - bounds.left - bounds.right) / 2;
    }
  }
}).observe(navigation, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });

root.addEventListener('click', event => {
  const pill = event.target.closest('button[data-beat]');
  if (!pill || !navigation.contains(pill)) return;
  const section = document.getElementById(pill.dataset.beat);
  previousScrollBeat = section.id;
  window.scrollTo({ top: scrollY + section.getBoundingClientRect().top - readerInset() - 26 });
});

addEventListener('scroll', scheduleReader, { passive: true });
addEventListener('resize', scheduleReader);
const linkedBeat = series.find(({ id }) => location.hash === `#${id}`);
if (linkedBeat) book.activate(linkedBeat.id);
scheduleReader();
