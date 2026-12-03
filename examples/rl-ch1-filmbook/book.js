import { invEase, ramp } from '../../kit/coral-book-4d.js';
import { createFilmStage } from './stage.js';
import { ACTION_NAMES, BLOCKS, COVERAGE, GLOSSARY, STATE_NAMES } from '../rl-ch1-book/content.js';

export function markovStepTime(step, beat) {
  const clamped = Math.max(0, Math.min(6, step));
  const p = 0.03 + 0.92 * invEase(clamped / 6);
  const t = beat.start + p * beat.duration;
  return clamped === 6 ? Math.min(beat.end - 1e-4, t) : t;
}

const mix = (a, b, t) => a + (b - a) * t;
const mixVec = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function beatBlock(id, tag, body) {
  return `<div class="fb-beat-block" data-beat="${id}">
    <div class="fb-beat-bar">
      <span class="fb-beat-tag">${tag}</span>
      <button type="button" class="fb-play-beat" data-jump-beat="${id}">▶ 播放本段</button>
    </div>
    ${body}
  </div>`;
}

// Default home spherical coords matching CoralStage homeOffset [6.6, 7.8, 10.4]
const HOME_CAM = { target: [0, 0.38, 0], phi: 1.006, theta: 0.566, zoom: 1.0 };

export const filmBook = {
  title: '网格世界的概率流',
  breadcrumb: '第 1 章 · 强化学习基础',
  source: '赵世钰《强化学习的数学原理》 · 专栏精读 × 动态讲解',
  intro: '从一个格子出发，六步以后会在哪里？按下播放，让右侧舞台用 56 秒把整章脉络演示一遍；也可以随时暂停，拖镜头、改滑块、点左侧任意表格亲手验证。',
  defaultSplit: 42,
  createStage: createFilmStage,
  glossary: GLOSSARY,
  coverage: COVERAGE,

  // 7-beat continuous deterministic narrative film (total 56s)
  beats: [
    {
      id: 'state-space',
      section: 'states',
      shortTitle: '状态空间',
      title: '状态空间与初始质量',
      duration: 7,
      direct(p) {
        const orbit = ramp(p, 0, 1);
        const focusIdx = p < 0.35 ? 0 : p < 0.68 ? 8 : 5;
        const caption = p < 0.35
          ? '9 个格子构成状态空间 S；初始时全部概率质量集中在起点 s1'
          : p < 0.68
            ? '插旗的 s9 是目标状态；每一步决策都在这九格间重分配质量'
            : '深色格 s6、s7 是禁区——它们是可进入还是不可逾越的墙？';
        return {
          modelTime: 0,
          params: { pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', trapCycle: false },
          selected: p > 0.12 && p < 0.92 ? focusIdx : -1,
          camera: {
            target: mixVec([0, 0.3, 0], [0, 0.38, 0], orbit),
            phi: mix(0.84, HOME_CAM.phi, orbit),
            theta: mix(0.28, 0.64, orbit),
            zoom: mix(0.96, 1.04, orbit),
          },
          overlay: {
            formula: p > 0.15 ? String.raw`\mathcal S=\{\htmlData{sym-state=0}{s_1},\htmlData{sym-state=1}{s_2},\ldots,\htmlData{sym-state=8}{s_9}\},\quad S_0=\htmlData{sym-state=0}{s_1}` : '',
            caption,
          },
        };
      },
    },
    {
      id: 'forbidden-wall',
      section: 'states',
      shortTitle: '禁区 vs 墙体',
      title: '禁区语义：可进入 vs 墙体反弹',
      duration: 9,
      direct(p) {
        const isWall = p >= 0.48;
        const localU = isWall ? ramp(p, 0.52, 0.94) : ramp(p, 0.06, 0.44);
        const zoomIn = ramp(p, 0, 0.18) * (1 - 0.15 * ramp(p, 0.88, 1));
        return {
          modelTime: 0,
          params: { pRight: 0.5, windProb: 0, forbiddenMode: isWall ? 'wall' : 'accessible', trapCycle: false },
          ghost: isWall,
          action: { from: 4, action: 1, u: localU }, // s5 向右 -> s6 或撞墙弹回 s5
          camera: {
            target: mixVec(HOME_CAM.target, [0.95, 0.42, 0.0], zoomIn),
            phi: mix(HOME_CAM.phi, 0.92, zoomIn),
            theta: mix(0.64, 0.42, zoomIn),
            zoom: mix(1.04, 1.24, zoomIn),
          },
          overlay: {
            formula: isWall
              ? String.raw`p_{\text{wall}}(s_5\mid s_5,a_2)=1`
              : String.raw`p_{\text{acc}}(s_6\mid s_5,a_2)=1`,
            caption: isWall
              ? '切到墙体模式：向右尝试撞墙弹回 s5（蓝灰虚线对比原规则）'
              : '可进入模式下：从 s5 向右直接落入禁区 s6，规则不删除转移',
          },
        };
      },
    },
    {
      id: 'boundary-bounce',
      section: 'actions',
      shortTitle: '越界弹回',
      title: '动作空间与越界反弹',
      duration: 7,
      direct(p) {
        const u = ramp(p, 0.12, 0.88);
        const focus = ramp(p, 0, 0.22);
        return {
          modelTime: 0,
          params: { pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', trapCycle: false },
          action: { from: 0, action: 0, u }, // s1 向上越界弹回
          camera: {
            target: mixVec([0.95, 0.42, 0], [-1.3, 0.48, -1.45], focus),
            phi: mix(0.92, 0.88, focus),
            theta: mix(0.42, 0.68, focus),
            zoom: mix(1.24, 1.2, focus),
          },
          overlay: {
            formula: String.raw`p(s'\mid s,a)=\Pr(S_{k+1}=s'\mid S_k=s,A_k=a)`,
            caption: '越界仍是合法动作尝试：从 s1 向上撞击边界后质量弹回 s1',
          },
        };
      },
    },
    {
      id: 'wind-fork',
      section: 'actions',
      shortTitle: '侧风分叉',
      title: '侧风随机性：一次动作，两个落点',
      duration: 9,
      checkpoint: {
        at: 0.22,
        prompt: '若从 s1 向右且风力 w = 0.35，半空分裂后两个落点的概率份额分别是多少？',
        options: ['s2: 0.50, s5: 0.50', 's2: 0.65, s5: 0.35', 's2: 1.00, s5: 0.00'],
        answer: 1,
        explain: '正向落点 s2 保留 1−w = 0.65，侧风把 w = 0.35 偏转至右下方 s5。',
      },
      direct(p) {
        // First glide w from 0 -> 0.35 while lifting camera, then fly the wind fork with Ghost baseline
        const w = Number((0.35 * ramp(p, 0.04, 0.26)).toFixed(2));
        const u = ramp(p, 0.22, 0.94);
        const camLift = ramp(p, 0, 0.28);
        return {
          modelTime: 0,
          params: { pRight: 1.0, windProb: w, forbiddenMode: 'accessible', trapCycle: false },
          ghost: p >= 0.24,
          action: { from: 0, action: 1, u }, // s1 向右分叉到 s2(0.65) 与 s5(0.35)
          camera: {
            target: mixVec([-1.3, 0.48, -1.45], [-0.55, 0.42, -0.75], camLift),
            phi: mix(0.88, 0.68, camLift),
            theta: mix(0.68, 0.48, camLift),
            zoom: mix(1.2, 1.15, camLift),
          },
          overlay: {
            formula: String.raw`p(\htmlData{sym-state=1}{s_2}\mid \htmlData{sym-state=0}{s_1},a_2)=1-w,\quad p(\htmlData{sym-state=4}{s_5}\mid \htmlData{sym-state=0}{s_1},a_2)=w`,
            live: `w = ${w.toFixed(2)}  →  s2: ${(1 - w).toFixed(2)} ｜ s5: ${w.toFixed(2)}`,
            caption: p < 0.24
              ? `把环境风力 w 推到 ${w.toFixed(2)}——同一动作向右将产生随机偏转`
              : '起飞时质量合一，半空被侧风劈开：0.65 落 s2，0.35 偏入 s5',
          },
        };
      },
    },
    {
      id: 'policy-split',
      section: 'policy',
      shortTitle: '策略分流',
      title: '随机策略：调节向右概率 p',
      duration: 8,
      direct(p) {
        // Sweep pRight smoothly 0.50 -> 0.80 -> 0.50 at mid-flight/settle so mass split is unmistakable
        const sweep = p < 0.5
          ? mix(0.5, 0.8, ramp(p, 0.18, 0.48))
          : mix(0.8, 0.5, ramp(p, 0.55, 0.85));
        const pRight = Number(sweep.toFixed(2));
        const modelT = mix(0.18, 0.96, ramp(p, 0.04, 0.45));
        const settleCam = ramp(p, 0, 0.25);
        return {
          modelTime: modelT,
          params: { pRight, windProb: 0, forbiddenMode: 'accessible', trapCycle: false },
          ghost: true,
          camera: {
            target: mixVec([-0.55, 0.42, -0.75], HOME_CAM.target, settleCam),
            phi: mix(0.68, HOME_CAM.phi, settleCam),
            theta: mix(0.48, HOME_CAM.theta, settleCam),
            zoom: mix(1.15, 1.02, settleCam),
          },
          overlay: {
            formula: String.raw`\pi(a_2\mid \htmlData{sym-state=0}{s_1})=${pRight.toFixed(2)},\quad \pi(a_3\mid \htmlData{sym-state=0}{s_1})=${(1 - pRight).toFixed(2)}`,
            live: `s1 分流：s2 ← ${pRight.toFixed(2)} ｜ s4 ← ${(1 - pRight).toFixed(2)}`,
            caption: '环境无风时，策略权重 p 决定起点质量如何分流到 s2 与 s4（蓝灰为 p=0.50 对照）',
          },
        };
      },
    },
    {
      id: 'trap-cycle',
      section: 'policy',
      shortTitle: '循环陷阱',
      title: '闭类陷阱：一行策略改动困死全局',
      duration: 8,
      checkpoint: {
        at: 0.18,
        prompt: '把 s5 的动作从向下改为向上（无风 w = 0），6 步后到达目标 s9 的概率是多少？',
        options: ['0.00（困死在 {s2, s5}）', '0.50（一半从 s4 绕行）', '1.00（只是多绕几步）'],
        answer: 0,
        explain: 's4 也会先进入 s5，而 {s2, s5} 构成无出口的闭合类，所有质量永远在两格间往返。',
      },
      direct(p) {
        // Play steps k=2 -> k=4 under trapCycle with baseline Ghost reaching s9
        const modelT = mix(2.0, 4.15, ramp(p, 0.08, 0.92));
        const orbit = ramp(p, 0, 1);
        return {
          modelTime: modelT,
          params: { pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', trapCycle: true },
          ghost: true,
          camera: {
            target: [0.1, 0.42, -0.1],
            phi: mix(HOME_CAM.phi, 0.84, orbit),
            theta: mix(HOME_CAM.theta, 0.88, orbit),
            zoom: mix(1.02, 1.08, orbit),
          },
          overlay: {
            formula: String.raw`s_5\xrightarrow{a_1}s_2\xrightarrow{a_3}s_5 \;\Longrightarrow\; d_k(s_9)=0`,
            caption: '把 s5 动作改为向上：蓝灰对照稳步抵达目标 s9，当前质量却死锁在 {s2, s5} 内循环',
          },
        };
      },
    },
    {
      id: 'markov-chain',
      section: 'chain',
      shortTitle: '六步收敛',
      title: '策略诱导的马尔可夫链与六步分布',
      duration: 8,
      direct(p) {
        const modelT = mix(0, 6, ramp(p, 0.03, 0.95));
        const sweep = ramp(p, 0, 1);
        return {
          modelTime: modelT,
          params: { pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', trapCycle: false },
          ghost: false,
          camera: {
            target: mixVec([0.1, 0.42, -0.1], HOME_CAM.target, ramp(p, 0, 0.2)),
            phi: mix(0.84, HOME_CAM.phi, ramp(p, 0, 0.25)),
            theta: mix(0.88, 0.46, sweep),
            zoom: mix(1.08, 0.98, ramp(p, 0, 0.25)),
          },
          overlay: {
            formula: String.raw`d_{k+1}=d_k K,\qquad \sum_{j=1}^{9} d_k(j)=1`,
            caption: modelT < 3.6
              ? '按占据概率逐步递推：质量经 s2、s4 汇入 s5，再流向 s8'
              : '第 4 步全部概率汇入目标 s9 并保持吸收态，每时每刻总概率严格守恒为 1',
          },
        };
      },
    },
  ],

  sections: [
    {
      id: 'states',
      number: '1.1',
      title: '状态空间与环境语义',
      html: [
        beatBlock('state-space', '第 1 段 · 00:00–00:07', BLOCKS.stateSpace),
        beatBlock('forbidden-wall', '第 2 段 · 00:07–00:16', BLOCKS.forbiddenWall),
      ].join(''),
    },
    {
      id: 'actions',
      number: '1.2',
      title: '动作空间与状态转移',
      html: [
        beatBlock('boundary-bounce', '第 3 段 · 00:16–00:23', BLOCKS.boundaryBounce),
        beatBlock('wind-fork', '第 4 段 · 00:23–00:32', BLOCKS.windFork),
      ].join(''),
    },
    {
      id: 'policy',
      number: '1.3',
      title: '策略、随机选择与循环陷阱',
      html: [
        beatBlock('policy-split', '第 5 段 · 00:32–00:40', BLOCKS.policySplit),
        beatBlock('trap-cycle', '第 6 段 · 00:40–00:48', BLOCKS.trapCycle),
      ].join(''),
    },
    {
      id: 'chain',
      number: '1.4',
      title: '策略诱导的链与六步分布',
      html: beatBlock('markov-chain', '第 7 段 · 00:48–00:56', BLOCKS.markovChain),
    },
  ],

  bind(column, api) {
    const all = (sel) => [...column.querySelectorAll(sel)];
    const sliders = all('[data-param]');
    const rows = (type) => all(`[data-table="${type}"] tbody tr`);
    const transitions = rows('transition');
    const policies = rows('policy');
    const distributions = rows('distribution');
    const stateButtons = all('[data-state]');
    const stateMass = column.querySelector('[data-state-mass]');
    const conservationEl = column.querySelector('[data-conservation]');
    const restrictBox = column.querySelector('[data-restrict]');

    let inspectedState = -1;
    let lastSnapshotRef = null;
    let lastDistRow = -1;

    function refreshTables(s) {
      if (!s || s === lastSnapshotRef) return;
      lastSnapshotRef = s;
      for (const b of all('[data-mode]')) {
        b.setAttribute('aria-pressed', String(b.dataset.mode === (s.wall ? 'wall' : 'accessible')));
      }
      for (const b of all('[data-trap]')) {
        b.setAttribute('aria-pressed', String(Boolean(s.trapCycle)));
      }
      for (const input of sliders) {
        const val = s[input.dataset.param];
        if (document.activeElement !== input) input.value = String(val);
        input.nextElementSibling.value = Number(val).toFixed(2);
      }
      if (restrictBox) restrictBox.checked = Boolean(s.restrictedA1);

      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 5; j++) {
          const a = transitions[i].cells[j + 1].firstChild;
          const p = policies[i].cells[j + 1].firstChild;
          a.disabled = p.disabled = s.locked[i][j];
          a.textContent = a.disabled
            ? '—'
            : s.environment[i][j].filter((e) => e.probability > 0).map((e) => 's' + (e.to + 1)).join(' / ');
          p.textContent = s.policy[i][j].toFixed(2);
          a.setAttribute('aria-label', `${STATE_NAMES[i]} 向${ACTION_NAMES[j]}，落点 ${a.textContent}`);
          p.setAttribute('aria-label', `${STATE_NAMES[i]} 选择${ACTION_NAMES[j]}的概率 ${p.textContent}`);
          p.classList.toggle('nonzero', s.policy[i][j] > 0);
        }
      }
      distributions.forEach((r, k) => s.distributions[k].forEach((v, j) => {
        const td = r.cells[j + 1];
        td.textContent = v.toFixed(2);
        td.classList.toggle('nonzero', v > 0);
      }));
      const residual = Math.max(...s.distributions.map((row) => Math.abs(1 - row.reduce((a, b) => a + b, 0))));
      if (conservationEl) {
        conservationEl.textContent = `守恒检验 · 七行分布的最大行和误差为 ${residual === 0 ? '0' : residual.toExponential(2)}（舍入前）。`;
      }
    }

    column.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn?.hasAttribute('data-jump-beat')) return;
      const predBox = e.target.closest('[data-predict]');
      if (predBox && btn?.dataset.opt !== undefined) {
        const ans = Number(predBox.dataset.answer);
        const picked = Number(btn.dataset.opt);
        const ok = picked === ans;
        for (const opt of predBox.querySelectorAll('[data-opt]')) opt.setAttribute('aria-pressed', String(opt === btn));
        const fb = predBox.querySelector('.cb-predict-feedback');
        fb.hidden = false;
        fb.className = 'cb-predict-feedback ' + (ok ? 'is-ok' : '');
        if (predBox.dataset.predict === 'wind') {
          fb.textContent = ok
            ? '✓ 预判准确：正向落点 s6 是墙，0.65 弹回 s5；斜向 s9 合法，0.35 仍可落入 s9。'
            : '↺ 对照右图实测：正向撞墙弹回 s5（0.65），但斜向 s9 不是墙，侧风仍以 0.35 送达 s9。';
          api.overrideParams({ forbiddenMode: 'wall', windProb: 0.35 });
          api.overrideGhost(true);
          api.demoAction(5, 2);
        } else {
          fb.textContent = ok
            ? '✓ 预判准确：无风时 s2 与 s4 在第 2 步全部汇入 s5，随后锁死在 {s2, s5} 二周期闭类中。'
            : '↺ 对照右图实测：默认策略第 4 步到达 s9，但当前质量永久困在 {s2, s5} 内循环。';
          api.overrideParams({ trapCycle: true, windProb: 0, forbiddenMode: 'accessible' });
          api.overrideGhost(true);
        }
        return;
      }
      if (btn?.hasAttribute('data-state')) {
        const idx = Number(btn.dataset.state);
        api.selectState(inspectedState === idx ? -1 : idx);
      } else if (btn?.dataset.cell && !btn.disabled) {
        const [i, j] = btn.dataset.cell.split(',').map(Number);
        all('[data-cell].inspected').forEach((b) => b.classList.remove('inspected'));
        btn.classList.add('inspected');
        api.demoAction(i + 1, j + 1);
      } else if (btn?.dataset.mode) {
        api.overrideParams({ forbiddenMode: btn.dataset.mode });
        api.demoAction(5, 2);
      } else if (btn?.hasAttribute('data-wind')) {
        api.overrideParams({ windProb: Math.max(0.35, api.snapshot?.windProb || 0), pRight: 1 });
        api.overrideGhost(true);
        api.demoAction(1, 2);
      } else if (btn?.hasAttribute('data-trap')) {
        const next = !api.snapshot?.trapCycle;
        api.overrideParams({ trapCycle: next });
        api.overrideGhost(next);
      } else {
        const row = e.target.closest('[data-table="distribution"] tbody tr');
        if (row) {
          const step = row.sectionRowIndex;
          const chainBeat = api.beats.find((b) => b.id === 'markov-chain');
          if (chainBeat) {
            api.seek(markovStepTime(step, chainBeat));
          }
        }
      }
    });

    column.addEventListener('input', (e) => {
      const key = e.target.dataset.param;
      if (key) {
        const val = Number(e.target.value);
        e.target.nextElementSibling.value = val.toFixed(2);
        api.overrideParams({ [key]: val });
        if (key === 'windProb') {
          api.overrideGhost(val > 0);
          api.demoAction(1, 2);
        }
      }
      if (e.target.hasAttribute('data-restrict')) {
        api.overrideParams({ restrictedA1: e.target.checked });
      }
    });

    return {
      state(index) {
        inspectedState = index;
        stateMass.hidden = index < 0;
        stateButtons.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.state) === index)));
      },
      sync({ snapshot, frame, modelTime }) {
        refreshTables(snapshot);
        if (inspectedState >= 0 && frame) {
          const mass = frame.tiles[inspectedState].mass;
          stateMass.value = `${STATE_NAMES[inspectedState]} · 柱中概率 ${Number(mass.toPrecision(15))}`;
        }
        const k = modelTime >= 5.999 ? 6 : Math.floor(modelTime);
        if (k !== lastDistRow) {
          distributions[lastDistRow]?.removeAttribute('aria-current');
          distributions[k]?.setAttribute('aria-current', 'step');
          lastDistRow = k;
        }
      },
    };
  },
};
