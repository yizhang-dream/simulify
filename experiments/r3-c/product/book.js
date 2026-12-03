import { mountDimensifyBook } from '../../r2-unified/kit/dimensify-4d.js';
import { conditionalTail, requestedDelta, sweepElapsed } from './model.js';
import { buildRepairStage } from './stage.js';

const tex = String.raw;
const lessons = {
  series: ['三个工序依次完成', '串联', tex`T=X_1+X_2+X_3`],
  exponential: ['单阶段的指数等待', '单阶段', tex`P(X_i>t)=e^{-t/10}`],
  count: ['第三次完工与计数', '计数', tex`\{T>t\}=\{N(t)\le 2\}`],
  erlang: ['三项和与积分复核', '生存函数', tex`S(t)=e^{-x}(1+x+x^2/2)`],
  denominator: ['还没修完的总概率', '分母', tex`S(20)=e^{-2}(1+2+2)=5e^{-2}`],
  posterior: ['已完工数的后验权重', '后验', tex`P(J=j\mid T>20)=(1,2,2)_j/5`],
  numerator: ['把条件事件与目标相交', '分子', tex`P(T>40,\,T>20)=13e^{-4}`],
  mixture: ['按剩余工序交叉核对', '复核', tex`P(T>40\mid T>20)=\frac{13}{5}e^{-2}\approx0.3519`],
  sweep: ['扫描额外等待时长', '扫参', (time, { params }) => {
    const elapsed = sweepElapsed(params.delta, time);
    return tex`\Delta s=${elapsed.toFixed(1)},\quad P=${conditionalTail(elapsed).toFixed(4)}`;
  }],
};

const response = await fetch('./process-spec.json');
if (!response.ok) throw new Error(`Cannot read the derivation contract (${response.status}).`);
const { steps } = await response.json();

mountDimensifyBook(document.querySelector('#book'), {
  scenes: [{ id: 'repair', build: buildRepairStage, camera: { target: [0, 1.02, .2], theta: .21, phi: 1.11, zoom: 1.07 } }],
  beats: steps.map(({ beat, t, activeActors }) => {
    const [title, short, formula] = lessons[beat];
    return { id: beat, scene: 'repair', title, short, formula, activeActors, at: t, duration: 4 };
  }),
  params: [{ key: 'delta', value: requestedDelta, beat: 'sweep', format: value => `${value} 分钟` }],
  transitionMs: 740,
  autoGhost: false,
  stageOptions: { spanMin: 5.35, spanAspect: 9.3, ariaLabel: '三阶段维修推导舞台，可拖动旋转' },
  labels: { theme: '明暗', play: '播放', pause: '暂停', reverse: '倒放', timeline: '推导时间轴', resetView: '复位', beats: '推导步骤' },
});
