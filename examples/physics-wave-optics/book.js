import { createStage } from './stage.js';
import { DEFAULTS, LAMBDA_Q3_NM, q3LastVisibleIntensity } from './model.js';

const tableHtml = `
  <div class="cb-table" role="region" aria-labelledby="optics-summary-caption" tabindex="0">
    <table data-table="distribution">
      <caption id="optics-summary-caption">表 24.1　Lecture 24 四大核心实验定量核验（点选行播放对应 3D+T 演化）</caption>
      <thead><tr><th>实验模块</th><th>关键参数</th><th>当前值</th><th>基线对比</th></tr></thead>
      <tbody>
        <tr><th><button type="button" data-step="0">k = 0 · 薄膜</button></th><td></td><td></td><td></td></tr>
        <tr><th><button type="button" data-step="1">k = 1 · 单缝</button></th><td></td><td></td><td></td></tr>
        <tr><th><button type="button" data-step="2">k = 2 · 双缝</button></th><td></td><td></td><td></td></tr>
        <tr><th><button type="button" data-step="3">k = 3 · 偏振</button></th><td></td><td></td><td></td></tr>
      </tbody>
    </table>
  </div>`;

const stateChips = ['薄膜干涉', '单缝波面', '双缝缺级', '横波偏振']
  .map((label, i) => `<button type="button" class="cb-chip" data-state="${i}">M<sub>${i + 1}</sub> ${label}</button>`).join('');

export const book = {
  title: '波动光学：从薄膜干涉到三维偏振',
  breadcrumb: '西湖大学 · 大学物理 A（下）· Lecture 24',
  source: 'General Physics II · Chapter 35 · Interference, Diffraction, and Polarization',
  intro: '为什么单缝衍射在远屏形成明暗包络，双缝会让特定干涉级次“神秘消失”，而插入第三片 45° 偏振片又能让正交消光的光重新透射？拖动 3D 剖切面与偏振片转角，在真实三维空间中逐拍拆解波动光学。',
  createStage,
  tickLabels: ['0 薄膜', '1 单缝', '2 双缝', '3 偏振', '4 终态'],
  glossary: {
    halfWaveLoss: {
      title: '半波损失（Half-Wave Phase Shift）',
      body: '光从光疏介质垂直或近法向入射到光密介质反射时，反射波相位突变 π（等价光程差 λ/2）。',
      section: 'film',
      sectionNumber: '24.1',
    },
    fraunhofer: {
      title: '夫琅禾费衍射（Fraunhofer Diffraction）',
      body: '光源与接收屏有效位于无穷远（或置于透镜焦平面），入射与衍射波面均可视为平面波的远场极限。',
      section: 'single',
      sectionNumber: '24.2',
    },
    missingOrder: {
      title: '双缝缺级（Missing Order）',
      body: '当双缝干涉极大条件 d sinθ = mλ 与单缝衍射极小条件 a sinθ = kλ 同时满足时，该级干涉明纹因包络为零而消失（m/k = d/a）。',
      section: 'double',
      sectionNumber: '24.3',
    },
    malus: {
      title: '马吕斯定律（Malus’s Law）',
      body: '线偏振光通过检偏器后，透射光强为 I = I₀ cos²θ，其中 θ 为入射偏振方向与检偏器透振轴夹角。',
      section: 'polar',
      sectionNumber: '24.4',
    },
  },
  coverage: [
    { kind: 'definition', label: '薄膜光程差公式与等厚/等倾条纹', section: 'film' },
    { kind: 'example', label: '增透膜最小厚度 d_min = λ/(4n_f) ≈ 99.6 nm', section: 'film' },
    { kind: 'derivation', label: '单缝积分推导 sinc²(β) 与 3D 相量螺旋闭合', section: 'single' },
    { kind: 'concept', label: 'p.26 缝宽减半与中央明纹加宽', section: 'single' },
    { kind: 'derivation', label: '双缝调制公式与缺级比 m/k = d/a', section: 'double' },
    { kind: 'homework', label: 'Assignment 09 Q3：d/a = 4 缺级与末级光强 8/(25π²)', section: 'double' },
    { kind: 'physics', label: '横波三维矢量关系 E ⊥ B ⊥ k', section: 'polar' },
    { kind: 'example', label: 'p.40 / Q4 三片偏振片 45° 复明 I₃ = I₀/8', section: 'polar' },
  ],
  presets: [
    { label: '讲义默认', patch: { ...DEFAULTS }, ghost: false, active: s => s.params.slitWidth === 1 && s.params.slitRatio === 6 && s.params.midAngle === 45 && Math.abs(s.params.filmN - 1.38) < 1e-4 },
    { label: '缝宽减半 a=0.5', patch: { slitWidth: 0.5 }, ghost: true, time: 1.6, active: s => Math.abs(s.params.slitWidth - 0.5) < 1e-3 },
    { label: '作业 Q3 (d/a=4)', patch: { slitRatio: 4.0 }, ghost: true, time: 2.6, active: s => Math.abs(s.params.slitRatio - 4) < 1e-3 },
    { label: '正交消光 φ=0°', patch: { midAngle: 0 }, ghost: true, time: 3.6, active: s => s.params.midAngle === 0 },
  ],
  activeConditions(s) {
    const p = s.params;
    const out = [];
    if (Math.abs(p.filmN - DEFAULTS.filmN) > 1e-3) out.push({ label: `n_f=${p.filmN.toFixed(2)}`, reset: { filmN: DEFAULTS.filmN } });
    if (Math.abs(p.slitWidth - DEFAULTS.slitWidth) > 1e-3) out.push({ label: `a=${p.slitWidth.toFixed(2)}`, reset: { slitWidth: DEFAULTS.slitWidth } });
    if (Math.abs(p.slitRatio - DEFAULTS.slitRatio) > 1e-3) out.push({ label: `d/a=${p.slitRatio.toFixed(1)}`, reset: { slitRatio: DEFAULTS.slitRatio } });
    if (Math.abs(p.midAngle - DEFAULTS.midAngle) > 0.5) out.push({ label: `φ=${Math.round(p.midAngle)}°`, reset: { midAngle: DEFAULTS.midAngle } });
    return out;
  },
  chart(snap, baseSnap, ghost) {
    const angles = [0, 15, 30, 45, 60, 75, 90];
    return {
      series: [
        {
          label: '三片偏振透射 8·I₃/I₀',
          values: angles.map(deg => Math.sin(2 * deg * Math.PI / 180) ** 2),
          baseValues: ghost ? angles.map(() => (Math.sin(2 * snap.params.midAngle * Math.PI / 180) ** 2)) : null,
          color: 'var(--stripe)',
        },
        {
          label: '双缝零点包络',
          values: angles.map((_, idx) => snap.summaryRows[Math.min(3, Math.floor(idx / 2))].val),
          baseValues: ghost && baseSnap ? angles.map((_, idx) => baseSnap.summaryRows[Math.min(3, Math.floor(idx / 2))].val) : null,
          color: 'var(--ink)',
        },
      ],
    };
  },
  sections: [
    {
      id: 'film', number: '24.1', title: '薄膜干涉与牛顿环三维剖切',
      figure: '平凸透镜空气劈三维剖切与半波损失', guide: '拖动旋转并切至正视观察抛物面空气隙', time: 0.45,
      html: String.raw`<p>当单色光以入射角 \(i\) 照射折射率为 \(n_2\)、厚度为 \(e\) 的平行薄膜时，上下表面两束反射光的光程差包含界面反射产生的<button type="button" class="cb-term" data-term="halfWaveLoss">半波损失</button> \(\delta'\in\{0,\lambda/2\}\)：</p>
      \[\delta = 2e\sqrt{n_2^2-n_1^2\sin^2 i}+\delta',\qquad n_1\sin i=n_2\sin r.\]
      <p class="cb-chips">${stateChips}</p>
      <aside class="cb-definition"><strong>例 · MgF₂ 增透膜（Lecture 24 p.6）</strong>
      <p>当 \(n_1=1 < n_f < n_2\) 时，上下两面均由光疏射向光密，半波损失相互抵消。取 \(\lambda=550\,\mathrm{nm}\)，最小增透膜厚为：</p>
      \[d_{\min}=\frac{\lambda}{4\htmlData{sym-param=filmN}{n_f}}.\]
      <p>调节 <label class="cb-slider">膜折射率 n_f <input data-param="filmN" type="range" min="1.2" max="1.8" step="0.01" value="1.38"><output>1.38</output></label>，\(n_f=1.38\) 时 \(d_{\min}\approx 99.6\,\mathrm{nm}\)。</p></aside>
      <p>在牛顿环装置（右图 3D 剖切）中，平凸透镜与平板间形成径向对称空气隙 \(e(r)\approx r^2/(2R)\)。绕透镜旋转或俯视可见同心等厚暗环。</p>`,
    },
    {
      id: 'single', number: '24.2', title: '单缝衍射波面与三维相量螺旋',
      figure: '三维连续波面剖切与复相量螺旋', guide: '拖拽舞台右上角珊瑚色手柄实时剖切三维波面', time: 1.55,
      html: String.raw`<p>在<button type="button" class="cb-term" data-term="fraunhofer">夫琅禾费衍射</button>条件下，以缝中心为原点，位置 \(y\in[-a/2,a/2]\) 处的子波相位为 \(\phi(y)=(2\pi/\lambda)y\sin\theta\)。对缝宽积分得远屏光强：</p>
      \[\beta=\frac{\pi \htmlData{sym-param=slitWidth}{a}\sin\theta}{\lambda},\qquad I(\theta)=I_{\max}\left(\frac{\sin\beta}{\beta}\right)^2.\]
      <p>右图同时呈现两件只有真三维才能看清的几何体：一是随时间连续起伏的衍射波面（可拖拽珊瑚球手柄移动剖切面 <label class="cb-slider">剖切 x <input data-param="cutX" type="range" min="-1.4" max="2.2" step="0.05" value="1.55"><output>1.55</output></label>），二是沿缝宽方向展开的三维复相量螺旋 \((\operatorname{Re}E,\operatorname{Im}E,s)\)。</p>
      <aside class="cb-predict" data-predict="slit" data-answer="0"><strong>先猜后演 · Lecture 24 p.26 概念检查</strong>
      <p>将单缝宽度 \(a\) 减半（波长 \(\lambda\) 不变），中央明纹的角宽度 \(\Delta(\sin\theta)=2\lambda/a\) 会如何变化？</p>
      <div class="cb-predict-opts"><button type="button" data-opt="0">加宽（约变为 2 倍）</button><button type="button" data-opt="1">变窄（变为一半）</button><button type="button" data-opt="2">保持不变</button></div>
      <div class="cb-predict-feedback" hidden></div></aside>
      <p>调节 <label class="cb-slider">缝宽 a <input data-param="slitWidth" type="range" min="0.5" max="2.0" step="0.05" value="1.0"><output>1.00</output></label>，开启 4D 鬼影即可在远屏同一位置对照 \(a=1.00\) 基线包络。</p>`,
    },
    {
      id: 'double', number: '24.3', title: '双缝干涉调制与缺级（Assignment 09 Q3）',
      figure: '双缝三维波面叠加与远屏缺级包络', guide: '调节 d/a 观察主极大如何滑过衍射零点', time: 2.55,
      html: String.raw`<p>两条宽为 \(a\)、中心距为 \(d\) 的狭缝在远屏形成快振荡干涉与慢包络衍射的乘积：</p>
      \[\frac{I}{I_{\max}}=\cos^2\!\left(\frac{\pi d\sin\theta}{\lambda}\right)\left[\frac{\sin\beta}{\beta}\right]^2.\]
      <p>当整数干涉级次 \(d\sin\theta=m\lambda\) 恰好落入单缝暗纹 \(a\sin\theta=k\lambda\) 时，发生<button type="button" class="cb-term" data-term="missingOrder">缺级现象</button>，满足 \(m/k=\htmlData{sym-param=slitRatio}{d/a}\)。</p>
      <aside class="cb-warning"><strong>作业核验 · Assignment 09 Q3（d/a = 4）</strong>
      <p>取 \(\lambda=${LAMBDA_Q3_NM}\,\mathrm{nm}\)、\(a=0.700\,\mu\mathrm m\)、\(d=2.80\,\mu\mathrm m\)（\(d/a=4\)）。由 \(|\sin\theta|\le 1\) 得最大级次 \(|m|\le 5\)；缺去 \(m=\pm 4\) 后共 9 条可见明纹，最外侧 \(m=\pm 5\) 的相对光强为 \(I/I_{\max}=8/(25\pi^2)\approx ${q3LastVisibleIntensity().toFixed(4)}\)。</p></aside>
      <p>调节 <label class="cb-slider">缝距比 d/a <input data-param="slitRatio" type="range" min="3" max="8" step="0.1" value="6.0"><output>6.0</output></label>。</p>
      ${tableHtml}`,
    },
    {
      id: 'polar', number: '24.4', title: '横波三维矢量与三片偏振片复明',
      figure: 'E ⊥ B ⊥ k 三维横波与 P2 转角实操', guide: '直接在 3D 空间拖拽 P2 偏振片上的珊瑚球旋转 φ', time: 3.45,
      html: String.raw`<p>电磁波是横波，电场 \(\mathbf E\)、磁场 \(\mathbf B\) 与传播方向 \(\mathbf k\) 在三维空间中两两正交——这是任何二维平面图都无法同时完整表达的空间关系，旋转右图即可从正面与侧面确认 \(\mathbf E\perp\mathbf B\)。</p>
      <p>自然光经竖直起偏器 \(P_1\) 后强度减半（\(I_1=I_0/2\)）。在 \(P_1\) 与水平检偏器 \(P_3\) 之间插入透振轴转角为 \(\phi\) 的 \(P_2\)，连续两次应用<button type="button" class="cb-term" data-term="malus">马吕斯定律</button>：</p>
      \[I_3 = \frac{I_0}{2}\cos^2\htmlData{sym-param=midAngle}{\phi}\,\sin^2\htmlData{sym-param=midAngle}{\phi}=\frac{I_0}{8}\sin^2(2\htmlData{sym-param=midAngle}{\phi}).\]
      <aside class="cb-predict" data-predict="polar" data-answer="1"><strong>先猜后演 · Lecture 24 p.40 / Q4</strong>
      <p>两片正交偏振片（\(P_1\perp P_3\)）本应完全消光。若在中间插入一片 \(45^\circ\) 偏振片 \(P_2\)，最终透射光强 \(I_3/I_0\) 是多少？</p>
      <div class="cb-predict-opts"><button type="button" data-opt="0">0（依然完全消光）</button><button type="button" data-opt="1">1/8 = 0.125</button><button type="button" data-opt="2">1/4 = 0.250</button></div>
      <div class="cb-predict-feedback" hidden></div></aside>
      <p>直接拖拽 3D 舞台中 \(P_2\) 环上的珊瑚球，或拖动滑块 <label class="cb-slider">P2 转角 φ <input data-param="midAngle" type="range" min="0" max="90" step="1" value="45"><output>45°</output></label>。</p>
      <div class="cb-algo" aria-label="波动光学四拍因果链">
        <div class="cb-algo-title">单拍光学因果展开（与右图相位同步高亮）</div>
        <div class="cb-algo-line" data-algo-phase="0">场源建立：确定入射波长、缝宽或起偏轴向</div>
        <div class="cb-algo-line" data-algo-phase="1">三维传播：子波面扩散 / E ⊥ B 横波沿 k 轴推进</div>
        <div class="cb-algo-line" data-algo-phase="2">干涉与剖切：光程差 / 相位角 φ 决定矢量投影与相消</div>
        <div class="cb-algo-line" data-algo-phase="3">远屏与读数：更新远屏包络、缺级位置与透射光强</div>
      </div>
      <details class="cb-proof"><summary>展开证明：为什么 φ = 45° 时透射光强恰好为 I₀/8？</summary>
      <p>设 \(P_1\) 透出竖直振幅 \(E_1=E_0/\sqrt{2}\)。经 \(P_2(\phi)\) 投影后振幅为 \(E_2=E_1\cos\phi\)，方向沿 \((\cos\phi\,\hat y+\sin\phi\,\hat z)\)。再经水平 \(P_3(90^\circ)\) 取 \(\hat z\) 分量得 \(E_3=E_2\sin\phi=\frac{E_0}{\sqrt{8}}\sin(2\phi)\)，平方即得 \(I_3=\frac{I_0}{8}\sin^2(2\phi)\)。</p></details>`,
    },
  ],
  bind(reader, api) {
    const all = sel => [...reader.querySelectorAll(sel)];
    const sliders = all('[data-param]');
    const rows = all('[data-table="distribution"] tbody tr');
    const chips = all('[data-state]');
    let pinnedState = -1, prevStep = -1;

    reader.addEventListener('input', e => {
      const key = e.target.dataset.param;
      if (!key) return;
      const val = Number(e.target.value);
      e.target.nextElementSibling.value = key === 'midAngle' ? `${Math.round(val)}°` : val.toFixed(2);
      api.setParams({ [key]: val });
      api.setGhost(true);
    });
    reader.addEventListener('click', e => {
      const b = e.target.closest('button');
      const predBox = e.target.closest('[data-predict]');
      if (predBox && b?.dataset.opt !== undefined) {
        const ok = Number(b.dataset.opt) === Number(predBox.dataset.answer);
        for (const opt of predBox.querySelectorAll('[data-opt]')) opt.setAttribute('aria-pressed', String(opt === b));
        const fb = predBox.querySelector('.cb-predict-feedback');
        fb.hidden = false;
        fb.className = 'cb-predict-feedback ' + (ok ? 'is-ok' : '');
        if (predBox.dataset.predict === 'slit') {
          fb.textContent = ok
            ? '✓ 正确：角宽 2λ/a 与缝宽成反比，a 减半后中央明纹加宽为约 2 倍！已开启鬼影对照。'
            : '↺ 看右图实测：a 从 1.0 降至 0.5 时，第一暗纹向外移至 ±2λ/a，明纹明显变宽。';
          api.setParams({ slitWidth: 0.5 });
          api.setGhost(true);
          api.goToStep(1);
        } else {
          fb.textContent = ok
            ? '✓ 正确：P2 把偏振方向旋转 45° 后再向水平轴投影，透射 I₃ = (I₀/2)cos²45°sin²45° = I₀/8。'
            : '↺ 看右图三维矢量：P2 改变了中间偏振方向，使原本正交消光的光重新获得水平分量（I₀/8）。';
          api.setParams({ midAngle: 45 });
          api.setGhost(true);
          api.goToStep(3);
        }
        return;
      }
      if (b?.hasAttribute('data-state')) {
        const idx = Number(b.dataset.state);
        pinnedState = pinnedState === idx ? -1 : idx;
        api.select(pinnedState);
        api.goToStep(idx);
        return;
      }
      const row = e.target.closest('[data-table="distribution"] tbody tr');
      if (row) api.goToStep(row.sectionRowIndex);
    });

    return {
      state(index) {
        chips.forEach((c, i) => c.setAttribute('aria-pressed', String(i === index)));
      },
      refresh(snap, meta) {
        if (!snap?.params) return;
        for (const input of sliders) {
          const k = input.dataset.param;
          const v = snap.params[k];
          if (document.activeElement !== input) input.value = String(v);
          input.nextElementSibling.value = k === 'midAngle' ? `${Math.round(v)}°` : Number(v).toFixed(2);
        }
        rows.forEach((tr, k) => {
          const r = snap.summaryRows[k];
          tr.cells[1].textContent = r.param;
          tr.cells[2].textContent = r.metric;
          tr.cells[3].textContent = meta?.ghost ? r.baseMetric : '—';
        });
      },
      time(t) {
        const k = Math.min(3, Math.floor(t >= 3.999 ? 3 : t));
        if (k === prevStep) return;
        rows[prevStep]?.removeAttribute('aria-current');
        rows[k]?.setAttribute('aria-current', 'step');
        prevStep = k;
      },
    };
  },
};
