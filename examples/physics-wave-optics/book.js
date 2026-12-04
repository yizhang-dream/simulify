import { createStage } from './stage.js';
import {
  arThicknessNm, DEFAULTS, doubleSlitIntensity, doubleSlitSummary,
  LAMBDA_DIFF_UM, LAMBDA_Q3_NM, malusThreePolarizers, newtonDarkRingRadiusMm,
  q3LastVisibleIntensity, singleSlitIntensity, sinc,
} from './model.js';

const tableHtml = `
  <div class="cb-table" role="region" aria-labelledby="optics-summary-caption" tabindex="0">
    <table data-table="distribution">
      <caption id="optics-summary-caption">表 24.1　Lecture 24 四大核心实验定量核验（点选行播放对应演化）</caption>
      <thead><tr><th>实验模块</th><th>关键参数</th><th>物理量（单位）</th><th>当前值</th><th>对照值</th></tr></thead>
      <tbody>
        <tr><th><button type="button" data-step="0">24.1 薄膜</button></th><td></td><td></td><td></td><td></td></tr>
        <tr><th><button type="button" data-step="1">24.2 单缝</button></th><td></td><td></td><td></td><td></td></tr>
        <tr><th><button type="button" data-step="2">24.3 双缝</button></th><td></td><td></td><td></td><td></td></tr>
        <tr><th><button type="button" data-step="3">24.4 偏振</button></th><td></td><td></td><td></td><td></td></tr>
      </tbody>
    </table>
  </div>`;

const stateChips = ['牛顿环剖切', '单缝波面', '双缝缺级', '横波偏振']
  .map((label, i) => `<button type="button" class="cb-chip" data-state="${i}">M<sub>${i + 1}</sub> ${label}</button>`).join('');

const Q3 = doubleSlitSummary(0.70, 4.0, LAMBDA_DIFF_UM);

export const book = {
  title: '波动光学：从薄膜干涉到三维偏振',
  breadcrumb: '西湖大学 · 大学物理 A（下）· Lecture 24',
  source: 'General Physics II · Chapter 35 · Interference, Diffraction, and Polarization',
  intro: '为什么单缝衍射在远屏形成明暗包络，双缝会让特定干涉级次“神秘消失”，而插入第三片 45° 偏振片又能让正交消光的光重新透射？拖动 3D 剖切面与偏振片转角，在真实三维空间中逐拍拆解波动光学。',
  createStage,
  timeMode: 'section-loop',
  trackLabel: '本节相位',
  initialPhaseLabel: '00 初始状态',
  ghostLabel: '显示对照',
  ghostLegend: '对照参考',
  sectionForTime: t => Math.min(3, Math.floor(t >= 3.999 ? 3 : t)),
  tickLabels: ['0 薄膜', '1 单缝', '2 双缝', '3 偏振', '4 终态'],
  glossary: {
    halfWaveLoss: {
      title: '半波损失（Half-Wave Phase Shift）',
      body: '光从光疏介质近法向入射到光密介质反射时，反射波相位突变 π（等价光程差 λ/2）。',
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
    { kind: 'definition', label: '薄膜光程差公式与等厚条纹、等倾条纹判据', section: 'film' },
    { kind: 'example', label: '牛顿环暗环半径与 MgF₂ 增透膜对比算例', section: 'film' },
    { kind: 'derivation', label: '单缝积分推导 sinc²(β) 与三维相量螺旋闭合', section: 'single' },
    { kind: 'concept', label: 'p.26 缝宽减半与中央明纹加宽', section: 'single' },
    { kind: 'derivation', label: '双缝调制公式与缺级比 m/k = d/a', section: 'double' },
    { kind: 'homework', label: 'Assignment 09 Q3：d/a = 4 缺级与末级光强 8/(25π²)', section: 'double' },
    { kind: 'physics', label: '横波三维矢量关系 E ⊥ B ⊥ k', section: 'polar' },
    { kind: 'example', label: 'p.40 / Q4 三片偏振片 45° 复明 I₃ = I₀/8', section: 'polar' },
  ],
  presets: [
    { label: '默认牛顿环', section: 'film', patch: { filmLambdaNm: 550, lensR: 2.0 }, ghost: false, time: 0.45, active: s => Math.abs(s.params.filmLambdaNm - 550) < 1e-3 && Math.abs(s.params.lensR - 2.0) < 1e-3 },
    { label: '蓝光 λ=450 nm', section: 'film', patch: { filmLambdaNm: 450 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.filmLambdaNm - 450) < 1e-3 },
    { label: '大曲率 R=3.5 m', section: 'film', patch: { lensR: 3.5 }, ghost: true, time: 0.45, active: s => Math.abs(s.params.lensR - 3.5) < 1e-3 },

    { label: '默认单缝 a=1.40 μm', section: 'single', patch: { slitWidthUm: 1.40, probeSin: 0.25 }, ghost: false, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.probeSin - 0.25) < 1e-2 },
    { label: '缝宽减半 a=0.70 μm', section: 'single', patch: { slitWidthUm: 0.70 }, ghost: true, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 },
    { label: '一级暗纹闭合 β=π', section: 'single', patch: { slitWidthUm: 1.40, probeSin: +(LAMBDA_DIFF_UM / 1.40).toFixed(4) }, ghost: false, time: 1.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.probeSin - LAMBDA_DIFF_UM / 1.40) < 1e-2 },

    { label: '默认双缝 d/a=6', section: 'double', patch: { slitWidthUm: 1.40, slitRatio: 6.0 }, ghost: false, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 1.40) < 1e-3 && Math.abs(s.params.slitRatio - 6.0) < 1e-3 },
    { label: '作业 Q3 (d/a=4)', section: 'double', patch: { slitWidthUm: 0.70, slitRatio: 4.0 }, ghost: true, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 && Math.abs(s.params.slitRatio - 4.0) < 1e-3 },
    { label: '密排双缝 d/a=3', section: 'double', patch: { slitWidthUm: 0.70, slitRatio: 3.0 }, ghost: true, time: 2.55, active: s => Math.abs(s.params.slitWidthUm - 0.70) < 1e-3 && Math.abs(s.params.slitRatio - 3.0) < 1e-3 },

    { label: '45° 最大复明', section: 'polar', patch: { midAngle: 45 }, ghost: false, time: 3.45, active: s => Math.round(s.params.midAngle) === 45 },
    { label: '正交消光 φ=0°', section: 'polar', patch: { midAngle: 0 }, ghost: true, time: 3.45, active: s => Math.round(s.params.midAngle) === 0 },
    { label: '30° 偏转', section: 'polar', patch: { midAngle: 30 }, ghost: true, time: 3.45, active: s => Math.round(s.params.midAngle) === 30 },
  ],
  activeConditions(s) {
    const p = s.params;
    const out = [];
    if (Math.abs(p.filmLambdaNm - DEFAULTS.filmLambdaNm) > 1) {
      out.push({ section: 'film', label: `λ=${Math.round(p.filmLambdaNm)} nm`, reset: { filmLambdaNm: DEFAULTS.filmLambdaNm } });
    }
    if (Math.abs(p.lensR - DEFAULTS.lensR) > 0.05) {
      out.push({ section: 'film', label: `R=${p.lensR.toFixed(1)} m`, reset: { lensR: DEFAULTS.lensR } });
    }
    if (Math.abs(p.slitWidthUm - DEFAULTS.slitWidthUm) > 1e-3) {
      out.push({ sections: ['single', 'double'], label: `a=${p.slitWidthUm.toFixed(2)} μm`, reset: { slitWidthUm: DEFAULTS.slitWidthUm } });
    }
    if (Math.abs(p.slitRatio - DEFAULTS.slitRatio) > 0.05) {
      out.push({ section: 'double', label: `d/a=${p.slitRatio.toFixed(1)}`, reset: { slitRatio: DEFAULTS.slitRatio } });
    }
    if (Math.abs(p.midAngle - DEFAULTS.midAngle) > 0.5) {
      out.push({ section: 'polar', label: `φ=${Math.round(p.midAngle)}°`, reset: { midAngle: DEFAULTS.midAngle } });
    }
    return out;
  },
  chart(snap, baseSnap, ghost) {
    if (snap.step === 0) {
      const lamVals = Array.from({ length: 25 }, (_, i) => 400 + (300 * i) / 24);
      return {
        title: '牛顿环第一暗环半径 r₁(λ)',
        xAxis: { label: '入射波长 λ (nm，拖动调节)', ticks: ['400', '500', '600', '700'] },
        yAxis: { min: 0.6, max: 1.8 },
        scrub: { param: 'filmLambdaNm', min: 400, max: 700, step: 5 },
        markerValue: snap.params.filmLambdaNm,
        series: [{
          label: 'r₁ (mm)',
          values: lamVals.map(lam => newtonDarkRingRadiusMm(1, snap.params.lensR, lam)),
          baseValues: ghost && baseSnap ? lamVals.map(lam => newtonDarkRingRadiusMm(1, baseSnap.params.lensR, lam)) : null,
          color: 'var(--stripe)',
        }],
      };
    }
    if (snap.step === 1) {
      const sines = Array.from({ length: 65 }, (_, i) => -0.95 + (1.90 * i) / 64);
      return {
        title: '单缝远屏相对光强 I(sinθ)',
        xAxis: { label: '衍射角正弦 sinθ（拖动探测相量螺旋）', ticks: ['-0.95', '-0.48', '0', '0.48', '0.95'] },
        yAxis: { min: 0, max: 1 },
        scrub: { param: 'probeSin', min: -0.95, max: 0.95, step: 0.01 },
        markerValue: snap.params.probeSin,
        series: [{
          label: '单缝光强',
          values: sines.map(s => singleSlitIntensity(s, snap.params.slitWidthUm, LAMBDA_DIFF_UM)),
          baseValues: ghost && baseSnap ? sines.map(s => singleSlitIntensity(s, baseSnap.params.slitWidthUm, LAMBDA_DIFF_UM)) : null,
          color: 'var(--stripe)',
        }],
      };
    }
    if (snap.step === 2) {
      const sines = Array.from({ length: 81 }, (_, i) => -1.0 + (2.0 * i) / 80);
      return {
        title: '双缝远屏相对光强 I(sinθ)',
        xAxis: { label: '衍射角正弦 sinθ', ticks: ['-1.0', '-0.5', '0', '0.5', '1.0'] },
        yAxis: { min: 0, max: 1 },
        scrub: 'none',
        series: [
          {
            label: '双缝光强',
            values: sines.map(s => doubleSlitIntensity(s, snap.params.slitWidthUm, snap.params.slitRatio, LAMBDA_DIFF_UM)),
            baseValues: ghost && baseSnap ? sines.map(s => doubleSlitIntensity(s, baseSnap.params.slitWidthUm, baseSnap.params.slitRatio, LAMBDA_DIFF_UM)) : null,
            color: 'var(--stripe)',
          },
          {
            label: '单缝包络',
            values: sines.map(s => singleSlitIntensity(s, snap.params.slitWidthUm, LAMBDA_DIFF_UM)),
            color: 'var(--ink)',
          },
        ],
      };
    }
    const angles = Array.from({ length: 37 }, (_, i) => i * 2.5);
    return {
      title: '三片偏振片透射率 I₃/I₀(φ)',
      xAxis: { label: '中间偏振片转角 φ（拖动调节）', ticks: ['0°', '30°', '45°', '60°', '90°'] },
      yAxis: { min: 0, max: 0.14 },
      scrub: { param: 'midAngle', min: 0, max: 90, step: 1 },
      markerValue: snap.params.midAngle,
      series: [{
        label: 'I₃ / I₀',
        values: angles.map(deg => malusThreePolarizers(deg).afterP3),
        baseValues: ghost && baseSnap ? angles.map(() => malusThreePolarizers(baseSnap.params.midAngle).afterP3) : null,
        color: 'var(--stripe)',
      }],
    };
  },
  sections: [
    {
      id: 'film',
      number: '24.1',
      title: '薄膜干涉、等厚/等倾条纹与牛顿环剖切',
      figure: '平凸透镜空气劈三维剖切与上下表面反射光路',
      guide: '拖动旋转并切至正视，观察封闭透镜底面与平板间的抛物面空气隙',
      time: 0.45,
      timeRange: [0, 0.999],
      phaseLabel: '等厚干涉光路',
      compass: { mode: 'axes', labels: ['r', 'e', 'z'] },
      relation: { kind: 'parallel' },
      legend: [
        { key: 'transit', label: '入射与上表面反射光' },
        { key: 'hazard', label: '下表面反射光（含半波损失）' },
        { key: 'pillar', label: '平凸透镜与平板剖切' },
      ],
      html: String.raw`<p>当单色光以入射角 \(i\) 照射折射率为 \(n_2\)、厚度为 \(e\) 的薄膜时，上下表面两束反射光的光程差包含界面反射产生的<button type="button" class="cb-term" data-term="halfWaveLoss">半波损失</button> \(\delta'\in\{0,\lambda/2\}\)：</p>
      \[\delta = 2e\sqrt{n_2^2-n_1^2\sin^2 i}+\delta',\qquad n_1\sin i=n_2\sin r.\]
      <p>依据变量是厚度 \(e\) 还是倾角 \(i\)，薄膜干涉分为两类典型条纹：<strong>等厚条纹</strong>对应平行光入射厚度变化的劈尖或空气隙（\(i\) 恒定），同一条纹对应相同厚度，相邻暗纹厚度差 \(\Delta e=\lambda/(2n_2)\)；<strong>等倾条纹</strong>对应平行平面薄膜（\(e\) 恒定、入射角 \(i\) 变化），相同倾角光线经透镜汇聚为内疏外密的同心圆环。</p>
      <p class="cb-chips">${stateChips}</p>
      <p>右图展示牛顿环等厚干涉实验台：封闭平凸透镜与平板间形成径向空气隙 \(e(r)\approx r^2/(2R)\)。光线在透镜下表面（玻璃→空气）反射无半波损失，在平板上表面（空气→玻璃）反射产生 \(\pi\) 半波损失，因此中心 \(r=0\) 处恒为暗斑，第 \(k\) 级暗环与明环半径分别为 \(r_k=\sqrt{kR\lambda}\)、\(r_k'=\sqrt{(k-\tfrac12)R\lambda}\)。</p>
      <p>调节 <label class="cb-slider">入射波长 λ <input data-param="filmLambdaNm" type="range" min="400" max="700" step="5" value="550"><output>550 nm</output></label> 与 <label class="cb-slider">透镜曲率半径 R <input data-param="lensR" type="range" min="1.0" max="4.0" step="0.1" value="2.0"><output>2.0 m</output></label>，实时得第一暗环半径 <output data-live="r1">r₁ = 1.049 mm</output>。</p>
      <aside class="cb-definition"><strong>对比算例 · MgF₂ 增透膜（Lecture 24 p.6）</strong>
      <p>与牛顿环（仅单面有半波损失）不同，若在空气（\(n_1=1\)）与玻璃（\(n_2=1.52\)）之间镀一层折射率 \(n_f=1.38\) 的 \(\mathrm{MgF_2}\) 增透膜，因 \(n_1 &lt; n_f &lt; n_2\)，上下两表面均由光疏射向光密，半波损失相互抵消（\(\delta'=0\)）。垂直入射时，最小相消厚度为：</p>
      \[d_{\min}=\frac{\lambda}{4n_f}\approx \htmlData{sym-state=0}{\text{99.6 nm}}\quad(\lambda=550\,\mathrm{nm}).\]
      <p>随上方当前波长 \(\lambda\) 联动换算：<output data-live="ar">λ = 550 nm 时 MgF₂ 增透膜厚 d_min = 99.6 nm</output>。</p></aside>`,
    },
    {
      id: 'single',
      number: '24.2',
      title: '单缝衍射波面与三维相量螺旋',
      figure: '三维连续波面、前向远屏光强与复相量螺旋',
      guide: '拖动 sinθ 探测远屏位置与相量螺旋闭合，或拖拽珊瑚球剖切波面',
      time: 1.55,
      timeRange: [1, 1.999],
      phaseLabel: '单缝波面传播',
      compass: { mode: 'axes', labels: ['x', 'I', 'y'] },
      relation: { kind: 'parallel' },
      legend: [
        { key: 'pillar', label: '三维衍射波面' },
        { key: 'transit', label: '远屏光强与相量螺旋' },
        { key: 'hazard', label: '狭缝挡板' },
      ],
      html: String.raw`<p>在<button type="button" class="cb-term" data-term="fraunhofer">夫琅禾费衍射</button>条件下，取入射波长 \(\lambda = 501.5\,\mathrm{nm}\)，以缝中心为原点，位置 \(y\in[-a/2,a/2]\) 处的子波相位为 \(\phi(y)=(2\pi/\lambda)y\sin\theta\)。沿缝宽积分得远屏光强：</p>
      \[\beta=\frac{\pi \htmlData{sym-param=slitWidthUm}{a}\sin\theta}{\lambda},\qquad I(\theta)=I_{\max}\left(\frac{\sin\beta}{\beta}\right)^2.\]
      <details class="cb-proof"><summary>展开推导：子波积分如何给出 sinc²(β) 与相量螺旋闭合？</summary>
      <p>将缝宽分成无穷多窄带 \(dy\)，复振幅微元 \(dE\propto e^{i\phi(y)}dy\)。沿缝宽积分得 \(E(\theta)\propto \int_{-a/2}^{a/2}e^{i(2\pi/\lambda)y\sin\theta}dy = a\,\frac{\sin\beta}{\beta}\)，光强正比于 \(|E|^2\) 即得 \(\mathrm{sinc}^2(\beta)\)。</p>
      <p>右图上方的三维曲线把每一小段 \(dE\) 首尾相接，沿缝坐标 \(s=2y/a\in[-1,1]\) 展开为螺旋 \((\operatorname{Re}E,\operatorname{Im}E,s)\)，并用黑色直弦连接首尾表示合振幅 \(|E|\)：当 \(\beta=k\pi\)（\(k=\pm 1,\pm 2,\dots\)）时，相量首尾在水平面投影闭合，合振幅为零，远屏出现暗纹。</p></details>
      <p>拖动探测方向 <label class="cb-slider">观测角 sinθ <input data-param="probeSin" type="range" min="-0.95" max="0.95" step="0.01" value="0.25"><output>0.25</output></label> 直接驱动三维相量螺旋与远屏竖直探针（<output data-live="phasor">β = 0.70π · I/I₀ = 0.135</output>），也可拖动剖切面 <label class="cb-slider">剖切 x <input data-param="cutX" type="range" min="-1.4" max="2.0" step="0.05" value="1.55"><output>1.55</output></label> 观察波前内部振幅分布。</p>
      <aside class="cb-predict" data-predict="slit" data-answer="0"><strong>思考题 · Lecture 24 p.26 概念检查</strong>
      <p>将单缝宽度 \(a\) 由 \(1.40\,\mu\mathrm m\) 减半至 \(0.70\,\mu\mathrm m\)（波长 \(\lambda\) 不变），中央明纹的角宽度 \(\Delta(\sin\theta)=2\lambda/a\) 会如何变化？</p>
      <div class="cb-predict-opts"><button type="button" data-opt="0">加宽（变为 2 倍）</button><button type="button" data-opt="1">变窄（变为一半）</button><button type="button" data-opt="2">保持不变</button></div>
      <div class="cb-predict-feedback" hidden></div></aside>
      <p>调节 <label class="cb-slider">缝宽 a <input data-param="slitWidthUm" type="range" min="0.50" max="2.00" step="0.05" value="1.40"><output>1.40 μm</output></label>，当前 <output data-live="slitWidth">Δ(sinθ) = 0.716</output>，开启「显示对照」可在远屏同一位置对比默认缝宽的参考包络。</p>`,
    },
    {
      id: 'double',
      number: '24.3',
      title: '双缝干涉调制与缺级（Assignment 09 Q3）',
      figure: '双缝三维波面叠加与前向远屏缺级包络',
      guide: '调节 d/a 观察双缝主极大如何滑过单缝零点形成缺级',
      time: 2.55,
      timeRange: [2, 2.999],
      phaseLabel: '双缝波面叠加',
      compass: { mode: 'axes', labels: ['x', 'I', 'y'] },
      relation: { kind: 'derives', from: '24.2', carriesOver: '沿用单缝 sinc²(β) 衍射包络与 λ=501.5 nm', adds: '插入中央隔板形成双缝，观察缺级与截止级次' },
      legend: [
        { key: 'transit', label: '双缝调制光强' },
        { key: 'pillar', label: '三维叠加波面与单缝包络' },
        { key: 'hazard', label: '狭缝与中央隔板' },
      ],
      html: String.raw`<p>在 §24.2 单缝的基础上插入不透光中央隔板，形成两条宽为 \(a\)、中心距为 \(d\) 的狭缝。远屏光强是双缝干涉项与单缝衍射包络的乘积：</p>
      \[\frac{I}{I_{\max}}=\cos^2\!\left(\frac{\pi d\sin\theta}{\lambda}\right)\left[\frac{\sin\beta}{\beta}\right]^2.\]
      <p>当整数干涉级次 \(d\sin\theta=m\lambda\) 恰好落入单缝暗纹 \(a\sin\theta=k\lambda\) 时，发生<button type="button" class="cb-term" data-term="missingOrder">缺级现象</button>，满足 \(m/k=\htmlData{sym-param=slitRatio}{d/a}\)。右图远屏同时绘制双缝光强与当前单缝包络，并在真实角位置标注缺级。</p>
      <aside class="cb-warning"><strong>作业核验 · Assignment 09 Q3（d/a = 4）</strong>
      <p>取 \(\lambda=${LAMBDA_Q3_NM}\,\mathrm{nm}\)、\(a=0.70\,\mu\mathrm m\)、\(d=2.80\,\mu\mathrm m\)（\(d/a=4\)）。</p>
      <p>由 \(|\sin\theta|\le 1\) 得截止级次 \(|m|\le \lfloor d/\lambda \rfloor = \lfloor 2800/501.5\rfloor = ${Q3.mMax}\)；因 \(d/a=4\)，缺去 \(m=\pm ${Q3.missing[0]}\) 后共 \(11-2=${Q3.visibleCount}\) 条可见明纹。最外侧 \(m=\pm ${Q3.lastVisibleOrder}\) 处 \(\sin\theta=${Q3.lastVisibleOrder}\lambda/d\)，代入 \(\beta=\frac{\pi a\sin\theta}{\lambda}=\frac{5\pi}{4}\)，得相对光强 \(I/I_{\max}=\mathrm{sinc}^2(5\pi/4)=8/(25\pi^2)\approx ${q3LastVisibleIntensity().toFixed(4)}\)。</p></aside>
      <p>调节 <label class="cb-slider">缝距比 d/a <input data-param="slitRatio" type="range" min="2.5" max="8.0" step="0.1" value="6.0"><output>6.0</output></label>，实时得 <output data-live="double">截止 m ≤ 16 · 缺级 ±6 · 可见 31 条</output>。</p>
      ${tableHtml}`,
    },
    {
      id: 'polar',
      number: '24.4',
      title: '横波三维矢量与三片偏振片复明',
      figure: '多方位自然光入射、E ⊥ B ⊥ k 右手定则与 P₂ 转角实操',
      guide: '直接在 3D 空间拖拽 P₂ 偏振片上的珊瑚球旋转 φ',
      time: 3.45,
      timeRange: [3, 4.0],
      phaseLabel: '横波三维传播',
      compass: { mode: 'axes', labels: ['k', 'E', 'B'] },
      relation: { kind: 'parallel' },
      legend: [
        { key: 'transit', label: '电场矢量 E' },
        { key: 'hazard', label: '磁场矢量 B' },
        { key: 'pillar', label: '偏振片 P₁ / P₂ / P₃' },
      ],
      html: String.raw`<p>电磁波是横波，电场 \(\mathbf E\)、磁场 \(\mathbf B\) 与传播方向 \(\mathbf k\) 在三维空间中满足右手螺旋关系 \(\mathbf E\times\mathbf B\parallel \mathbf k\) 且两两正交。入射自然光由多个等概率随机偏振方位与相位的横波叠加而成（右图 \(P_1\) 左侧以 0°、60°、120° 三组正交 \(\mathbf E,\mathbf B\) 示意）。</p>
      <p>自然光经竖直起偏器 \(P_1\) 后强度减半（\(I_1=I_0/2\)）。在 \(P_1\) 与水平检偏器 \(P_3\) 之间插入透振轴转角为 \(\phi\) 的 \(P_2\)，连续两次应用<button type="button" class="cb-term" data-term="malus">马吕斯定律</button>：</p>
      \[I_3 = \frac{I_0}{2}\cos^2\htmlData{sym-param=midAngle}{\phi}\,\sin^2\htmlData{sym-param=midAngle}{\phi}=\frac{I_0}{8}\sin^2(2\htmlData{sym-param=midAngle}{\phi}).\]
      <aside class="cb-predict" data-predict="polar" data-answer="1"><strong>思考题 · Lecture 24 p.40 / Q4</strong>
      <p>两片正交偏振片（\(P_1\perp P_3\)）本应完全消光。若在中间插入一片 \(45^\circ\) 偏振片 \(P_2\)，最终透射光强 \(I_3/I_0\) 是多少？</p>
      <div class="cb-predict-opts"><button type="button" data-opt="0">0（依然完全消光）</button><button type="button" data-opt="1">1/8 = 0.125</button><button type="button" data-opt="2">1/4 = 0.250</button></div>
      <div class="cb-predict-feedback" hidden></div></aside>
      <p>直接拖拽 3D 舞台中 \(P_2\) 环上的珊瑚球，或拖动滑块 <label class="cb-slider">P₂ 转角 φ <input data-param="midAngle" type="range" min="0" max="90" step="1" value="45"><output>45°</output></label>，实时得 <output data-live="polar">I₃/I₀ = 0.1250</output>。</p>
      <div class="cb-algo" aria-label="三片偏振片透射级联过程">
        <div class="cb-algo-title">级联透射流程（与右图相位同步高亮）</div>
        <div class="cb-algo-line" data-algo-phase="0">自然光多方位入射：0° / 60° / 120° 等概率横波沿 k 轴射向 P₁</div>
        <div class="cb-algo-line" data-algo-phase="1">P₁ 竖直起偏：仅保留竖直分量 E₁ = E₀/√2，B₁ 沿水平轴</div>
        <div class="cb-algo-line" data-algo-phase="2">P₂ 偏转投影：按转角 φ 投影出 E₂ = E₁ cosφ，旋转偏振面</div>
        <div class="cb-algo-line" data-algo-phase="3">P₃ 水平复明：向水平轴二次投影得 E₃ = E₁ cosφ sinφ，I₃ = (I₀/8)sin²(2φ)</div>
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
    const liveR1 = reader.querySelector('[data-live="r1"]');
    const liveAr = reader.querySelector('[data-live="ar"]');
    const livePhasor = reader.querySelector('[data-live="phasor"]');
    const liveSlitWidth = reader.querySelector('[data-live="slitWidth"]');
    const liveDouble = reader.querySelector('[data-live="double"]');
    const livePolar = reader.querySelector('[data-live="polar"]');
    const comparativeParams = new Set(['filmLambdaNm', 'lensR', 'slitWidthUm', 'slitRatio', 'midAngle']);
    let pinnedState = -1, prevStep = -1, verifyAnim = 0;

    const fmtSliderOut = (key, val) => {
      if (key === 'filmLambdaNm') return `${Math.round(val)} nm`;
      if (key === 'lensR') return `${Number(val).toFixed(1)} m`;
      if (key === 'slitWidthUm') return `${Number(val).toFixed(2)} μm`;
      if (key === 'slitRatio') return Number(val).toFixed(1);
      if (key === 'midAngle') return `${Math.round(val)}°`;
      return Number(val).toFixed(2);
    };

    const animateParam = (key, from, to, durationMs = 680) => {
      if (verifyAnim) cancelAnimationFrame(verifyAnim);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        api.setParams({ [key]: to });
        return;
      }
      const start = performance.now();
      const stepFrame = now => {
        const p = Math.min(1, (now - start) / durationMs);
        const eased = p * p * (3 - 2 * p);
        api.setParams({ [key]: from + (to - from) * eased });
        if (p < 1) verifyAnim = requestAnimationFrame(stepFrame);
        else verifyAnim = 0;
      };
      verifyAnim = requestAnimationFrame(stepFrame);
    };

    reader.addEventListener('input', e => {
      const key = e.target.dataset.param;
      if (!key) return;
      const val = Number(e.target.value);
      e.target.nextElementSibling.value = fmtSliderOut(key, val);
      api.setParams({ [key]: val });
      if (comparativeParams.has(key)) api.setGhost(true);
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
        const isSlit = predBox.dataset.predict === 'slit';
        const msg = isSlit
          ? (ok
              ? '✓ 正确：角宽 2λ/a 与缝宽成反比，a 减半后中央明纹加宽为 2 倍。'
              : '↺ 解析：角宽 2λ/a 与缝宽 a 成反比，a 减半后第一暗纹向外移至 ±2λ/a，明纹加宽为 2 倍。')
          : (ok
              ? '✓ 正确：P₂ 把偏振方向旋转 45° 后再向水平轴投影，透射 I₃ = (I₀/2)cos²45°sin²45° = I₀/8。'
              : '↺ 解析：P₂ 改变了中间偏振方向，使原本正交消光的光重新获得水平分量（I₀/8）。');
        fb.innerHTML = `${msg} <button type="button" class="cb-predict-verify">▶ 在右图验证</button>`;
        fb.querySelector('.cb-predict-verify').onclick = () => {
          if (isSlit) {
            api.setParams({ slitWidthUm: 1.40 });
            api.setGhost(true);
            api.goToStep(1);
            animateParam('slitWidthUm', 1.40, 0.70, 680);
          } else {
            api.setParams({ midAngle: 0 });
            api.setGhost(true);
            api.goToStep(3);
            animateParam('midAngle', 0, 45, 720);
          }
        };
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
        const p = snap.params;
        for (const input of sliders) {
          const k = input.dataset.param;
          const v = p[k];
          if (document.activeElement !== input) input.value = String(v);
          input.nextElementSibling.value = fmtSliderOut(k, v);
        }
        if (liveR1) {
          const r1 = newtonDarkRingRadiusMm(1, p.lensR, p.filmLambdaNm);
          liveR1.textContent = `r₁ = ${r1.toFixed(3)} mm`;
        }
        if (liveAr) {
          const dAr = arThicknessNm(1.38, p.filmLambdaNm);
          liveAr.textContent = `λ = ${Math.round(p.filmLambdaNm)} nm 时 MgF₂ 增透膜厚 ${dAr.toFixed(1)} nm`;
        }
        if (livePhasor) {
          const beta = (Math.PI * p.slitWidthUm * p.probeSin) / LAMBDA_DIFF_UM;
          const inten = sinc(beta) ** 2;
          livePhasor.textContent = `β = ${(beta / Math.PI).toFixed(2)}π · I/I₀ = ${inten.toFixed(3)}`;
        }
        if (liveSlitWidth) {
          const w = Math.min(2, (2 * LAMBDA_DIFF_UM) / p.slitWidthUm);
          liveSlitWidth.textContent = `Δ(sinθ) = ${w.toFixed(3)}`;
        }
        if (liveDouble) {
          const ds = doubleSlitSummary(p.slitWidthUm, p.slitRatio, LAMBDA_DIFF_UM);
          const miss = ds.missing.length ? `±${ds.missing.join(', ±')}` : '无';
          liveDouble.textContent = `截止 m ≤ ${ds.mMax} · 缺级 ${miss} · 可见 ${ds.visibleCount} 条`;
        }
        if (livePolar) {
          const m = malusThreePolarizers(p.midAngle);
          livePolar.textContent = `I₃/I₀ = ${m.afterP3.toFixed(4)}`;
        }
        rows.forEach((tr, k) => {
          const r = snap.summaryRows[k];
          tr.cells[1].textContent = r.param;
          tr.cells[2].textContent = r.quantity;
          tr.cells[3].textContent = r.metric;
          tr.cells[4].textContent = meta?.ghost ? r.baseMetric : '—';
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
