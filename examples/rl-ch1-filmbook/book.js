import { invEase, ramp } from '../../kit/coral-book-4d.js';
import { createFilmStage } from './stage.js';

export function markovStepTime(step, beat) {
  const clamped = Math.max(0, Math.min(6, step));
  const p = 0.03 + 0.92 * invEase(clamped / 6);
  const t = beat.start + p * beat.duration;
  return clamped === 6 ? Math.min(beat.end - 1e-4, t) : t;
}

const mix = (a, b, t) => a + (b - a) * t;
const mixVec = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const names = ['上', '右', '下', '左', '停留'];
const states = Array.from({ length: 9 }, (_, i) => 's' + (i + 1));
const tableTitles = {
  transition: '表 1.1　状态转移',
  policy: '表 1.2　条件动作概率',
  distribution: '表 1.3　六步状态分布',
};

function table(type) {
  const distribution = type === 'distribution';
  const headers = distribution ? states : names.map((name, j) => `a${j + 1} ${name}`);
  const rows = Array.from({ length: distribution ? 7 : 9 }, (_, i) => {
    const heading = distribution ? `<button type="button" data-step="${i}">k = ${i}</button>` : states[i];
    const cells = headers.map((_, j) => distribution
      ? '<td></td>'
      : `<td><button type="button" data-cell="${i},${j}" aria-label="${states[i]}，a${j + 1} ${names[j]}"></button></td>`);
    return `<tr><th scope="row">${heading}</th>${cells.join('')}</tr>`;
  });
  return `<div class="cb-table" role="region" aria-label="${tableTitles[type]}" tabindex="0"><table data-table="${type}">
    <caption>${tableTitles[type]}</caption><thead><tr><th scope="col">${distribution ? '步数' : '状态'}</th>
    ${headers.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function beatBlock(id, tag, body) {
  return `<div class="fb-beat-block" data-beat="${id}">
    <div class="fb-beat-bar">
      <span class="fb-beat-tag">${tag}</span>
      <button type="button" class="fb-play-beat" data-jump-beat="${id}">▶ 演这一幕</button>
    </div>
    ${body}
  </div>`;
}

const stateChips = states.map((s, i) => `<button type="button" class="cb-chip" data-state="${i}">s<sub>${i + 1}</sub></button>`).join('');
const modes = `<span class="cb-choice"><button type="button" data-mode="accessible">可进入</button><button type="button" data-mode="wall">墙体</button></span>`;
const gust = `<label class="cb-slider">风力 w <input data-param="windProb" type="range" min="0" max="0.8" step="0.01" value="0"><output>0.00</output></label>`;
const split = `<label class="cb-slider">向右概率 p <input data-param="pRight" type="range" min="0" max="1" step="0.01" value="0.5"><output>0.50</output></label>`;
const trap = `<button type="button" class="cb-chip" data-trap aria-pressed="false">循环陷阱对比</button>`;

// Default home spherical coords matching CoralStage homeOffset [6.6, 7.8, 10.4]
const HOME_CAM = { target: [0, 0.38, 0], phi: 1.006, theta: 0.566, zoom: 1.0 };

export const filmBook = {
  title: '网格世界的概率流',
  breadcrumb: '第 1 章 · 强化学习基础',
  source: '赵世钰《强化学习的数学原理》 · 专栏精读 × 交互活影片',
  intro: '从一个格子出发，六步以后会在哪里？按下播放，让右侧舞台用 56 秒把整章因果演透；也可以随时暂停，拖镜头、改滑块、点左侧任意表格亲手验证。',
  defaultSplit: 42,
  createStage: createFilmStage,
  glossary: {
    markov: {
      title: '马尔可夫性（Markov Property）',
      body: '下一步的条件分布只依赖当前状态 s 与动作 a，而与此前经过的历史路径无关。',
      section: 'states',
      sectionNumber: '1.1',
    },
    absorbing: {
      title: '吸收态（Absorbing State）',
      body: '一旦进入该状态，策略诱导的转移矩阵使其以概率 1 停留在自身（K₉₉ = 1），质量不再流出。',
      section: 'states',
      sectionNumber: '1.1',
    },
    closedClass: {
      title: '闭合类（Closed Class）',
      body: '状态集合内的任意转移都只回到集合内部，没有任何正概率路径可以离开该集合。',
      section: 'policy',
      sectionNumber: '1.3',
    },
  },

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
              ? '切到墙体模式：向右尝试撞墙弹回 s5（红框鬼影对比原规则）'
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
            caption: '环境无风时，策略权重 p 决定起点质量如何分流到 s2 与 s4（鬼影为 p=0.50 基线）',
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
            caption: '把 s5 动作改为向上：鬼影基线稳步抵达目标 s9，当前质量却死锁在 {s2, s5} 内循环',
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
        beatBlock('state-space', '幕 01 · 00:00–00:07', String.raw`
          <p>将智能体在时刻 \(k\) 所处的位置记为随机变量 \(S_k\)，某次观测的具体格子记为 \(s_i\)。从左到右、从上到下给九个格子编号；即使两个位置可以选择相同的动作，它们仍是两个状态。</p>
          <aside class="cb-definition"><strong>定义 1.1　状态空间</strong>
          <p>状态空间是环境所允许的状态取值的集合。本例的位置足以决定给定动作的下一步分布；只用位置作为状态，隐含了环境规则不随历史改变的假设。</p>
          \[\mathcal S=\{\htmlData{sym-state=0}{s_1},\htmlData{sym-state=1}{s_2},\ldots,\htmlData{sym-state=8}{s_9}\},\qquad S_0=\htmlData{sym-state=0}{s_1}.\]</aside>
          <p class="cb-chips">${stateChips}</p><output data-state-mass hidden></output>
          <p>柱高表示格子中的概率质量。初始时全部质量在 \(s_1\)，旗标标记目标 \(s_9\)，深色格 \(s_6,s_7\) 是禁区。悬停或点选上方状态即可在图中定位。</p>
        `),
        beatBlock('forbidden-wall', '幕 02 · 00:07–00:16', String.raw`
          <h3>禁区如何改变一次转移？</h3>
          <p>切换禁区语义 ${modes}。在可进入模式中，从 \(s_5\) 向右会进入 \(s_6\)。进入禁区可以在奖励函数中受罚，负奖励本身并不删除这条转移。本实验只传播概率，不为惩罚指定数值。</p>
          <p>墙体模式把进入禁区的尝试重定向到出发格。为了让两张表逐行可比，仍保留九个状态，并把墙格自身的五种动作记为自环。从指定起点出发，墙格的概率始终为零。</p>
          <p>更一般地，令 \(H_k=(S_0,A_0,\ldots,S_k)\) 为到当前为止的历史。位置满足<button type="button" class="fb-term" data-term="markov">马尔可夫性</button>，意味着 \(\Pr(S_{k+1}=s'\mid H_k,A_k=a)=p(s'\mid S_k,a)\)。如果风向会延续而当前格子不足以推断风向，就需要把风向也纳入状态。</p>
        `),
      ].join(''),
    },
    {
      id: 'actions',
      number: '1.2',
      title: '动作空间与状态转移',
      html: [
        beatBlock('boundary-bounce', '幕 03 · 00:16–00:23', String.raw`
          <p>决策时先观察 \(S_k=s\)，再从可行动作集合 \(\mathcal A(s)\) 选出 \(A_k=a\)。五个动作依次为上、右、下、左、停留：</p>
          \[\mathcal A=\{a_1,a_2,a_3,a_4,a_5\}.\]
          <p>越界仍可作为一次合法尝试，此时环境将智能体弹回原格。也可 <label class="cb-chip"><input type="checkbox" data-restrict>限制起点越界动作</label>，使 \(\mathcal A(s_1)=\{a_2,a_3,a_5\}\)。</p>
          <aside class="cb-definition"><strong>定义 1.2　环境的条件分布</strong>
          \[p(s'\mid s,a)=\Pr(S_{k+1}=s'\mid S_k=s,A_k=a).\]
          <p>每个合法的状态–动作对对应一行分布，满足 \(p(s'\mid s,a)\geq0\) 且 \(\sum_{s'\in\mathcal S}p(s'\mid s,a)=1\)。</p></aside>
          <h3>逐格检验转移规则</h3>
          <p>${modes}　表中列出落点；点选任意单元格可直接手动接管舞台，重播该动作的完整四拍。</p>
          ${table('transition')}
        `),
        beatBlock('wind-fork', '幕 04 · 00:23–00:32', String.raw`
          <h3>一次选择，两个可能的落点</h3>
          <p>当 \(s_1\) 选择向右，侧风以概率 \(w\) 将落点送到右下方。这里的随机性来自环境，动作已经给定。</p>
          \[p(s_2\mid s_1,a_2)=1-w,\quad p(s_5\mid s_1,a_2)=w.\]
          <p>${gust} <button type="button" class="cb-chip" data-wind>▶ 手动演一遍风力分叉</button>。可进入模式对 \(s_1,s_2,s_4,s_5\) 的向右动作采用同一规则；若斜向落点是墙，则取消侧风分支。</p>
          <p>取 \(w=0\) 就恢复确定性转移。两条分支是对多次试验落点的概率描述；单个智能体的一次试验只会观测到其中一个落点。</p>
        `),
      ].join(''),
    },
    {
      id: 'policy',
      number: '1.3',
      title: '策略、随机选择与循环陷阱',
      html: [
        beatBlock('policy-split', '幕 05 · 00:32–00:40', String.raw`
          <p>环境规定动作的后果，策略规定选择动作的概率。对平稳马尔可夫策略，只要当前状态相同，每次决策就使用相同的分布。</p>
          <aside class="cb-definition"><strong>定义 1.3　策略</strong>
          \[\pi(a\mid s)=\Pr(A_k=a\mid S_k=s),\qquad \sum_{a\in\mathcal A(s)}\pi(a\mid s)=1.\]
          <p>每项非负，不可行动作的概率为零。确定性策略可写为 \(\pi(a\mid s)=\mathbf1_{\{a=\mu(s)\}}\)；随机策略允许一行中有多个正项。</p></aside>
          <p>在起点取 \(\pi(a_2\mid s_1)=p\)、\(\pi(a_3\mid s_1)=1-p\)，其余三项为零。${split}。视频播放到本幕会自动拉动 \(p\) 演示分流变化，你也可以直接拖滑块接管。</p>
          ${table('policy')}
        `),
        beatBlock('trap-cycle', '幕 06 · 00:40–00:48', String.raw`
          <h3>轨迹何时被困住？</h3>
          <p>无风的基线策略让 \(s_2,s_4\) 的质量在第二步汇入 \(s_5\)，随后沿 \(s_5\to s_8\to s_9\) 到达目标。只要把 \(s_5\) 的动作改成向上，就得到<button type="button" class="fb-term" data-term="closedClass">闭合的二周期类</button> \(\{s_2,s_5\}\)。从该类出发的质量永远留在其中。</p>
          <p>${trap} 将当前策略与默认无风策略在同一时刻叠加对照。无风时所有起点分支都会被困住；有风时必须重新检查哪些质量进入闭类。</p>
        `),
      ].join(''),
    },
    {
      id: 'chain',
      number: '1.4',
      title: '策略诱导的链与六步分布',
      html: beatBlock('markov-chain', '幕 07 · 00:48–00:56', String.raw`
        <p>把策略固定后，下一格只依赖当前格。对所有可行动作使用全概率公式，把“选动作”和“给定动作的落点”相乘，再对同一落点的不同路径求和：</p>
        \[K_{ij}=\sum_{a\in\mathcal A(s_i)}\pi(a\mid s_i)\,p(s_j\mid s_i,a).\]
        <aside class="cb-definition"><strong>推导 1.4　占据概率递推</strong>
        <p>记 \(d_k(j)=\Pr(S_k=s_j)\)。按当前状态展开联合概率，代入上式得：</p>
        \[d_{k+1}(j)=\sum_{i=1}^9 d_k(i)K_{ij},\qquad d_k=d_0K^k.\]</aside>
        <h3>读出每一步的分布</h3>
        <p>每行是整数时刻的精确模型值，显示到两位小数。播放本幕时表格高亮行随步数自动推进；点任意一行可直接跳到对应时刻。</p>
        ${table('distribution')}
        <p><output data-conservation></output></p>
        <h3>为什么总概率保持为一？</h3>
        \[\sum_j K_{ij}=\sum_a\pi(a\mid s_i)\sum_jp(s_j\mid s_i,a)=1.\]
        <p>于是 \(\sum_j d_{k+1}(j)=\sum_i d_k(i)=1\)。半步画面展开了运输顺序，柱中与在途两项之和在每一帧也严格等于 1。</p>
      `),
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
          stateMass.value = `${states[inspectedState]} · 柱中概率 ${Number(mass.toPrecision(15))}`;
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
