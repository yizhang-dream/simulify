import { mountBeatDirector, ramp } from '../kit/beat-director.js';
import { createProbabilityScene } from './stage.js';
import { exponential, initial, repairMean, deviceSurvival, repairConditional } from './model.js';

const math = tex => `<span data-tex="${tex}"></span>`;
const term = (id, tex, { main = false, block = false } = {}) =>
  `<button type="button" data-beat="${id}" data-tex="${tex}"${main ? ` id="formula-${id}"` : ''}${block ? ' class="bd-equation"' : ''}></button>`;
const step = (id, prose) => `<div class="bd-step" data-bd-anchor="${id}">${prose}</div>`;
const p = prose => `<p>${prose}</p>`;
const pose = (target, theta, phi, zoom) => ({ target, theta, phi, zoom, radius: 12 });
const four = value => value.toFixed(4);

const chapters = String.raw`
<section aria-labelledby="device-heading">
  <h2 id="device-heading"><span>§10.1</span> 串联系统的剩余寿命</h2>
  <h3 lang="en">Original Problem</h3>
  <blockquote lang="en"><p>Two components have independent exponential lifetimes with means 40 and 60 hours. A device needs both components to function. Given that the device is still functioning after 20 hours, find the probability that it functions for at least another 15 hours.</p></blockquote>
  <h3>中文翻译</h3>
  <p>两个元件的寿命相互独立，分别服从均值为 40 小时和 60 小时的指数分布。设备只有在两个元件都正常工作时才能运行。已知设备工作了 20 小时后仍正常，求它至少还能工作 15 小时的概率。</p>
  <h3>中文讲解</h3>
  ${step('q1-race', p(`设两个元件的寿命为 ${math('T_1,T_2')}，设备寿命为 ${term('q1-race', String.raw`T=\min(T_1,T_2)`)}。设备活过 ${math('t')} 等价于两个元件都活过 ${math('t')}；独立性使联合生存概率成为两条生存曲线之积。因此失效率相加，${math(String.raw`\frac1{40}+\frac1{60}=\frac1{24}`)}。`) +
    term('q1-race', String.raw`\begin{gathered}\Pr(T>t)=\Pr(T_1>t)\Pr(T_2>t)\\=e^{-t/40}e^{-t/60}=e^{-t/24}.
    \end{gathered}`, { main: true, block: true }))}
  ${step('q1-cut', p(`把 ${term('q1-cut', String.raw`\text{Given }T>20`, { main: true })} 画成一刀。刀左侧样本被排除，刀右侧以 20 小时为新原点，并除以 ${math(String.raw`\bar F_T(20)`)} 使起点回到 1。`) +
    term('q1-cut', String.raw`\frac{\bar F_T(20+x)}{\bar F_T(20)}=\frac{e^{-(20+x)/24}}{e^{-20/24}}=e^{-x/24}`, { block: true }) + p('平移并归一化之后，剩余寿命曲线与从零开始的指数曲线重合。这就是无记忆性。'))}
  ${step('q1-tail', p(`总寿命门槛是 ${term('q1-tail', String.raw`35=20+15`)} 小时。条件化后的横轴从 0 开始，取 ${math(String.raw`\text{额外 }15\text{ 小时}`)} 处及右侧的尾部。连续型寿命在单点的概率为零，严格与非严格不等号给出同一值。`) +
    term('q1-tail', String.raw`\begin{gathered}\Pr(T\ge35\mid T>20)\\=e^{-15/24}\approx 0.5353.
    \end{gathered}`, { main: true, block: true }))}
  <h3 lang="en">English Solution</h3>
  <div lang="en">
    <p>The device fails at the first component failure. For ${math(String.raw`t\ge0`)}, ${term('q1-race', String.raw`\bar F_T(t)=e^{-t(1/40+1/60)}`)} by independence, so ${math(String.raw`T\sim\operatorname{Exp}(1/24)`)} in hours.</p>
    <p>Since survival to 35 hours implies survival to 20, divide the former probability by the latter. ${term('q1-cut', String.raw`e^{-35/24}/e^{-20/24}`)} simplifies to ${term('q1-tail', String.raw`e^{-5/8}\approx 0.5353`)}. Equivalently, apply exponential memorylessness at hour 20.</p>
  </div>
</section>
<section aria-labelledby="repair-heading">
  <h2 id="repair-heading"><span>§10.3</span> 三阶段维修的剩余时间</h2>
  <h3 lang="en">Original Problem</h3>
  <blockquote lang="en"><p>A repair requires three successive stages. Their durations are independent exponential random variables, each with mean 10 minutes. Given that the repair is unfinished after 20 minutes, find the probability that it needs more than 20 additional minutes.</p></blockquote>
  <h3>中文翻译</h3>
  <p>一次维修需要依次完成三个阶段。各阶段用时相互独立，都服从均值为 10 分钟的指数分布。已知 20 分钟后维修仍未结束，求它还需要超过 20 分钟的概率。</p>
  <h3>中文讲解</h3>
  ${step('q3-stages', p(`维修在第三次阶段完成时结束，所以 ${term('q3-stages', String.raw`S=X_1+X_2+X_3\sim\operatorname{Erlang}(3,1/10)`, { main: true, block: true })} 三个用时可看成强度为 ${math('1/10')} 的泊松过程的前三段到达间隔。${math('N(t)')} 是截至 ${math('t')} 时的完成次数，${math(String.raw`S>t\iff N(t)\le2`)}。`) +
    term('q3-stages', String.raw`\bar F_S(t)=e^{-t/10}\bigl(1+t/10+t^2/200\bigr)`, { block: true }) + p('括号里的三项分别来自完成 0、1、2 个阶段的概率。舞台把三项乘上共有的指数因子后逐层叠加。'))}
  ${step('q3-posterior', p(`条件 ${term('q3-posterior', String.raw`\text{Given }S>20`, { main: true })} 只排除已完成维修的情况。此时 ${math('N(20)')} 的泊松均值为 2；保留下来的三项质量是 ${math(String.raw`e^{-2}(1,2,2)`)}，和为 ${math('5e^{-2}')}。`) +
    `<table class="bd-table"><thead><tr><th scope="col">已完成</th><th scope="col">剩余阶段</th><th scope="col">条件权重</th></tr></thead><tbody>
      <tr><th scope="row">0</th><td>3</td><td>${term('q3-posterior', String.raw`1/5=20\text{\%}`)}</td></tr>
      <tr><th scope="row">1</th><td>2</td><td>${term('q3-posterior', String.raw`2/5=40\text{\%}`)}</td></tr>
      <tr><th scope="row">2</th><td>1</td><td>${term('q3-posterior', String.raw`2/5=40\text{\%}`)}</td></tr></tbody></table>` + p('当前阶段的剩余用时有无记忆性，但所处阶段未知。维修余时是三种 Erlang 分布的混合。'))}
  ${step('q3-compare', p(`还需超过 20 分钟等价于 ${term('q3-compare', String.raw`S>40`)}。分母是所有在第 20 分钟仍未结束的样本，分子是其中超过第 40 分钟的尾部。`) +
    term('q3-compare', String.raw`\begin{gathered}\frac{\bar F_S(40)}{\bar F_S(20)}=\frac{13e^{-4}}{5e^{-2}}\\=\frac{13}{5}e^{-2}\approx0.3519.
    \end{gathered}`, { main: true, block: true }) + p(`如果错误地假设只剩一个阶段，会得到 ${term('q3-compare', String.raw`e^{-2}\approx 0.1353`)}。虚线显示这一假设的生存曲线，两块底座对照 20 至 40 分钟内完成的比例与 40 分钟后仍未完成的比例。`))}
  <h3 lang="en">English Solution</h3>
  <div lang="en">
    <p>The time to the third event in a Poisson process has the Erlang distribution with shape 3 and rate ${math('1/10')}. The survival function is ${term('q3-stages', String.raw`\bar F_S(t)=\Pr[N(t)\le2]`)}. Summing the first three Poisson masses gives ${math(String.raw`e^{-t/10}(1+t/10+(t/10)^2/2)`)}.</p>
    <p>At 20 minutes, conditioning on ${term('q3-posterior', String.raw`N(20)\le2`)} yields weights ${math(String.raw`(1,2,2)/5`)} on three, two and one remaining stages. The event ${math('S>40')} is nested inside ${math('S>20')}, so the desired probability is ${term('q3-compare', String.raw`(13/5)e^{-2}\approx0.3519`)}. The single-stage comparison ${math(String.raw`e^{-2}\approx0.1353`)} assumes that two stages are already finished.</p>
  </div>
</section>`;

function buildBeats() {
  const beat = (id, section, definition) => ({ id, section, formulaSelector: `#formula-${id}`, dimOthers: .18,
    holdAt: null, counterfactual: null, ...definition });
  return [
    beat('q1-race', '§10.1', {
      label: '两条寿命曲线相乘', duration: 2.6, focusGroup: ['race', 'series'],
      cameraPose: pose([-.14, 1.03, 0], .40, 1.04, 1.02),
      direct: u => ({ mode: 'race', reveal: ramp(u, .04, .65), convergence: ramp(u, .23, .81),
        combine: ramp(u, .49, .96), result: u > .7 ? '合成失效率 1/24 h⁻¹' : '' }),
    }),
    beat('q1-cut', '§10.1', {
      label: '切去 20 小时，再归一化', duration: 3.3, focusGroup: ['cut', 'ghost'],
      cameraPose: pose([-.67, 1.21, .10], .25, 1.10, 1.24),
      holdAt: { u: .80, pos: [-1.7, 2.35, .3], text: '对齐：条件尾部 = 原始生存曲线', seconds: .75 },
      counterfactual: 'origin',
      direct: u => ({ mode: 'cut', cut: ramp(u, 0, .34), remove: ramp(u, .25, .48),
        shift: ramp(u, .44, .70), scale: ramp(u, .55, .80),
        ghostLabel: u > .35 ? 'Ghost · 原始生存曲线' : null,
        result: u >= .80 ? '平移 + 归一化 → 无记忆性' : '' }),
    }),
    beat('q1-tail', '§10.1', {
      label: '扫到第 35 小时，只取右尾', duration: 2.8, focusGroup: ['tail', 'ghost'],
      cameraPose: pose([-.45, .98, .08], .54, 1.08, 1.17),
      holdAt: { u: .78, pos: frame => [frame.markerX, 2.16, .28], text: '从第 20 小时起算的右尾' },
      direct: (u, state, prev, frame) => ({ mode: 'tail', sweep: ramp(u, .02, .78),
        extra: state.extraHours, old: prev?.extraHours, changing: Boolean(frame.transition),
        get markerX() { return -3.65 + .116 * this.extra * this.sweep; },
        ghostLabel: prev ? `Ghost · 原 Δt ${prev.extraHours.toFixed(1)} h` : null,
        result: `Δt ${state.extraHours.toFixed(1)} h · ${four(deviceSurvival(state.extraHours))}` }),
    }),
    beat('q3-stages', '§10.3', {
      label: '三项展开成三层', duration: 2.8, focusGroup: ['layers'],
      cameraPose: pose([.03, 1.06, .05], .46, .96, 1.00),
      direct: u => ({ mode: 'layers', unfolds: [ramp(u, 0, .41), ramp(u, .19, .64), ramp(u, .42, .88)],
        result: u > .7 ? '完成 0、1、2 次 ⇒ 尚未修完' : '' }),
    }),
    beat('q3-posterior', '§10.3', {
      label: '切面保留三种阶段', duration: 3.1, focusGroup: ['posterior'],
      cameraPose: pose([-.10, 1.25, .30], .27, 1.10, 1.21),
      holdAt: { u: .77, pos: [-.5, 2.93, .65], text: '阶段未知：20% / 40% / 40%', seconds: .8 },
      direct: u => ({ mode: 'posterior', cut: ramp(u, 0, .42), isolate: ramp(u, .35, .77),
        result: u >= .77 ? '剩 3／2／1 阶段的权重' : '' }),
    }),
    beat('q3-compare', '§10.3', {
      label: '叠上单阶段 Ghost，对照右尾', duration: 3, focusGroup: ['compare', 'ghost'],
      cameraPose: pose([-.08, 1.05, .33], .49, .99, 1.03),
      holdAt: { u: .78, pos: frame => [frame.markerX, 2.23, .30], text: '切面右侧：仍未完成的样本' },
      counterfactual: state => exponential(state.extraMinutes, repairMean),
      direct: (u, state, prev, frame) => ({ mode: 'compare', sweep: ramp(u, .05, .78),
        extra: state.extraMinutes, old: prev?.extraMinutes, changing: Boolean(frame.transition),
        get markerX() { return -3.65 + .116 * this.extra * this.sweep; },
        baseline: frame.counterfactual,
        ghostLabel: prev ? 'Ghost · 单阶段 / 原 Δs' : 'Ghost · 单阶段',
        result: `${four(repairConditional(state.extraMinutes))} 对比 ${four(frame.counterfactual)}` }),
    }),
  ];
}

export function mountBook(root) {
  root.querySelector('#chapters').innerHTML = chapters;
  return mountBeatDirector(root, {
    beats: buildBeats(),
    initialProgress: 1, transitionMs: 650,
    params: [
      { key: 'extraHours', value: initial.extraHours, beats: ['q1-tail'], format: value => `${value} h` },
      { key: 'extraMinutes', value: initial.extraMinutes, beats: ['q3-compare'], format: value => `${value} min` },
    ],
    stageOptions: { spanMin: 5.65, spanAspect: 9.65, gridSize: 14, gridDivisions: 28, gridY: -.45 },
    labels: { play: '播放', pause: '暂停', reverse: '倒放', theme: '切换深色主题',
      timeline: '连续时间轴', previous: '上一节拍', next: '下一节拍' },
    createScene: createProbabilityScene,
  });
}
