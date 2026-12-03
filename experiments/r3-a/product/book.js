import { mountProgressiveBook } from '../kit/progressive-kit.js';
import { defaultExtraMinutes } from './model.js';
import { buildRepairStage } from './stage.js';

const tex = String.raw;
const scene = 'repair';
const plotCamera = { target: [0, 1.26, -.37], theta: -.29, phi: 1.22 };
const slabCamera = { target: [0, .98, 0], theta: -.38, phi: 1.17 };
const beats = [
  ['step-series', '串联维修', '三个阶段依次维修', tex`S=X_1+X_2+X_3`,
    { target: [0, .36, 1.4], theta: -.34, phi: 1.1, zoom: 1.17 }],
  ['step-single-exp', '单段生存', '一个阶段的生存函数', tex`P(X_i>t)=e^{-t/10}`,
    { target: [0, 1.38, .48], theta: -.29, phi: 1.15 }],
  ['step-poisson-bridge', '计数事件', '第三次完成尚未发生', tex`S>t\iff N(t)\le 2`,
    { target: [0, 1.24, .65], theta: -.28, phi: 1.075 }],
  ['step-erlang-sum', '叠加三层', '三种计数的生存量叠加', tex`\bar F_S(t)=e^{-u}(1+u+u^2/2)`, plotCamera],
  ['step-t20-denom', '20 分钟', '切取第 20 分钟的生存量', tex`P(S>20)=5e^{-2}\approx0.6767`, plotCamera],
  ['step-posterior', '归一化', '观察 20 分钟后的阶段权重', tex`(1,2,2)/5=(20\%,40\%,40\%)`, slabCamera],
  ['step-t40-num', '40 分钟', '比较两个时刻的生存切片', tex`P(S>40)=13e^{-4}\approx0.2381`, plotCamera],
  ['step-cross-check', '余时复核', '按剩余阶段数加权', tex`\frac{13}{5}e^{-2}\approx0.3519`, slabCamera],
  ['step-param-sweep', '余时变化', '改变追加等待的时间', tex`e^{-u}(1+\tfrac35 u+\tfrac1{10}u^2)`, slabCamera],
].map(([id, short, title, formula, camera]) => ({ id, scene, short, title, formula, camera, duration: 4 }));

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
mountProgressiveBook(document.querySelector('#repair-book'), {
  scenes: [{ id: scene, build: buildRepairStage }],
  beats,
  autoGhost: false,
  transitionMs: reduceMotion.matches ? 0 : 560,
  sceneTransitionMs: 570,
  stageOptions: { spanAspect: 10.65, spanMin: 5.1, ariaLabel: '三维维修模型，可拖动旋转查看实体' },
  labels: { play: '播放', pause: '暂停', reverse: '倒放', beats: '推导步骤',
    timeline: '推导进度', theme: '深色', resetView: '复位视角' },
  params: [{ key: 'extra', value: defaultExtraMinutes, beat: 'step-param-sweep', format: value => `${value} 分钟` }],
});
