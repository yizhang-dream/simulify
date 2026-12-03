import { createStage } from './stage.js';
import { ACTION_NAMES, BLOCKS, COVERAGE, GLOSSARY, STATE_NAMES } from './content.js';

export const book = {
  title: '网格世界的概率流',
  breadcrumb: '第 1 章 · 强化学习基础',
  source: '赵世钰《强化学习的数学原理》 · 网格世界交互精读',
  intro: '从一个格子出发，六步以后会在哪里？把每一步的选择与落点拆开，就能算出整个网格上的概率分布。',
  createStage,
  initialPhaseLabel: '00 初始分布',
  ghostLabel: '显示对照',
  ghostLegend: '对照参考',
  legend: [
    { key: 'pillar', label: '概率柱' },
    { key: 'transit', label: '转移中' },
    { key: 'hazard', label: '禁区' },
  ],
  glossary: GLOSSARY,
  coverage: COVERAGE,
  presets: [
    {
      label: '基线',
      patch: { pRight: 0.5, windProb: 0, forbiddenMode: 'accessible', restrictedA1: false, trapCycle: false },
      ghost: false,
      active: s => !s.wall && !s.trapCycle && !s.restrictedA1 && s.windProb === 0 && Math.abs(s.pRight - 0.5) < 1e-6,
    },
    {
      label: '墙体模式',
      patch: { forbiddenMode: 'wall', trapCycle: false },
      ghost: true,
      active: s => s.wall && !s.trapCycle,
    },
    {
      label: '侧风 w=0.35',
      patch: { pRight: 1, windProb: 0.35, forbiddenMode: 'accessible', trapCycle: false },
      ghost: true,
      active: s => !s.wall && !s.trapCycle && s.windProb >= 0.34,
    },
    {
      label: '循环陷阱',
      patch: { trapCycle: true, forbiddenMode: 'accessible', windProb: 0 },
      ghost: true,
      time: 3.45,
      active: s => s.trapCycle,
    },
  ],
  activeConditions(s) {
    const out = [];
    if (s.wall) out.push({ label: '禁区=墙体', reset: { forbiddenMode: 'accessible' } });
    if (s.windProb > 0) out.push({ label: '风力 w=' + s.windProb.toFixed(2), reset: { windProb: 0 } });
    if (Math.abs(s.pRight - 0.5) > 1e-4) out.push({ label: 'p=' + s.pRight.toFixed(2), reset: { pRight: 0.5 } });
    if (s.restrictedA1) out.push({ label: '限制起点越界', reset: { restrictedA1: false } });
    if (s.trapCycle) out.push({ label: '循环陷阱', reset: { trapCycle: false } });
    return out;
  },
  chart(snap, baseSnap, ghost) {
    return {
      title: '关键状态概率演化',
      xAxis: { label: '步数 k（拖动曲线定位时刻）', ticks: ['0', '1', '2', '3', '4', '5', '6'] },
      yAxis: { min: 0, max: 1 },
      scrub: 'time',
      series: [
        {
          label: 's9 目标',
          values: snap.distributions.map(d => d[8]),
          baseValues: ghost && baseSnap ? baseSnap.distributions.map(d => d[8]) : null,
          color: 'var(--stripe)',
        },
        {
          label: 's5 中枢',
          values: snap.distributions.map(d => d[4]),
          baseValues: ghost && baseSnap ? baseSnap.distributions.map(d => d[4]) : null,
          color: 'var(--ink)',
        },
      ],
    };
  },
  sections: [
    { id: 'states', number: '1.1', title: '状态空间与环境语义', figure: '网格世界与状态空间', guide: '拖动旋转 · 滚轮缩放', time: 0,
      relation: { kind: 'parallel' },
      html: BLOCKS.stateSpace + BLOCKS.forbiddenWall },
    { id: 'actions', number: '1.2', title: '动作空间与状态转移', figure: '一次动作的条件落点', guide: '选取表 1.1 的任意动作', demo: [1, 2],
      relation: { kind: 'derives', from: '1.1', carriesOver: '保留九格状态与禁区', adds: '引入动作集合与条件转移' },
      html: BLOCKS.boundaryBounce + BLOCKS.windFork },
    { id: 'policy', number: '1.3', title: '策略、随机选择与循环陷阱', figure: '策略决定的概率分流', guide: '调节 p 以比较两条分支', time: .45,
      relation: { kind: 'derives', from: '1.2', carriesOver: '保留环境转移规则', adds: '叠加策略权重 π(a|s)' },
      html: BLOCKS.policySplit + BLOCKS.trapCycle },
    { id: 'chain', number: '1.4', title: '策略诱导的链与六步分布', figure: '马尔可夫链的分布演化', guide: '选择表中步数以播放一次转移', time: 2,
      relation: { kind: 'derives', from: '1.3', carriesOver: '合成转移矩阵 K', adds: '递推六步概率分布' },
      html: BLOCKS.markovChain },
  ],
  bind(reader, api) {
    const buttons = selector => [...reader.querySelectorAll(selector)];
    const sliders = buttons('[data-param]');
    let pinnedState = -1;
    function inspect(button, pin = false) {
      if (button.disabled) return;
      if (button.dataset.state !== undefined) {
        const idx = +button.dataset.state;
        if (pin) {
          pinnedState = pinnedState === idx ? -1 : idx;
          api.select(pinnedState);
        } else {
          api.select(idx);
        }
      }
      if (button.dataset.cell) {
        const [i, j] = button.dataset.cell.split(',').map(Number);
        api.demoAction(i + 1, j + 1);
        if (pin) api.focusTile?.(i);
        buttons('[data-cell].inspected').forEach(b => b.classList.remove('inspected'));
        button.classList.add('inspected');
      }
    }
    reader.onpointerover = e => {
      const b = e.target.closest('[data-cell],[data-state]');
      if (b && !b.contains(e.relatedTarget) && e.pointerType === 'mouse') inspect(b, false);
    };
    reader.onpointerout = e => {
      const b = e.target.closest('[data-state]');
      if (b && !b.contains(e.relatedTarget) && e.pointerType === 'mouse') {
        api.select(pinnedState);
      }
    };
    reader.onclick = e => {
      const b = e.target.closest('button');
      const predBox = e.target.closest('[data-predict]');
      if (predBox && b?.dataset.opt !== undefined) {
        const ans = Number(predBox.dataset.answer);
        const picked = Number(b.dataset.opt);
        const ok = picked === ans;
        for (const opt of predBox.querySelectorAll('[data-opt]')) opt.setAttribute('aria-pressed', String(opt === b));
        const fb = predBox.querySelector('.cb-predict-feedback');
        fb.hidden = false;
        fb.className = 'cb-predict-feedback ' + (ok ? 'is-ok' : '');
        const isWind = predBox.dataset.predict === 'wind';
        const msg = isWind
          ? (ok
              ? '✓ 预判准确：正向落点 s6 是墙，0.65 弹回 s5；斜向 s9 合法，0.35 仍可落入 s9。'
              : '↺ 解析：正向撞墙弹回 s5（0.65），但斜向 s9 不是墙，侧风仍以 0.35 送达 s9。')
          : (ok
              ? '✓ 预判准确：无风时 s2 与 s4 在第 2 步全部汇入 s5，随后锁死在 {s2, s5} 二周期闭类中。'
              : '↺ 解析：默认策略第 4 步到达 s9，但此处质量永久困在 {s2, s5} 内循环，d_k(s9) 恒为 0。');
        fb.innerHTML = `${msg} <button type="button" class="cb-predict-verify">▶ 在右图验证</button>`;
        fb.querySelector('.cb-predict-verify').onclick = () => {
          if (isWind) {
            api.setParams({ forbiddenMode: 'wall', windProb: 0.35 });
            api.setGhost(true);
            api.demoAction(5, 2);
          } else {
            api.setParams({ trapCycle: true, windProb: 0, forbiddenMode: 'accessible' });
            api.setGhost(true);
            api.goToStep(3);
          }
        };
        return;
      }
      if (b?.hasAttribute('data-state') || b?.hasAttribute('data-cell')) inspect(b, true);
      else if (b?.dataset.mode) api.setParams({ forbiddenMode: b.dataset.mode });
      else if (b?.hasAttribute('data-wind')) {
        if (!api.snapshot.windProb) api.setParams({ windProb: .35 });
        api.demoAction(1, 2);
      } else if (b?.hasAttribute('data-trap')) {
        const enabled = !api.snapshot.trapCycle;
        api.setParams({ trapCycle: enabled }); api.setGhost(enabled);
        api.goToStep(3);
      } else {
        const row = e.target.closest('[data-table="distribution"] tbody tr');
        if (row) api.goToStep(row.sectionRowIndex);
      }
    };
    reader.oninput = e => {
      const key = e.target.dataset.param;
      if (key) {
        api.setParams({ [key]: +e.target.value });
        if (key === 'pRight') api.previewAt(.45);
        else api.demoAction(1, 2);
      }
      if (e.target.hasAttribute('data-restrict')) api.setParams({ restrictedA1: e.target.checked });
    };
    const rows = type => buttons('[data-table="' + type + '"] tbody tr');
    const transitions = rows('transition'), policies = rows('policy'), distributions = rows('distribution');
    const stateButtons = buttons('[data-state]');
    const stateMass = reader.querySelector('[data-state-mass]');
    let inspectedState = -1, previousStep = -1;
    return {
      refresh(s, meta) {
        for (const b of buttons('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === (s.wall ? 'wall' : 'accessible'));
        for (const b of buttons('[data-trap]')) b.setAttribute('aria-pressed', s.trapCycle);
        for (const input of sliders) {
          input.value = s[input.dataset.param];
          input.nextElementSibling.value = Number(input.value).toFixed(2);
        }
        reader.querySelector('[data-restrict]').checked = s.restrictedA1;
        for (let i = 0; i < 9; i++) {
          for (let j = 0; j < 5; j++) {
            const a = transitions[i].cells[j + 1].firstChild, p = policies[i].cells[j + 1].firstChild;
            a.disabled = p.disabled = s.locked[i][j];
            a.textContent = a.disabled ? '—' : s.environment[i][j].filter(e => e.probability > 0).map(e => 's' + (e.to + 1)).join(' / ');
            p.textContent = s.policy[i][j].toFixed(2);
            a.setAttribute('aria-label', STATE_NAMES[i] + ' 向' + ACTION_NAMES[j] + '，落点 ' + a.textContent);
            p.setAttribute('aria-label', STATE_NAMES[i] + ' 选择' + ACTION_NAMES[j] + '的概率 ' + p.textContent);
            p.classList.toggle('nonzero', s.policy[i][j] > 0);
          }
        }
        const showDelta = Boolean(meta?.ghost && meta?.baseline);
        distributions.forEach((r, k) => s.distributions[k].forEach((v, j) => {
          const td = r.cells[j + 1];
          const baseV = showDelta ? meta.baseline.distributions[k][j] : v;
          const diff = v - baseV;
          td.classList.toggle('nonzero', v > 0);
          if (showDelta && Math.abs(diff) >= 0.005) {
            const sign = diff > 0 ? '+' : '−';
            const cls = diff > 0 ? 'cb-delta cb-delta-pos' : 'cb-delta cb-delta-neg';
            td.innerHTML = `${v.toFixed(2)}<small class="${cls}">${sign}${Math.abs(diff).toFixed(2)}</small>`;
          } else {
            td.textContent = v.toFixed(2);
          }
        }));
        const residual = Math.max(...s.distributions.map(row => Math.abs(1 - row.reduce((a, b) => a + b, 0))));
        reader.querySelector('[data-conservation]').textContent = '守恒检验 · 七行分布的最大行和误差为 ' +
          (residual === 0 ? '0' : residual.toExponential(2)) + '（舍入前）。';
      },
      state(index) {
        inspectedState = index;
        stateMass.hidden = index < 0;
        stateButtons.forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.state) === index));
      },
      time(t) {
        if (!api.action) {
          buttons('[data-cell].inspected').forEach(b => b.classList.remove('inspected'));
        }
        if (inspectedState >= 0 && api.frame) {
          const mass = api.frame.tiles[inspectedState].mass;
          stateMass.value = STATE_NAMES[inspectedState] + ' · 柱中概率 ' + Number(mass.toPrecision(15));
        }
        const k = t >= 5.999 ? 6 : Math.floor(t);
        if (k === previousStep) return;
        distributions[previousStep]?.removeAttribute('aria-current');
        distributions[k].setAttribute('aria-current', 'step'); previousStep = k;
      },
    };
  },
};
