import { CAPACITY, DURATION, observe, restore } from './model.js';

const state = restore(location.search);
const byId = id => document.getElementById(id);
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const modes = {
  read: ['热门读取在缓存返回', '90% 的浏览命中缓存，只有剩余请求到达数据库。', '用户 → 应用 → 缓存 / 数据库'],
  write: ['每笔订单都要落库', '直连时，超过数据库处理能力的订单会被立即拒绝。', '用户 → 应用 → 数据库'],
  queue: ['队列留住来不及处理的订单', '订单先排队。流量退去后，数据库可以继续处理积压。', '用户 → 应用 → 队列 → 数据库'],
};
let playing = false;
let frame = 0;
let drawScene;
let previousMode;

function render() {
  const snapshot = observe(state);
  const [title, explanation, route] = modes[state.mode];
  if (previousMode !== state.mode) {
    byId('finding').textContent = title;
    byId('poster').src = './' + state.mode + '.webp';
    byId('poster').alt = route;
    byId('route').textContent = route;
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode));
    previousMode = state.mode;
  }
  byId('explain').textContent = state.mode === 'queue' && state.sustained && state.rate > CAPACITY
    ? '每秒多到 ' + (state.rate - CAPACITY) + ' 笔订单。只要流量持续，积压就会一直增长。' : explanation;
  byId('hits').textContent = Math.round(snapshot.cacheRate);
  byId('served').textContent = Math.round(snapshot.serviceRate);
  byId('pending').textContent = snapshot.pending;
  byId('rejected').textContent = snapshot.rejected;
  byId('rate').value = state.rate;
  byId('rate-label').textContent = state.rate + ' 个 / 秒';
  byId('sustained').checked = state.sustained;
  byId('time').value = state.time;
  byId('time-label').textContent = state.time.toFixed(1) + ' 秒';
  byId('play').textContent = playing ? '暂停' : state.time >= DURATION ? '重新播放' : '播放实验';
  drawScene?.(state, snapshot);
}

function stop() {
  playing = false;
  cancelAnimationFrame(frame);
}

for (const button of modeButtons) {
  button.addEventListener('click', () => {
    stop();
    state.mode = button.dataset.mode;
    render();
    enableScene();
  });
}
for (const key of ['rate', 'time', 'sustained']) {
  byId(key).addEventListener('input', event => {
    stop();
    state[key] = key === 'sustained' ? event.target.checked : event.target.valueAsNumber;
    render();
    enableScene();
  });
}

byId('play').addEventListener('click', () => {
  if (playing) {
    stop();
    render();
    return;
  }
  if (state.time >= DURATION) state.time = 0;
  enableScene();
  playing = true;
  const origin = performance.now() - state.time * 1000;
  function tick(now) {
    state.time = Math.min(DURATION, (now - origin) / 1000);
    if (state.time >= DURATION) stop();
    render();
    if (playing) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) { stop(); render(); }
});

let triedScene = false;
function enableScene() {
  if (!triedScene) loadScene();
}
byId('orbit').addEventListener('click', loadScene);
async function loadScene() {
  triedScene = true;
  const button = byId('orbit');
  button.disabled = true;
  button.textContent = '正在加载沙盘…';
  const canvas = byId('stage');
  try {
    const { mountScene } = await import('./scene.js');
    canvas.hidden = false;
    drawScene = await mountScene(canvas);
    render();
    button.hidden = true;
    byId('poster').hidden = true;
  } catch {
    canvas.hidden = true;
    button.textContent = '重试加载 3D';
    button.disabled = false;
    byId('share-result').textContent = '3D 沙盘加载失败，仍可切换方案和回看读数。';
  }
}

byId('share').addEventListener('click', async () => {
  stop();
  state.time = Math.round(state.time * 10) / 10;
  render();
  const url = new URL(location.href);
  url.search = new URLSearchParams({
    mode: state.mode, rate: state.rate, sustained: Number(state.sustained), t: state.time,
  });
  const result = byId('share-result');
  try {
    await navigator.clipboard.writeText(url.href);
    result.textContent = '已复制，可在同一时刻打开。';
  } catch {
    const field = document.createElement('input');
    field.value = url.href;
    field.readOnly = true;
    field.setAttribute('aria-label', '实验链接');
    result.replaceChildren(field);
    field.select();
  }
});
render();
