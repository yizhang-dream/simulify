import {
  doubleSlitSummary, LAMBDA_DIFF_UM, LAMBDA_Q3_NM, q3LastVisibleIntensity,
} from './model.js';

const Q3 = doubleSlitSummary(0.70, 4.0, LAMBDA_DIFF_UM);

export const TABLE_HTML = `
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

export const STATE_CHIPS = ['牛顿环剖切', '单缝波面', '双缝缺级', '横波偏振']
  .map((label, i) => `<button type="button" class="cb-chip" data-state="${i}">M<sub>${i + 1}</sub> ${label}</button>`).join('');

export const GLOSSARY = {
  opticalPath: {
    title: '光程（Optical Path Length）',
    body: '光在折射率为 n 的介质中走过几何路程 l 时，相位积累等价于在真空中走过长度 L = nl，用来把不同介质中的相位差统一折算为真空波长基准。',
    section: 'film',
    sectionNumber: '24.1',
  },
  halfWaveLoss: {
    title: '半波损失（Half-Wave Phase Shift）',
    body: '光从光疏介质近法向入射到光密介质表面反射时，反射波电场矢量反向，相位突变 π（等价光程差 λ/2）；从光密射向光疏反射时不发生突变。',
    section: 'film',
    sectionNumber: '24.1',
  },
  huygensFresnel: {
    title: '惠更斯-菲涅尔原理（Huygens–Fresnel Principle）',
    body: '波阵面上每一点都可视为发射球面次波的波源，空间任意点处的光振动是所有这些次波相干叠加的结果。',
    section: 'single',
    sectionNumber: '24.2',
  },
  fraunhofer: {
    title: '夫琅禾费衍射（Fraunhofer Diffraction）',
    body: '光源与接收屏有效位于无穷远（或置于透镜焦平面），入射波面与出射衍射波面均可视为平面波的远场衍射极限。',
    section: 'single',
    sectionNumber: '24.2',
  },
  missingOrder: {
    title: '双缝缺级（Missing Order）',
    body: '当双缝干涉极大条件 d sinθ = mλ 与单缝衍射极小条件 a sinθ = kλ 同时满足时，该级干涉明纹因单缝包络为零而被“乘没”（m/k = d/a）。',
    section: 'double',
    sectionNumber: '24.3',
  },
  unpolarized: {
    title: '自然光（Unpolarized Light）',
    body: '由大量独立原子发射的非相干波列叠加而成，横向各方位角 α ∈ [0, 2π) 上的电场振动概率均等，通过任意偏振片后光强严格减半。',
    section: 'polar',
    sectionNumber: '24.4',
  },
  malus: {
    title: '马吕斯定律（Malus’s Law）',
    body: '线偏振光通过检偏器后，透射光强满足 I = I₀ cos²θ，其中 θ 为入射偏振方向与检偏器透振轴之间的夹角。',
    section: 'polar',
    sectionNumber: '24.4',
  },
};

export const COVERAGE = [
  { kind: 'definition', label: '薄膜光程差推导与等厚条纹、等倾条纹判据', section: 'film' },
  { kind: 'example', label: '牛顿环暗环半径与 MgF₂ 增透膜对比算例', section: 'film' },
  { kind: 'derivation', label: '半波带法、单缝积分推导 sinc²(β) 与三维相量螺旋', section: 'single' },
  { kind: 'concept', label: 'p.26 缝宽减半与中央明纹加宽', section: 'single' },
  { kind: 'derivation', label: '双缝调制公式与缺级比 m/k = d/a', section: 'double' },
  { kind: 'homework', label: 'Assignment 09 Q3：d/a = 4 缺级与末级光强 8/(25π²)', section: 'double' },
  { kind: 'physics', label: '横波三维矢量关系 E ⊥ B ⊥ k 与自然光图景', section: 'polar' },
  { kind: 'example', label: 'p.40 / Q4 三片偏振片 45° 复明 I₃ = I₀/8', section: 'polar' },
];

export const SECTIONS_HTML = {
  film: String.raw`<div class="cb-cue" data-cue="film-wavelength"><h3>1. 为什么肥皂泡有彩色，而普通窗玻璃没有？</h3>
    <p>把一束单色光打在薄膜上，上下两个表面各反射回一束光。两束光来自同一入射波列，频率相同、振动方向一致，因此满足相干条件。这种靠界面反射/透射把同一波前“劈成两份振幅”的做法叫<strong>分振幅干涉</strong>，区别于后文双缝靠两条狭缝取样的<strong>分波阵面干涉</strong>。</p>
    <p>为什么几毫米厚的窗玻璃看不到彩色条纹？因为普通太阳光由大量原子随机辐射出有限长度的波列（相干长度仅微米量级）。玻璃厚度远超相干长度时，上下表面反射回来的已不是同一波列，相位差随机跳变，干涉条纹被完全平均掉；只有厚度在微米或亚微米量级的肥皂膜、油膜、空气隙，才能在白光下呈现清晰色彩。</p>
    <p>要计算两束反射光的相位差，必须先解决介质中的波长变化。光从真空进入折射率为 \(n\) 的介质时，周期性驱动界面电子，因此<strong>频率 \(f\) 保持不变</strong>，但传播速度降为 \(v = c/n\)，波长随之压缩为 \(\lambda_n = v/f = \lambda_0/n\)。光在介质中走过几何距离 \(l\)，经过的完整波数为 \(l/\lambda_n = nl/\lambda_0\)，积累的相位为 \(\frac{2\pi}{\lambda_0}(nl)\)。于是我们把几何路程乘以折射率定义为<button type="button" class="cb-term" data-term="opticalPath">光程</button> \(L = nl\)，把不同介质的相位差统一折算到真空波长 \(\lambda_0\) 基准下：\(\Delta\phi = \frac{2\pi}{\lambda_0}\delta\)。</p>

    <p><strong>对照右图操作</strong>：拖动<button type="button" class="cb-ref" data-focus="medium-slab">介质块</button>折射率，观察光波进入透明介质后波长如何实时压缩为 \(\lambda_0/n\)（勾选「显示对照」可叠出默认 \(n=1.50\) 蓝灰参考波）：<label class="cb-slider">折射率 n <input data-param="filmN" type="range" min="1.00" max="2.00" step="0.05" value="1.50"><output>1.50</output></label>，实时介质波长 <output data-live="mediumLambda">λₙ = 366.7 nm</output></p></div>

    <div class="cb-cue" data-cue="film-oblique"><h3>2. 完整几何推导：薄膜光程差公式中的根号从哪来？</h3>
    <p>设平面平行薄膜折射率为 \(n_2\)、厚度为 \(e\)，置于折射率为 \(n_1\) 的介质（如空气 \(n_1=1\)）中。单色光以入射角 \(i\) 射向薄膜上表面 \(A\) 点：第一束光在 \(A\) 点直接反射；第二束光折射进入膜内（折射角 \(r\)，满足斯涅尔定律 \(n_1\sin i = n_2\sin r\)），在下表面 \(B\) 点反射后从上表面 \(C\) 点射出，再与第一束光平行射向远方或汇聚于透镜焦平面。</p>
    <p>过 \(C\) 点作第一束反射光的垂线 \(CD\)。由同波前等相位原理，两束光从 \(C\)、\(D\) 之后不再产生额外光程差，因此只需比较从分束点 \(A\) 各自走到等相位面 \(CD\) 的光程。在膜内，\(\overline{AB}=\overline{BC}=e/\cos r\)，光程为 \(2n_2 e/\cos r\)；在膜外，\(\overline{AC}=2e\tan r\)，故 \(\overline{AD}=\overline{AC}\sin i = 2e\tan r\sin i\)，光程为 \(2n_1 e\tan r\sin i\)。两者相减并代入 \(n_1\sin i = n_2\sin r\)：</p>
    \[\delta_{\text{geom}} = \frac{2n_2 e}{\cos r} - 2n_1 e\tan r\sin i = \frac{2n_2 e}{\cos r} - \frac{2n_2 e\sin^2 r}{\cos r} = 2n_2 e\cos r.\]
    <p>再用 \(\cos r = \sqrt{1 - \sin^2 r} = \sqrt{1 - (n_1/n_2)^2\sin^2 i}\) 消去难以直接测量的膜内折射角 \(r\)，立刻得到完整的几何光程差：</p>
    \[\delta_{\text{geom}} = 2e\sqrt{n_2^2 - n_1^2\sin^2 i}.\]
    <p>初学者最常犯的错误是漏掉膜外补偿段 \(n_1\overline{AD}\)，误把光程差写成 \(2n_2 e/\cos r\)——那样不仅角越斜光程差越大，还会在大倾角时发散。加上 \(\overline{AD}\) 后，因子从 \(1/\cos r\) 变成 \(\cos r\)，越斜的入射光光程差反而越小，这一符号反转决定了一切等倾条纹的分布规律。</p>

    <p><strong>对照右图操作</strong>：右图用蓝色粗线标出<button type="button" class="cb-ref" data-focus="seg-ad">膜外补偿段 AD</button>与<button type="button" class="cb-ref" data-focus="wavefront-cd">等相位面 CD</button>，两枚球体同步从分束点 \(A\) 出发。调节 <label class="cb-slider">入射角 i <input data-param="incidentDeg" type="range" min="0" max="75" step="1" value="38"><output>38°</output></label> 与 <label class="cb-slider">膜厚 e <input data-param="filmThicknessUm" type="range" min="0.10" max="1.00" step="0.02" value="0.40"><output>0.40 μm</output></label>，实时得 <output data-live="oblique">r = 24.2° · δ = 1.094 μm</output></p></div>

    <div class="cb-cue" data-cue="film-halfwave"><h3>3. 半波损失的物理本质：何时加 λ/2，何时抵消？</h3>
    <p>仅有几何光程差还不够。回想力学中的绳波：轻绳连着固定墙（或重绳），脉冲撞到刚性边界反射回来会上下倒相（相位突变 \(\pi\)）；连着自由滑动环反射则不倒相。电磁波在界面反射遵循完全平行的规律。由麦克斯韦方程组边值关系，光波近法向入射到折射率界面时，反射电场振幅比为 \(r_{12} = \frac{n_1 - n_2}{n_1 + n_2}\)。</p>
    <p>当光从<strong>光疏介质射向光密介质</strong>（\(n_1 &lt; n_2\)）时，\(r_{12} &lt; 0\)，负号表示反射波电场反向，相位发生 \(\pi\) 突变，相当于额外增加了 \(\lambda/2\) 的光程——这就是<button type="button" class="cb-term" data-term="halfWaveLoss">半波损失</button>。反之，光从光密射向光疏（\(n_1 &gt; n_2\)）时，\(r_{12} &gt; 0\)，无半波损失。把上下两界面的附加项合并为 \(\delta' \in \{0, \lambda/2\}\)，总光程差为：</p>
    \[\delta = 2e\sqrt{n_2^2 - n_1^2\sin^2 i} + \delta',\qquad n_1\sin i = n_2\sin r.\]
    <p>实际判断只需看三层折射率 \(n_1, n_2, n_3\) 的单调性：</p>
    <p>（1）<strong>单调递增（\(n_1 &lt; n_2 &lt; n_3\)，如空气/增透膜/玻璃）</strong>：上下两面均由光疏射向光密，各自发生一次 \(\pi\) 突变，两束反射光同时倒相，相位差相互抵消，故 \(\delta' = 0\)；<br>
    （2）<strong>单调递减（\(n_1 &gt; n_2 &gt; n_3\)）</strong>：两面均无突变，同样 \(\delta' = 0\)；<br>
    （3）<strong>中间高或中间低（\(n_1 &lt; n_2 &gt; n_3\) 肥皂膜，或 \(n_1 &gt; n_2 &lt; n_3\) 空气隙）</strong>：仅有一侧发生由疏到密的反射，净附加光程差 \(\delta' = \lambda/2\)。</p>

    <p><strong>对照右图切换三层构型</strong>（观察<button type="button" class="cb-ref" data-focus="top-reflect">上表面反射</button>与<button type="button" class="cb-ref" data-focus="bot-reflect">下表面反射</button>倒相）：<span class="cb-choice"><button type="button" data-stack="0">肥皂膜 (1.0/1.33/1.0)</button><button type="button" data-stack="1">MgF₂ 增透膜 (1.0/1.38/1.52)</button><button type="button" data-stack="2">空气劈 (1.52/1.0/1.52)</button></span> <output data-live="stack">净附加 δ' = λ/2</output></p></div>

    <div class="cb-cue" data-cue="film-fringes"><h3>4. 等厚条纹与等倾条纹：两种完全不同的干涉构型</h3>
    <p>总光程差同时依赖厚度 \(e\) 与入射角 \(i\)。实验上常固定其中之一、让另一个变化，得到性质截然不同的两类条纹：</p>
    <p><strong>等厚条纹（\(i\) 恒定，\(e\) 变化）</strong>：用平行光（通常近正入射 \(i\approx 0\)）照明厚度不均匀的劈尖或空气隙。同一条明纹或暗纹对应相等的厚度 \(e\)，即条纹本身就是薄膜厚度的“等高线”。每当厚度改变 \(\Delta e = \lambda/(2n_2\cos r)\)，光程差正好变化一个波长 \(\lambda\)，条纹就移动一级。等厚条纹定域在薄膜表面附近，用肉眼或低倍显微镜直接对焦薄膜表面即可看清。</p>
    <p><strong>等倾条纹（\(e\) 恒定，\(i\) 变化）</strong>：用扩展面光源照明厚度严格均匀的平行平面板。来自扩展光源不同方向的光以不同倾角 \(i\) 入射，所有相同倾角 \(i\) 的平行反射光线在无穷远（或透镜后焦面）汇聚成同一圆环。因为正入射（\(i=0\)）时 \(\cos r = 1\) 最大，环心对应<strong>最高干涉级次</strong>，向外随倾角增大级次递减；又由 \(\Delta(\cos r) \approx -\sin r\,\Delta r\) 可知，外围倾角越大处，极小角度变化就能引起一个波长的光程差改变，因此等倾环呈现<strong>内疏外密</strong>的分布。</p>

    <p><strong>对照右图切换构型</strong>（直视<button type="button" class="cb-ref" data-focus="wedge-fringes">干涉条纹定域面</button>）：<span class="cb-choice"><button type="button" data-fringe="0">等厚劈尖（表面直条纹）</button><button type="button" data-fringe="1">等倾平行板（透镜焦面圆环）</button></span> <output data-live="fringe">等厚模式：i 恒定</output></p></div>

    <div class="cb-cue" data-cue="film-newton"><h3>5. 牛顿环几何推导与右图 3D 逐项导读</h3>
    <p>将曲率半径为 \(R\) 的平凸透镜凸面向下放在平玻璃板上，构成径向对称的空气劈（\(n_2 = 1\)）。在距中心接触点半径 \(r\) 处，由直角三角形勾股定理 \(R^2 = r^2 + (R - e)^2 = r^2 + R^2 - 2Re + e^2\)。由于空气隙厚度极薄（\(e \ll R\)），高阶小量 \(e^2\) 可忽略，于是直接解得空气隙厚度随半径的抛物线规律：</p>
    \[e(r) \approx \frac{r^2}{2R}.\]
    <p>在近正入射（\(i \approx 0\)）下，几何光程差为 \(2e(r) = r^2/R\)。光线在透镜下表面（玻璃→空气）反射无半波损失，在平板上表面（空气→玻璃）反射产生 \(\lambda/2\) 半波损失，总光程差为 \(\delta = \frac{r^2}{R} + \frac{\lambda}{2}\)。令 \(\delta = k\lambda\)（\(k=0,1,2,\dots\)）得暗环条件，令 \(\delta = (k-\tfrac12)\lambda\)（\(k=1,2,\dots\)）得明环条件：</p>
    \[r_k = \sqrt{k R\lambda}\quad(\text{暗环，中心 } k=0 \text{ 为暗斑}),\qquad r_k' = \sqrt{\left(k-\tfrac12\right)R\lambda}\quad(\text{明环}).\]
    <p>两个常用推论值得记住：其一，相邻暗环间距 \(\Delta r_k \approx \frac{\sqrt{R\lambda}}{2\sqrt{k}}\) 随 \(k\) 增大而变窄，因此牛顿环也是内疏外密；其二，若在空气隙中滴入折射率为 \(n\) 的透明液体，光程变为 \(2ne\)，暗环半径缩为 \(\sqrt{kR\lambda/n}\)；若把透镜缓慢垂直向上抬高 \(\Delta h\)，原有环半径处的厚度增大，等效厚度 \(e_0\) 的条纹只能向内收缩去寻找更小的半径，每抬高 \(\lambda/2\) 就会有一条条纹向中心缩没。</p>
    <p class="cb-chips">${STATE_CHIPS}</p>
    <p><strong>对照右图操作指引</strong>：右图展示闭合平凸透镜与平板的 3D 剖切，下方网格线与红黑同心环对应真实的牛顿环分布；红色折线表示入射光与透镜下表面的上反射光，深炭色折线表示穿过<button type="button" class="cb-ref" data-focus="newton-gap">抛物面空气隙 e(r)</button>并在平板上表面发生 \(\pi\) 半波损失的下反射光。点击舞台右上角「<strong>正视</strong>」可平视剖切截面，直接看到抛物面空气隙 \(e(r)\) 与两束反射光的相位错位。拖动下方滑块切换波长或曲率半径时，勾选「显示对照」后会在平板上同步叠出蓝灰色的默认对照环与对照反射波：</p>
    <p>调节 <label class="cb-slider">入射波长 λ <input data-param="filmLambdaNm" type="range" min="400" max="700" step="5" value="550"><output>550 nm</output></label> <label class="cb-slider">曲率半径 R <input data-param="lensR" type="range" min="1.0" max="4.0" step="0.1" value="2.0"><output>2.0 m</output></label> <label class="cb-slider">液隙折射率 n <input data-param="newtonN" type="range" min="1.00" max="1.50" step="0.05" value="1.00"><output>1.00</output></label> <label class="cb-slider">抬高 Δh <input data-param="lensLiftUm" type="range" min="0.00" max="0.85" step="0.05" value="0.00"><output>0.00 μm</output></label>，实时得第一暗环半径 <output data-live="r1">r₁ = 1.049 mm</output></p></div>

    <div class="cb-cue" data-cue="film-ar"><h3>6. 对比算例与易错辨析：MgF₂ 增透膜（Lecture 24 p.6）</h3>
    <aside class="cb-definition"><strong>对比算例 · MgF₂ 增透膜（Lecture 24 p.6）</strong>
    <p>与牛顿环（空气隙、单面半波损失）相反，相机镜头镀 \(\mathrm{MgF_2}\) 增透膜是在空气（\(n_1=1\)）与光学玻璃（\(n_2=1.52\)）之间夹一层折射率 \(n_f=1.38\) 的介质膜。因为 \(n_1 &lt; n_f &lt; n_2\)，上下两界面均有半波损失，净附加项 \(\delta' = 0\)。</p>
    <p>要使正入射反射光相消（\(2n_f d = (m+\tfrac12)\lambda\)），最小厚度取 \(m=0\)：</p>
    \[d_{\min}=\frac{\lambda}{4n_f}\approx \htmlData{sym-state=0}{\text{99.6 nm}}\quad(\lambda=550\,\mathrm{nm}).\]
    <p>人眼对 \(550\,\mathrm{nm}\) 黄绿光最敏感，镜头通常针对绿光相消设计，因此白光照射时红光与蓝紫光仍有少量反射，使镜头表面呈现淡紫红色镀膜光泽。随上方当前波长 \(\lambda\) 联动换算：<output data-live="ar">λ = 550 nm 时 MgF₂ 增透膜厚 99.6 nm</output></p></aside>
    <aside class="cb-warning"><strong>易错辨析 · 做题前必查的两件事</strong>
    <p>1. 切忌把牛顿环的 \(\delta' = \lambda/2\) 与增透膜的 \(\delta' = 0\) 混用：牛顿环中心 \(e=0\) 处是<strong>暗斑</strong>，而若把透镜压在折射率更低的氟化镁晶体（\(n_{\text{lens}} &gt; n_{\text{air}}\) 变成两面不对称或液膜 \(n_{\text{lens}} &gt; n_{\text{film}} &gt; n_{\text{plate}}\)）上，两面同时无突变或同时突变时，中心反而会变成<strong>亮斑</strong>。<br>
    2. 求厚度差 \(\Delta e\) 时，若题干给“倾斜角 \(i\)”，别忘了 \(\sqrt{n_2^2 - n_1^2\sin^2 i}\) 而不是 \(n_2\cos i\)（\(i\) 是空气中的入射角，不是膜内折射角 \(r\)）。</p></aside></div>`,

  single: String.raw`<div class="cb-cue" data-cue="single-huygens"><h3>1. 几何阴影为何会“化开”？——惠更斯-菲涅耳原理与远场条件</h3>
    <p>按几何光学，平行光穿过宽为 \(a\) 的狭缝后，只会在屏上投出一条边缘锐利的亮带。但把缝宽缩到与波长可比拟时，亮带不仅向外弥散，两侧还会出现明暗相间的条纹——这就是衍射。它的物理机制并非什么“新作用力”，而是<button type="button" class="cb-term" data-term="huygensFresnel">惠更斯-菲涅尔原理</button>：狭缝平面上的波阵面不再被视为一根不可分割的光线，而是连续分布着无穷多个同步振动的次波源，远屏上每一点的光强都是缝内全部次波相干叠加的结果。因此，<strong>干涉是有限个分立波源的叠加，衍射是连续分布次波源的自干涉</strong>。</p>
    <p>当接收屏距离狭缝不够远时，从缝上不同点到屏上同一点的射线并不平行，数学上属于较复杂的菲涅尔衍射；而在<button type="button" class="cb-term" data-term="fraunhofer">夫琅禾费衍射</button>条件下（接收屏移至无穷远，或在狭缝后紧贴放置一块<button type="button" class="cb-ref" data-focus="huygens-lens">凸透镜</button>，把接收屏放在透镜焦平面上），所有沿同一衍射角 \(\theta\) 射出的平行次波都会被透镜聚焦到屏上的同一高度 \(y' = f\tan\theta \approx f\sin\theta\)，且透镜本身由于边缘厚薄与光程补偿，不会给平行光束引入额外相位差。观察右图缝内 7 个次波点源的球面波阵面如何越过<button type="button" class="cb-ref" data-focus="shadow-bound">黑色几何阴影边界线</button>向外扩散。</p></div>

    <div class="cb-cue" data-cue="single-zones"><h3>2. 半波带法直觉：为什么 a sinθ = ±kλ 给出的是暗纹？</h3>
    <p>在动用积分之前，先用菲涅尔半波带法建立直觉。设单色光波长为 \(\lambda = 501.5\,\mathrm{nm}\)，垂直入射宽为 \(a\) 的单缝。考察沿衍射角 \(\theta\) 方向射向远屏的一束平行光，缝最上边缘与最下边缘两条边缘次波的光程差为 \(\Delta = a\sin\theta\)。</p>
    <p>当 \(\Delta = k\lambda\)（\(k=1,2,3,\dots\)）时，我们把整条狭缝等分成 \(2k\) 个宽度相同的窄条（半波带）。此时任意相邻两个窄条对应位置（比如第 1 条顶端与第 2 条顶端、第 1 条中点与第 2 条中点）到远屏的光程差都恰好等于 \(\lambda/2\)，相位差为 \(\pi\)，振幅相等而方向相反。于是第 1 条与第 2 条逐点抵消，第 3 条与第 4 条逐点抵消……所有 \(2k\) 个窄条两两成对完全相消，远屏上形成<strong>暗纹</strong>！</p>
    <p>请务必把它和双缝干涉公式区分开：双缝中 \(d\sin\theta = m\lambda\) 是两条分立狭缝同相加强，给出<strong>明纹</strong>；而单缝中 \(a\sin\theta = k\lambda\) 意味狭缝内部刚好能切成偶数个半波带而自我抵消，给出<strong>暗纹</strong>（\(k=0\) 除外，中心 \(\theta=0\) 所有次波同相，是极大明纹）。那如果 \(a\sin\theta = \frac32\lambda\) 呢？狭缝可分成 3 个半波带，前两条互相抵消，还剩 1 条（\(1/3\) 缝宽）未能抵消，于是在暗纹之间出现微弱的次级明纹。</p>

    <p><strong>对照右图切换<button type="button" class="cb-ref" data-focus="halfwave-zones">半波带数</button></strong>：<span class="cb-choice"><button type="button" data-zones="2">2 条带（一级暗纹）</button><button type="button" data-zones="3">3 条带（余 1 条次亮）</button><button type="button" data-zones="4">4 条带（二级暗纹）</button></span> <output data-live="zones">M = 2 · 两两抵消</output></p></div>

    <div class="cb-cue" data-cue="single-integral"><h3>3. 严格复振幅积分推导与次极大定量特征</h3>
    <p>半波带法能精准定出暗纹位置，但要算出任意角度的光强和次极大精确值，必须做复振幅积分。以缝中心为原点建立缝坐标 \(y \in [-a/2, a/2]\)。由几何关系，坐标 \(y\) 处的子波相比缝中心 \(y=0\) 处滞后（或超前）光程 \(y\sin\theta\)，对应相位差 \(\phi(y) = \frac{2\pi}{\lambda}y\sin\theta\)。</p>
    <p>将狭缝分成无穷多微元 \(dy\)，每小段贡献复振幅 \(dE = \frac{E_0}{a}e^{i\phi(y)}\,dy\)，其中 \(E_0\) 为 \(\theta=0\) 时的总合振幅。引入无量纲半相位差 \(\beta\)（即缝边缘相对缝中心的相位差）：</p>
    \[\beta = \frac{\pi \htmlData{sym-param=slitWidthUm}{a}\sin\theta}{\lambda}.\]
    <p>对整个狭缝积分（注意 \(e^{i\beta}-e^{-i\beta} = 2i\sin\beta\)）：</p>
    \[E(\theta) = \frac{E_0}{a}\int_{-a/2}^{a/2} e^{i\frac{2\pi}{\lambda}y\sin\theta}\,dy = \frac{E_0}{a}\left[\frac{e^{i\frac{2\pi}{\lambda}y\sin\theta}}{i\frac{2\pi}{\lambda}\sin\theta}\right]_{-a/2}^{a/2} = E_0\,\frac{e^{i\beta}-e^{-i\beta}}{2i\beta} = E_0\,\frac{\sin\beta}{\beta}.\]
    <p>光强正比于复振幅模的平方 \(|E(\theta)|^2\)，由此得到夫琅禾费单缝衍射光强公式：</p>
    \[I(\theta) = I_{\max}\left(\frac{\sin\beta}{\beta}\right)^2 = I_{\max}\,\mathrm{sinc}^2(\beta).\]
    <p>从这条公式可以直接读出四个关键物理事实：<br>
    （1）<strong>第一暗纹与中央明纹宽度</strong>：当 \(\sin\beta = 0\) 且 \(\beta \neq 0\)，即 \(\beta = \pm k\pi\)（\(a\sin\theta = \pm k\lambda, k=1,2,\dots\)）时光强为零。中央明纹夹在 \(k=-1\) 与 \(k=+1\) 两个暗纹之间，在 \(\sin\theta\) 坐标上的总宽度为 \(\Delta(\sin\theta) = 2\lambda/a\)，是所有其他亮纹宽度的两倍，且集中了超过 90% 的衍射光能量；<br>
    （2）<strong>次极大为什么不在正中点？</strong>对 \(\frac{\sin\beta}{\beta}\) 求导并令导数为零，得到 \(\beta\cos\beta - \sin\beta = 0 \Rightarrow \tan\beta = \beta\)。因为分母 \(\beta\) 单调增大压低了外侧光强，次极大峰位会略微向中心内移：右图蓝线标出的<button type="button" class="cb-ref" data-focus="side-max-143">第一次极大</button>落在 \(\beta_1 \approx 1.430\pi\)（而非 \(1.5\pi\)），第二次极大落在 \(\beta_2 \approx 2.459\pi\)，对应相对光强迅速跌落到 \(I_1/I_{\max} \approx 4.72\%\) 与 \(I_2/I_{\max} \approx 1.65\%\)；<br>
    （3）<strong>缝越窄、条纹反而越宽的“反比佯谬”</strong>：直觉常误以为“缝变窄，光束变细”。恰恰相反，缝宽 \(a\) 缩小时，横向位置不确定度 \(\Delta y = a\) 变小，子波向大角度扩散才能凑出足够的横向波矢分量（\(\Delta y\cdot\Delta k_y \sim 2\pi\)，这正是经典波动中的测不准共轭关系）；<br>
    （4）<strong>亚波长极限</strong>：若缝宽缩至 \(a \le \lambda\)，则 \(|\sin\theta| = \lambda/a \ge 1\) 无实数解，屏上不再有任何暗纹，中央明纹将铺满整个 \(180^\circ\) 前方半空间。</p></div>

    <div class="cb-cue" data-cue="single-phasor"><h3>4. 把复积分立在三维空间：如何读懂右图的相量螺旋？</h3>
    <p>微积分里的 \(\int e^{i\phi(y)}\,dy\) 往往显得抽象。若用 \(s = 2y/a \in [-1, 1]\) 标记狭缝上的归一化位置，则相位随 \(s\) 线性变化：\(\phi(s) = \beta s\)。如果我们把每小段 \(d\mathbf E\) 看作水平面上的小矢量、首尾相接，这些等长小矢量每走一步就偏转相同角度，在水平面内会弯成一段总圆心角为 \(2\beta\) 的圆弧。为了让重叠的圈层彼此不遮挡，右图上方把这段圆弧沿着竖直坐标 \(s \in [-1, 1]\) 向上拉开，形成珊瑚色的<strong>三维相量螺旋</strong> \((\operatorname{Re}E, \operatorname{Im}E, s)\)，并用一条<button type="button" class="cb-ref" data-focus="phasor-chord">黑色直弦</button>直接连接螺旋起点与终点，直观代表合振幅 \(|E|\) 的大小。</p>
    <details class="cb-proof"><summary>展开数值核对：相量圆弧的弦长为什么刚好是 E₀|sinβ/β|？</summary>
    <p>一段总弧长为 \(E_0\)、总圆心角为 \(2\beta\) 的圆弧，其曲率半径为 \(R_c = E_0 / (2\beta)\)。连接首尾两端的直弦长度为 \(2 R_c \sin\beta = 2\frac{E_0}{2\beta}\sin\beta = E_0\frac{\sin\beta}{\beta}\)。当 \(2\beta = 2k\pi\)（即 \(\beta = k\pi\)）时，圆弧正好首尾绕过整整 \(k\) 圈并回到出发点正上方，水平投影弦长严格缩为零！</p></details>
    <p><strong>手把手读图导引</strong>：本节中观察角 \(\sin\theta\) 与时间轴完全解耦，请亲自拖动下方滑块感受相量螺旋的闭合：<br>
    ① 先把观测角调到 <code>0.00</code>：所有小矢量朝向一致，相量螺旋拉成一条竖直直线，黑色合振幅弦达到最大，远屏竖直红色探针恰好停在中央峰顶；<br>
    ② 拖到 <code>0.25</code>（默认值）：相量开始卷曲，弦长缩短；<br>
    ③ 点击上方「<strong>一级暗纹闭合 β=π</strong>」预设（\(\sin\theta \approx 0.358\)）：相量恰好绕满一整圈（\(2\beta = 2\pi\)），起点与终点在水平面上重合，黑色弦在水平方向缩为零，此时远屏红色探针正好落入第一暗纹谷底；<br>
    ④ 继续向右拖到 <code>0.51</code>（\(\beta \approx 1.43\pi\)）：相量多绕出半圈，重新打开一小段弦长，对应第一侧极大微弱亮峰。您也可以直接拖拽三维波面前缘的珊瑚色球体（或调节剖切滑块），横向剖开连续波面观察内部波峰与节线：</p>
    <p>观测角 <label class="cb-slider">sinθ <input data-param="probeSin" type="range" min="-0.95" max="0.95" step="0.01" value="0.25"><output>0.25</output></label> 实时状态：<output data-live="phasor">β = 0.70π · I/I₀ = 0.137</output>　剖切位置 <label class="cb-slider">剖切 x <input data-param="cutX" type="range" min="-1.4" max="2.0" step="0.05" value="1.55"><output>1.55</output></label></p></div>

    <div class="cb-cue" data-cue="single-halving"><h3>5. 概念检查与缝宽减半验证（Lecture 24 p.26）</h3>
    <aside class="cb-predict" data-predict="slit" data-answer="0"><strong>思考题 · Lecture 24 p.26 概念检查</strong>
    <p>将单缝宽度 \(a\) 由 \(1.40\,\mu\mathrm m\) 减半至 \(0.70\,\mu\mathrm m\)（波长 \(\lambda = 501.5\,\mathrm{nm}\) 不变），中央明纹的角宽度 \(\Delta(\sin\theta)=2\lambda/a\) 会如何变化？</p>
    <div class="cb-predict-opts"><button type="button" data-opt="0">加宽（变为 2 倍）</button><button type="button" data-opt="1">变窄（变为一半）</button><button type="button" data-opt="2">保持不变</button></div>
    <div class="cb-predict-feedback" hidden></div></aside>
    <p>由 \(\sin\theta_1 = \lambda/a\) 可算：当 \(a = 1.40\,\mu\mathrm m\) 时，第一暗纹在 \(\sin\theta_1 = 0.358\)，中央角宽为 \(0.716\)；缝宽减半至 \(a = 0.70\,\mu\mathrm m\) 后，第一暗纹外移至 \(\sin\theta_1 = 0.716\)，中央角宽翻倍为 \(1.433\)。调节 <label class="cb-slider">缝宽 a <input data-param="slitWidthUm" type="range" min="0.50" max="2.00" step="0.05" value="1.40"><output>1.40 μm</output></label> 实时核验 <output data-live="slitWidth">Δ(sinθ) = 0.716</output></p></div>`,

  double: String.raw`<div class="cb-cue" data-cue="double-factor"><h3>1. 真实双缝的因式分解：快变干涉项 × 慢变衍射包络</h3>
    <p>理想杨氏双缝把两条缝当成没有宽度的几何点（\(a \to 0\)），因而远屏上所有明纹等高。但真实的光学双缝有有限宽度 \(a\)，两缝中心间距为 \(d\)（中间不透光隔板宽度为 \(d - a\)，故必然要求 \(d &gt; a\)）。在远场夫琅禾费条件下，两缝沿同一角度 \(\theta\) 射出的子波同时经历“单缝内部的自干涉”与“两缝之间的互干涉”。</p>
    <p>严格求解只需把 §24.2 的复振幅积分拆到两条对称狭缝 \([-d/2-a/2,\, -d/2+a/2]\) 与 \([d/2-a/2,\, d/2+a/2]\) 上。利用积分的平移性质，右缝与左缝的积分结果各自只比位于原点的单缝多出相位因子 \(e^{i\gamma}\) 与 \(e^{-i\gamma}\)，其中 \(\gamma = \frac{\pi d\sin\theta}{\lambda} = \frac{d}{a}\beta\) 为半中心距相位差。两缝复振幅相加：</p>
    \[E_{\text{double}}(\theta) = E_{\text{single}}(\theta)\left(e^{i\gamma} + e^{-i\gamma}\right) = 2E_0\cos\gamma\cdot\frac{\sin\beta}{\beta}.\]
    <p>取模平方并归一化（总中心峰值强度为单缝时的 4 倍），就得到结构极为优美的乘积公式：</p>
    \[\frac{I}{I_{\max}} = \cos^2\!\left(\frac{\pi d\sin\theta}{\lambda}\right)\left[\frac{\sin\beta}{\beta}\right]^2 = \cos^2\gamma\cdot\mathrm{sinc}^2(\beta).\]
    <p>理解这条公式的关键是<strong>快慢尺度分离</strong>：由于 \(d &gt; a\)，因子 \(\gamma = (d/a)\beta\) 随 \(\sin\theta\) 变化的速度比 \(\beta\) 快了 \(d/a\) 倍。于是高频振荡的 \(\cos^2\gamma\)（右图蓝色参考细纹）决定每条窄干涉明纹的位置，而低频缓变的 <button type="button" class="cb-ref" data-focus="single-envelope">单缝衍射包络</button> \(\mathrm{sinc}^2(\beta)\)（深炭色轮廓）就像一只无形的手，把所有干涉条纹的峰值统一压在下面。</p></div>

    <div class="cb-cue" data-cue="double-missing"><h3>2. 缺级规律与三种关键边界情形</h3>
    <p>当某条应当出现干涉明纹的角度 \(\theta\)，恰好也是单缝衍射的暗纹方向时，两项相乘的结果为 \(1 \times 0 = 0\)——这条干涉明纹虽然满足两缝同相加强，但每条缝自己内部的次波已经先抵消光了，因此在屏上神秘消失！这就是<button type="button" class="cb-term" data-term="missingOrder">缺级现象</button>。联立干涉极大条件 \(d\sin\theta = m\lambda\) 与单缝极小条件 \(a\sin\theta = k\lambda\)，两式相除消去 \(\sin\theta\) 与 \(\lambda\)，立刻得到极简判据：</p>
    \[\frac{m}{k} = \htmlData{sym-param=slitRatio}{\frac{d}{a}} \implies m = k\frac{d}{a}\quad(k = \pm 1, \pm 2, \dots).\]
    <p>做题与读图时要特别警惕三种情形：<br>
    （1）<strong>整数比 \(d/a = N\)</strong>：每逢 \(m = \pm N, \pm 2N, \dots\) 严格缺级。单缝中央亮斑（\(|\sin\theta| &lt; \lambda/a\)）内部共包含 \(m = 0, \pm 1, \dots, \pm(N-1)\) 共 \(2N-1\) 条可见干涉明纹；<br>
    （2）<strong>非整数有理比（如 \(d/a = 3.5 = 7/2\)）</strong>：当 \(k=1\) 时 \(m=3.5\) 不是整数，因此第一暗纹处<strong>不会发生严格缺级</strong>（仅导致附近的 \(m=3\) 和 \(m=4\) 亮纹大幅变暗）；直到 \(k=2\) 时 \(m = 2 \times 3.5 = \pm 7\) 才恢复整数，第一次出现严格缺级；<br>
    （3）<strong>物理视野截止（\(|\sin\theta| \le 1\)）</strong>：正弦函数绝对值不可能超过 1，因此真实空间中可能出现的最高干涉级次受限于 \(|m| \le \lfloor d/\lambda \rfloor\)（右图远屏两侧<button type="button" class="cb-ref" data-focus="horizon-cutoff">珊瑚色立柱</button>即标出 \(\sin\theta = \pm 1\) 的物理视野极限）。凡是超过截止级次的理论级数（即使在 \(d/a\) 倍数表里）都不存在，所以统计总可见明纹数时必须同时知道 \(d\) 与 \(\lambda\)，绝不能只靠 \(d/a\)。</p>

    <p><strong>对照右图对比三种情形</strong>：<span class="cb-choice"><button type="button" data-ratio-preset="4">整数比 d/a=4</button><button type="button" data-ratio-preset="3.5">非整数 d/a=3.5</button><button type="button" data-ratio-preset="6">默认 d/a=6</button></span></p></div>

    <div class="cb-cue" data-cue="double-q3"><h3>3. 作业完整逐步骤演算：Assignment 09 Q3（d/a = 4）</h3>
    <aside class="cb-warning"><strong>作业核验 · Assignment 09 Q3（完整四步解析）</strong>
    <p>已知入射波长 \(\lambda = ${LAMBDA_Q3_NM}\,\mathrm{nm} = 0.5015\,\mu\mathrm m\)，单缝宽 \(a = 0.700\,\mu\mathrm m\)，双缝中心距 \(d = 2.80\,\mu\mathrm m\)，求屏上总计可见的干涉明纹数及最外侧可见明纹的相对光强。</p>
    <p><strong>第一步 · 求缝距比</strong>：\(d/a = 2.80 / 0.700 = 4\)，故缺级条件为 \(m = 4k = \pm 4, \pm 8, \dots\)。<br>
    <strong>第二步 · 求视野截止级次</strong>：由 \(|\sin\theta| = |m|\lambda/d \le 1\)，得 \(|m| \le \lfloor d/\lambda \rfloor = \lfloor 2.80 / 0.5015 \rfloor = \lfloor 5.583 \rfloor = ${Q3.mMax}\)。考虑正负对称与中央 \(m=0\)，候选干涉明纹共有 \(2\times 5 + 1 = 11\) 条（\(m=0,\pm 1,\dots,\pm 5\)）。<br>
    <strong>第三步 · 扣除视野内的缺级</strong>：在 \(|m| \le 5\) 范围内，只有 <button type="button" class="cb-ref" data-focus="q3-missing-4">m = ±${Q3.missing[0]}</button> 满足 \(m=4k\)（\(\pm 8\) 已在视野外），因此最终可见明纹总数为 \(11 - 2 = ${Q3.visibleCount}\) 条（其中中央衍射包络内含 \(m=0,\pm 1,\pm 2,\pm 3\) 共 7 条，两侧一级衍射旁瓣内各含 1 条 \(m=\pm 5\)）。<br>
    <strong>第四步 · 计算最外侧 \(m=\pm ${Q3.lastVisibleOrder}\) 级光强</strong>：任意干涉主极大处 \(\cos^2\gamma = 1\)，只需代入单缝包络！直接利用通式 \(\beta_m = \frac{\pi a\sin\theta_m}{\lambda} = \frac{m\pi}{d/a}\)，代入 \(m=5, d/a=4\) 得 \(\beta_5 = \frac{5\pi}{4}\)，于是：</p>
    \[\frac{I_5}{I_{\max}} = \left(\frac{\sin(5\pi/4)}{5\pi/4}\right)^2 = \frac{(\sqrt{2}/2)^2}{25\pi^2/16} = \frac{8}{25\pi^2} \approx ${q3LastVisibleIntensity().toFixed(4)}.\]</aside></div>

    <div class="cb-cue" data-cue="double-summary"><h3>4. 对照右图实操与四模块定量汇总</h3>
    <p><strong>手把手读图导引</strong>：右图采用低底座与透空边框，让远屏曲线完全正面可见。珊瑚色折线是实测双缝调制光强，深炭色轮廓是当前缝宽 \(a\) 对应的单缝衍射包络。请点击上方「<strong>作业 Q3 (d/a=4)</strong>」预设，可在屏上直接数出中央包络内的 7 条峰、标记在准确角位置的「缺级 m=±4」圆标，以及外侧微弱但清晰存在的 \(m=\pm 5\)（\(0.0324\)）旁瓣峰！随后拖动下方 \(d/a\) 滑块对比：你会发现<strong>深炭色单缝包络纹丝不动，只有珊瑚色干涉细纹在包络底下滑进滑出</strong>。</p>
    <p>调节 <label class="cb-slider">缝距比 d/a <input data-param="slitRatio" type="range" min="2.5" max="8.0" step="0.1" value="6.0"><output>6.0</output></label> 实时状态：<output data-live="double">截止 m ≤ 16 · 缺级 ±6 · 可见 29 条</output></p>
    ${TABLE_HTML}</div>`,

  polar: String.raw`<div class="cb-cue" data-cue="polar-transverse"><h3>1. 为什么声波没有偏振而光波有？——麦克斯韦三维横波约束</h3>
    <p>空气中的声波是纵波，介质质点沿着传播方向前后压缩振动，围绕传播方向旋转一周处处完全对称，因此不存在“哪个横向方向振动更强”的问题。光波则完全不同：由真空或各向同性介质中的麦克斯韦方程组可导出平面电磁波的三大刚性约束——电场 \(\mathbf E\) 与传播方向 \(\mathbf k\) 垂直，磁场 \(\mathbf B\) 与 \(\mathbf k\) 垂直，且两者彼此正交并同相位振荡：</p>
    \[\mathbf E \perp \mathbf k,\qquad \mathbf B \perp \mathbf k,\qquad \mathbf E \perp \mathbf B,\qquad \mathbf E \times \mathbf B \parallel \mathbf k,\qquad E = cB.\]
    <p>由于使底片感光和驱动视觉细胞电子跃迁的作用主要是电场力 \(q\mathbf E\)（非相对论电子受磁场力 \(q\mathbf v\times\mathbf B\) 远小于电场力），光学中习惯把电场 \(\mathbf E\) 称为<strong>光矢量</strong>。一旦在三维空间中固定了传播轴 \(\mathbf k\)，光矢量 \(\mathbf E\) 仍可以在垂直于 \(\mathbf k\) 的平面内选择任意方位，这种对传播轴不再旋转对称的特性就是<strong>偏振</strong>。观察右图后轨的<button type="button" class="cb-ref" data-focus="sound-longitudinal">声波纵振球列</button>与前轨的<button type="button" class="cb-ref" data-focus="em-transverse">光波横波 E ⊥ B ⊥ k</button> 立体对比。</p></div>

    <div class="cb-cue" data-cue="polar-natural"><h3>2. 自然光的物理图像、1/2 衰减与马吕斯定律</h3>
    <p>常见教材插图容易造成一个误解，让人以为“自然光是一条自己转来转去的单根波”。实际上，<button type="button" class="cb-term" data-term="unpolarized">自然光</button>是由光源中亿万个互不相干的原子在各自独立方位上辐射出的横波混合而成——在任意垂直于 \(\mathbf k\) 的截面内，所有方位角 \(\alpha \in [0, 2\pi)\) 上的电矢量（及其正交的磁矢量）同时以相等概率出现。右图 \(P_1\) 左侧特意绘制了<button type="button" class="cb-ref" data-focus="natural-rosette">0° 至 150° 六组互不相干的波列</button>来还原这一真实图景。</p>
    <p>当自然光通过第一片竖直起偏器 \(P_1\) 时，每一束方位角为 \(\alpha\) 的波列只有竖直投影 \(E_\alpha \cos\alpha\) 能通过，能量正比于振幅平方，即透射光强为 \(I_\alpha \cos^2\alpha\)。对所有随机方位角取平均，由 \(\langle\cos^2\alpha\rangle = \frac{1}{2\pi}\int_0^{2\pi}\cos^2\alpha\,d\alpha = \frac{1}{2}\)，得到经典结论：<strong>自然光通过理想偏振片后光强严格减半</strong>（\(I_1 = I_0/2\)），且出射光变为沿着 \(P_1\) 透振轴的线偏振光。</p>
    <p>此后，若将一束光强为 \(I_{\text{in}}\) 的线偏振光再射向透振轴夹角为 \(\theta\) 的检偏器，光矢量按矢量投影变为 \(E_{\text{out}} = E_{\text{in}}\cos\theta\)，取平方立刻得到<button type="button" class="cb-term" data-term="malus">马吕斯定律</button>：</p>
    \[I_{\text{out}} = I_{\text{in}}\cos^2\theta.\]</div>

    <div class="cb-cue" data-cue="polar-three"><h3>3. 反直觉核心：为什么加一片“挡光”偏振片反而变亮？（Lecture 24 p.40 / Q4）</h3>
    <p>如果把偏振片脑补成“越加越堵的栅栏筛子”，两片正交偏振片（\(P_1 \perp P_3\)）本已完全挡死光线，在中间再塞一片 <button type="button" class="cb-ref" data-focus="p2-projector">P₂ 偏振片</button> 似乎只会更黑。可实验恰恰相反：原本全黑的视场竟然重新亮了起来！原因在于偏振片不是机械筛子，而是<strong>三维矢量投影器</strong>——它不仅衰减振幅，还会把通过后的光矢量方向<strong>重置</strong>为自身的新透振轴。</p>
    <p>让我们沿着 \(P_1(0^\circ) \to P_2(\phi) \to P_3(90^\circ)\) 逐段追踪三维矢量：<br>
    （1）<strong>穿过 \(P_1(0^\circ)\)</strong>：自然光变为纯竖直线偏振光，\(\mathbf E_1 = \frac{E_0}{\sqrt{2}}\,\hat{\mathbf y}\)，光强 \(I_1 = I_0/2\)。此时水平 \(\hat{\mathbf z}\) 分量严格为零，若直接遇到水平的 \(P_3(90^\circ)\)，投影为零，完全消光；<br>
    （2）<strong>穿过中间 \(P_2(\phi)\)</strong>：\(P_2\) 的透振轴单位矢量为 \(\hat{\mathbf u}_2 = \cos\phi\,\hat{\mathbf y} + \sin\phi\,\hat{\mathbf z}\)。将 \(\mathbf E_1\) 投影到 \(\hat{\mathbf u}_2\) 上，出射振幅为 \(E_2 = E_1\cos\phi\)，但<strong>方向已被旋转到 \(\phi\) 方向</strong>：\(\mathbf E_2 = E_1\cos\phi\,(\cos\phi\,\hat{\mathbf y} + \sin\phi\,\hat{\mathbf z})\)，它重新获得了非零的水平分量；<br>
    （3）<strong>穿过 \(P_3(90^\circ)\)</strong>：\(\hat{\mathbf u}_2\) 与水平轴 \(\hat{\mathbf z}\) 的夹角为 \(90^\circ - \phi\)，因此再次投影得到水平出射振幅 \(E_3 = E_2\cos(90^\circ - \phi) = E_1\cos\phi\sin\phi = \frac{E_0}{\sqrt{8}}\sin(2\phi)\)。平方即得最终透射光强：</p>
    \[I_3 = \frac{I_0}{2}\cos^2\htmlData{sym-param=midAngle}{\phi}\,\sin^2\htmlData{sym-param=midAngle}{\phi} = \frac{I_0}{8}\sin^2(2\htmlData{sym-param=midAngle}{\phi}).\]
    <p>代入几个关键角即可掌握全貌：\(\phi = 0^\circ\) 或 \(90^\circ\) 时 \(P_2\) 与其中一片平行、另一片仍正交，\(I_3 = 0\)；\(\phi = 30^\circ\) 时 \(I_3 = \frac{1}{8}\sin^2 60^\circ\,I_0 = \frac{3}{32}I_0 \approx 0.0938\,I_0\)；而当 \(\phi = 45^\circ\) 时 \(\sin(2\phi)=1\) 达到最大复明峰值，透射光强为 \(I_3 = I_0/8 = 0.125\,I_0\)。</p>
    <aside class="cb-predict" data-predict="polar" data-answer="1"><strong>思考题 · Lecture 24 p.40 / Q4</strong>
    <p>两片正交偏振片（\(P_1\perp P_3\)）本应完全消光。若在中间插入一片 \(45^\circ\) 偏振片 \(P_2\)，最终透射光强 \(I_3/I_0\) 是多少？</p>
    <div class="cb-predict-opts"><button type="button" data-opt="0">0（依然完全消光）</button><button type="button" data-opt="1">1/8 = 0.125</button><button type="button" data-opt="2">1/4 = 0.250</button></div>
    <div class="cb-predict-feedback" hidden></div></aside></div>

    <div class="cb-cue" data-cue="polar-ncascade"><h3>4. 进阶思考：如果中间插入 N 片小步转角偏振片呢？</h3>
    <aside class="cb-definition"><strong>拓展 · 连续小角偏振旋转与无损导引</strong>
    <p>既然 1 片 \(45^\circ\) 偏振片能把原本 0% 的透射率救回 \(25\% I_1\)（即 \(I_0/8\)），如果在正交的 \(P_1\) 与 \(P_3\) 之间均匀插入 \(N\) 片偏振片，每片只转一个小角度 \(\Delta\theta = \frac{\pi}{2(N+1)}\)，连续应用 \(N+1\) 次马吕斯定律，总透射光强为：</p>
    \[I_N = \frac{I_0}{2}\left[\cos^2\!\left(\frac{\pi}{2(N+1)}\right)\right]^{N+1}.\]
    <p>当 \(N=1\) 时为 \(0.25\,I_1\)；\(N=2\)（每步 \(30^\circ\)）升至 \(0.422\,I_1\)；\(N=10\) 时高达 \(0.795\,I_1\)；当 \(N\to\infty\) 时，因为 \(\cos^2(\Delta\theta) \approx 1 - \Delta\theta^2\) 的二阶衰减远远慢于步数 \(N\) 的线性增长，透射率趋近于 \(100\%\,I_1\)！这意味着只要每一步旋转足够平缓，就能几乎无损耗地把光矢量扭转 \(90^\circ\)——这在单光子层面正对应量子力学中的“量子芝诺效应”。</p>
    <p><strong>对照右图调节<button type="button" class="cb-ref" data-focus="ncascade-helix">级联螺旋片数</button></strong>：<label class="cb-slider">中间偏振片数 N <input data-param="polarCount" type="range" min="1" max="12" step="1" value="6"><output>6 片</output></label>，实时得 <output data-live="ncascade">每步 12.9° · 70.1% I₁ (Iₙ/I₀ = 0.3506)</output></p></aside></div>

    <div class="cb-cue" data-cue="polar-lab"><h3>5. 对照右图 3D 实操与级联流程核验</h3>
    <p><strong>手把手读图导引</strong>：请在右图用鼠标拖转视角（或点击「正视」「俯视」），确认任意段上的珊瑚色电场 \(\mathbf E\) 与深炭色磁场 \(\mathbf B\) 始终相互垂直且符合右手螺旋 \(\mathbf E\times\mathbf B\parallel\mathbf k\)。点击「<strong>正交消光 φ=0°</strong>」预设，可以看到 \(P_3\) 右侧波形完全压平为零；随后直接用鼠标在 3D 舞台中拖拽中间 \(P_2\) 环上的珊瑚球从 \(0^\circ\) 旋至 \(45^\circ\)（或点击上方思考题「在右图验证」），亲眼看着右侧水平方向重新“长”出振幅为 \(E_1/2\)、强度为 \(I_0/8\) 的横波：</p>
    <p>调节 <label class="cb-slider">P₂ 转角 φ <input data-param="midAngle" type="range" min="0" max="90" step="1" value="45"><output>45°</output></label> 实时输出 <output data-live="polar">I₃/I₀ = 0.1250</output></p>
    <div class="cb-algo" aria-label="三片偏振片透射级联过程">
      <div class="cb-algo-title">级联透射流程（与右图相位同步高亮）</div>
      <div class="cb-algo-line" data-algo-phase="0">自然光多方位入射：0° / 60° / 120° 等概率横波沿 k 轴射向 P₁</div>
      <div class="cb-algo-line" data-algo-phase="1">P₁ 竖直起偏：仅保留竖直分量 E₁ = E₀/√2，B₁ 沿水平轴</div>
      <div class="cb-algo-line" data-algo-phase="2">P₂ 偏转投影：按转角 φ 投影出 E₂ = E₁ cosφ，旋转偏振面</div>
      <div class="cb-algo-line" data-algo-phase="3">P₃ 水平复明：向水平轴二次投影得 E₃ = E₁ cosφ sinφ，I₃ = (I₀/8)sin²(2φ)</div>
    </div>
    <details class="cb-proof"><summary>展开证明：为什么 φ = 45° 时透射光强恰好为 I₀/8？</summary>
    <p>设 \(P_1\) 透出竖直振幅 \(E_1=E_0/\sqrt{2}\)。经 \(P_2(\phi)\) 投影后振幅为 \(E_2=E_1\cos\phi\)，方向沿 \((\cos\phi\,\hat y+\sin\phi\,\hat z)\)。再经水平 \(P_3(90^\circ)\) 取 \(\hat z\) 分量得 \(E_3=E_2\sin\phi=\frac{E_0}{\sqrt{8}}\sin(2\phi)\)，平方即得 \(I_3=\frac{I_0}{8}\sin^2(2\phi)\)。</p></details></div>`,
};
