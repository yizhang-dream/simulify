export const ACTION_NAMES = ['上', '右', '下', '左', '停留'];
export const STATE_NAMES = Array.from({ length: 9 }, (_, i) => 's' + (i + 1));
export const TABLE_TITLES = {
  transition: '表 1.1　状态转移',
  policy: '表 1.2　条件动作概率',
  distribution: '表 1.3　六步状态分布',
};

export function renderTable(type) {
  const distribution = type === 'distribution';
  const headers = distribution ? STATE_NAMES : ACTION_NAMES.map((name, j) => 'a' + (j + 1) + ' ' + name);
  const rows = Array.from({ length: distribution ? 7 : 9 }, (_, i) => {
    const heading = distribution ? `<button type="button" data-step="${i}">k = ${i}</button>` : STATE_NAMES[i];
    const cells = headers.map((_, j) => distribution ? '<td></td>' :
      `<td><button type="button" data-cell="${i},${j}" aria-label="${STATE_NAMES[i]}，a${j + 1} ${ACTION_NAMES[j]}"></button></td>`);
    return `<tr><th scope="row">${heading}</th>${cells.join('')}</tr>`;
  });
  return `<div class="cb-table" role="region" aria-label="${TABLE_TITLES[type]}" tabindex="0"><table data-table="${type}">
    <caption>${TABLE_TITLES[type]}</caption><thead><tr><th scope="col">${distribution ? '步数' : '状态'}</th>
    ${headers.map(h => '<th scope="col">' + h + '</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

export const STATE_CHIPS = STATE_NAMES.map((s, i) => `<button type="button" class="cb-chip" data-state="${i}">s<sub>${i + 1}</sub></button>`).join('');
export const MODE_SWITCH = `<span class="cb-choice"><button type="button" data-mode="accessible">可进入</button><button type="button" data-mode="wall">墙体</button></span>`;
export const GUST_SLIDER = `<label class="cb-slider">风力 w <input data-param="windProb" type="range" min="0" max="0.8" step="0.01" value="0"><output>0.00</output></label>`;
export const SPLIT_SLIDER = `<label class="cb-slider">向右概率 p <input data-param="pRight" type="range" min="0" max="1" step="0.01" value="0.5"><output>0.50</output></label>`;
export const TRAP_BTN = '<button type="button" class="cb-chip" data-trap aria-pressed="false">循环陷阱对比</button>';

export const GLOSSARY = {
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
  rowStochastic: {
    title: '行随机矩阵（Row-Stochastic Matrix）',
    body: '所有元素非负，且每一行的元素之和恒等于 1，保证总概率在任意次幂迭代中守恒。',
    section: 'chain',
    sectionNumber: '1.4',
  },
};

export const COVERAGE = [
  { kind: 'definition', label: '定义 1.1 状态空间', section: 'states' },
  { kind: 'assumption', label: '马尔可夫性与历史截断条件', section: 'states' },
  { kind: 'boundary', label: '禁区语义（可进入 vs 墙体）与吸收态区分', section: 'states' },
  { kind: 'definition', label: '定义 1.2 环境的条件分布 p(s\'|s,a)', section: 'actions' },
  { kind: 'table', label: '表 1.1 状态转移表 & 越界弹回', section: 'actions' },
  { kind: 'boundary', label: '侧风 × 墙体非对称边界规则', section: 'actions' },
  { kind: 'definition', label: '定义 1.3 策略与确定/随机分类', section: 'policy' },
  { kind: 'table', label: '表 1.2 条件动作概率 & 循环陷阱闭类', section: 'policy' },
  { kind: 'derivation', label: '推导 1.4 占据概率递推 & 概率守恒证明', section: 'chain' },
  { kind: 'table', label: '表 1.3 六步状态分布 & 数值核验', section: 'chain' },
];

export const BLOCKS = {
  stateSpace: String.raw`<p>将智能体在时刻 \(k\) 所处的位置记为随机变量 \(S_k\)，某次观测的具体格子记为 \(s_i\)。从左到右、从上到下给九个格子编号；即使两个位置可以选择相同的动作，它们仍是两个状态。</p>
    <aside class="cb-definition"><strong>定义 1.1　状态空间</strong><p>状态空间是环境所允许的状态取值的集合。本例的位置足以决定给定动作的下一步分布；只用位置作为状态，隐含了环境规则不随历史改变的假设。</p>
    \[\mathcal S=\{\htmlData{sym-state=0}{s_1},\htmlData{sym-state=1}{s_2},\ldots,\htmlData{sym-state=8}{s_9}\},\qquad S_0=\htmlData{sym-state=0}{s_1}.\]</aside>
    <p class="cb-chips">${STATE_CHIPS}</p><output data-state-mass hidden></output>
    <p>柱高表示格子中的概率质量，格子右下角微箭头标出当前策略方向。初始时全部质量在 \(s_1\)，旗标标记目标 \(s_9\)，深色格 \(s_6,s_7\) 是禁区。悬停或点选上方状态（或公式中的 \(s_i\)）即可在图中定位。</p>`,

  forbiddenWall: String.raw`<h3>禁区如何改变一次转移？</h3><p>切换禁区语义 ${MODE_SWITCH}。在可进入模式中，从 \(s_5\) 向右会进入 \(s_6\)。进入禁区可以在奖励函数中受罚，负奖励本身并不删除这条转移。本实验只传播概率，不为惩罚指定数值。</p>
    <p>墙体模式把进入禁区的尝试重定向到出发格。为了让两张表逐行可比，仍保留九个状态，并把墙格自身的五种动作记为自环。从指定起点出发，墙格的概率始终为零。</p>
    <p>更一般地，令 \(H_k=(S_0,A_0,\ldots,S_k)\) 为到当前为止的历史。位置满足<button type="button" class="cb-term" data-term="markov">马尔可夫性</button>，意味着 \(\Pr(S_{k+1}=s'\mid H_k,A_k=a)=p(s'\mid S_k,a)\)。如果风向会延续而当前格子不足以推断风向，就需要把风向也纳入状态。</p>
    <p>目标与终止也需要区分。表 1.1 保留从目标向上或向左离开的动作。表 1.2 让目标只选停留，所以目标在这条策略诱导的链中是<button type="button" class="cb-term" data-term="absorbing">吸收态</button>。</p>`,

  boundaryBounce: String.raw`<p>决策时先观察 \(S_k=s\)，再从可行动作集合 \(\mathcal A(s)\) 选出 \(A_k=a\)。本例的五个动作按固定顺序排列：</p>
    \[\mathcal A=\{a_1,a_2,a_3,a_4,a_5\}.\]
    <p>依次对应上、右、下、左、停留。越界仍可作为一次合法尝试，此时环境将智能体弹回原格。也可 <label class="cb-chip"><input type="checkbox" data-restrict>限制起点越界动作</label>，使 \(\mathcal A(s_1)=\{a_2,a_3,a_5\}\)。被排除的动作无法选择，合法自环仍然可以选择。</p>
    <aside class="cb-definition"><strong>定义 1.2　环境的条件分布</strong>
    \[p(s'\mid s,a)=\Pr(S_{k+1}=s'\mid S_k=s,A_k=a).\]
    <p>每个合法的状态–动作对对应一行分布，满足 \(p(s'\mid s,a)\geq0\) 且 \(\sum_{s'\in\mathcal S}p(s'\mid s,a)=1\)。若存在唯一落点 \(f(s,a)\)，则 \(p(s'\mid s,a)=\mathbf1_{\{s'=f(s,a)\}}\)。</p></aside>
    <h3>逐格检验转移规则</h3><p>${MODE_SWITCH}　表中列出无风时的落点；有风时同一格列出两个可能落点。悬停预演，点击可完整重播一次转移。比较起点向上、中心向右和原地停留的三种轨迹。</p>
    ${renderTable('transition')}`,

  windFork: String.raw`<h3>一次选择，两个可能的落点</h3><p>当 \(s_1\) 选择向右，侧风以概率 \(w\) 将落点送到右下方。这里的随机性来自环境，动作已经给定。</p>
    \[p(\htmlData{sym-state=1}{s_2}\mid \htmlData{sym-state=0}{s_1},a_2)=1-\htmlData{sym-param=windProb}{w},\quad p(\htmlData{sym-state=4}{s_5}\mid \htmlData{sym-state=0}{s_1},a_2)=\htmlData{sym-param=windProb}{w}.\]
    <p>${GUST_SLIDER} <button type="button" class="cb-chip" data-wind>▶ 演一遍风力分叉</button>。可进入模式对 \(s_1,s_2,s_4,s_5\) 的向右动作采用同一规则。</p>
    <aside class="cb-warning"><strong>易错边界 · 侧风与墙体叠加规则</strong>
    <p>若斜向落点是墙，则取消侧风分支；若仅正向落点是墙（如墙体模式下 \(s_5\) 向右遭遇 \(s_6\) 为墙），正向质量 \(1-w\) 弹回原格，侧风质量 \(w\) 仍可到达合法斜向格 \(s_9\)。</p></aside>
    <aside class="cb-predict" data-predict="wind" data-answer="1"><strong>思考题 · 侧风与墙体叠加</strong>
    <p>若在墙体模式下从 \(s_5\) 选择向右（\(s_6\) 是墙、右下方 \(s_9\) 可通行），当风力 \(w=0.35\) 时，\(s_5\) 的向右动作会产生哪些落点？</p>
    <div class="cb-predict-opts"><button type="button" data-opt="0">全部弹回 s5</button><button type="button" data-opt="1">0.65 弹回 s5，0.35 落入 s9</button><button type="button" data-opt="2">0.65 进入 s6，0.35 落入 s9</button></div>
    <div class="cb-predict-feedback" hidden></div></aside>
    <p>取 \(w=0\) 就恢复确定性转移。两条分支是对多次试验落点的概率描述；单个智能体的一次试验只会观测到其中一个落点。</p>`,

  policySplit: String.raw`<p>环境规定动作的后果，策略规定选择动作的概率。对平稳马尔可夫策略，只要当前状态相同，每次决策就使用相同的分布。</p>
    <aside class="cb-definition"><strong>定义 1.3　策略</strong>
    \[\pi(a\mid s)=\Pr(A_k=a\mid S_k=s),\qquad \sum_{a\in\mathcal A(s)}\pi(a\mid s)=1.\]
    <p>每项非负，不可行动作的概率为零。确定性策略可写为 \(\pi(a\mid s)=\mathbf1_{\{a=\mu(s)\}}\)；随机策略允许一行中有多个正项。</p></aside>
    <p>在起点取 \(\pi(a_2\mid s_1)=\htmlData{sym-param=pRight}{p}\)、\(\pi(a_3\mid s_1)=1-\htmlData{sym-param=pRight}{p}\)，其余三项为零。${SPLIT_SLIDER}。当 \(p=0\) 或 \(1\) 时，起点也作确定性选择。点表格可单独观察某动作的环境后果，即使该动作在策略中的权重为零。</p>
    ${renderTable('policy')}`,

  trapCycle: String.raw`<h3>轨迹何时被困住？</h3><p>无风的基线策略让 \(s_2,s_4\) 的质量在第二步汇入 \(s_5\)，随后沿 \(s_5\to s_8\to s_9\) 到达目标。只要把 \(s_5\) 的动作改成向上，就得到<button type="button" class="cb-term" data-term="closedClass">闭合的二周期类</button> \(\{s_2,s_5\}\)。从该类出发的质量永远留在其中。</p>
    <aside class="cb-predict" data-predict="trap" data-answer="0"><strong>思考题 · 循环陷阱</strong>
    <p>把 \(s_5\) 的动作改为向上（无风 \(w=0\)），六步后目标 \(s_9\) 积累的概率质量是多少？</p>
    <div class="cb-predict-opts"><button type="button" data-opt="0">0.00（完全困死）</button><button type="button" data-opt="1">0.50（一半到达）</button><button type="button" data-opt="2">1.00（延迟到达）</button></div>
    <div class="cb-predict-feedback" hidden></div></aside>
    <p>${TRAP_BTN} 将当前策略与默认无风策略在同一时刻叠加。无风时所有起点分支都会被困住。有风时必须重新检查哪些质量进入闭类，不能把无风时的到达概率直接套用。</p>`,

  markovChain: String.raw`<p>把策略固定后，下一格只依赖当前格。对所有可行动作使用全概率公式，把“选动作”和“给定动作的落点”相乘，再对同一落点的不同路径求和：</p>
    \[K_{ij}=\sum_{a\in\mathcal A(s_i)}\pi(a\mid s_i)\,p(s_j\mid s_i,a).\]
    <p>例如从起点出发，三项非零候选为 \(\htmlData{sym-cell=0-1}{K_{12}}=p(1-w)\)、\(\htmlData{sym-cell=0-2}{K_{14}}=1-p\)、\(\htmlData{sym-cell=0-1}{K_{15}}=pw\)。它们的和等于一。<button type="button" class="cb-term" data-term="rowStochastic">行随机矩阵</button> \(K\) 将一行当前分布映射为一行下一步分布。</p>
    <aside class="cb-definition"><strong>推导 1.4　占据概率递推</strong><p>记 \(d_k(j)=\Pr(S_k=s_j)\)。按当前状态展开联合概率，然后代入上式：</p>
    \[d_{k+1}(j)=\sum_{i=1}^9 d_k(i)K_{ij}.\]
    \[d_0=(1,0,\ldots,0),\quad d_{k+1}=d_kK,\quad d_k=d_0K^k.\]</aside>
    <h3>读出每一步的分布</h3><p>${TRAP_BTN}　每行是整数时刻的精确模型值，显示到两位小数（开启对照时同步标注与默认策略之差 Δ）。选中第 \(k\) 行可从该时刻播放下一步；末行回看进入第六步的过程。两步之间，高亮行标记这次转移的起点。</p>
    ${renderTable('distribution')}
    <p><output data-conservation></output></p>
    <div class="cb-algo" aria-label="单步概率传播步骤">
      <div class="cb-algo-title">单步演化分步说明（与右图阶段同步高亮）</div>
      <div class="cb-algo-line" data-algo-phase="0">准备与画弧：标出出发状态并沿三维曲线绘制转移路径</div>
      <div class="cb-algo-line" data-algo-phase="1">质量离柱与跃迁：按 K_ij 分流载体在空飞行，遇墙/越界反弹</div>
      <div class="cb-algo-line" data-algo-phase="2">落点反馈：载体抵达目标格，触发弹簧回弹与着陆环</div>
      <div class="cb-algo-line" data-algo-phase="3">沉积与更新：质量并入目标概率柱并更新 d_{k+1}(s_j) 读数</div>
    </div>
    <details class="cb-proof"><summary>展开证明：为什么总概率在任意步保持为一？</summary>
    \[\sum_j K_{ij}=\sum_a\pi(a\mid s_i)\sum_jp(s_j\mid s_i,a)=1.\]
    <p>于是 \(\sum_j d_{k+1}(j)=\sum_i d_k(i)\sum_jK_{ij}=\sum_i d_k(i)=1\)。非负性也随递推保留。初始分布已归一，这就归纳证明了所有整数步的概率守恒。</p></details>
    <p>连续时间轴把一次离散转移展开为四拍。源柱先释放质量，胶囊携带质量，落地后才向目标柱交付。舞台下方分别显示柱中与运输中的质量，两项之和在拍与拍之间也等于一。半步画面用于解释运输顺序，离散马尔可夫链本身只在整数步定义。</p>
    <p>基线在 \(k=4\) 已全部到达目标；以后仍有 \(d_k(\htmlData{sym-state=8}{s_9})=1\)。可进入模式取 \(p=1,w=0.35\) 时第一步应读得 \(d_1(\htmlData{sym-state=1}{s_2})=0.65\)、\(d_1(\htmlData{sym-state=4}{s_5})=0.35\)。用这两组数值可分别检验确定性后段与随机分支。</p>`,
};
