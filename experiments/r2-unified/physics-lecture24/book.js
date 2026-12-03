import { mountDimensifyBook } from '../kit/dimensify-4d.js';
import { buildDoubleSlit, buildPolarization, buildSingleSlit } from './stage.js';

const tex = String.raw;
const decimal = number => number.toFixed(2);

const root = document.getElementById('book');
const book = mountDimensifyBook(root, {
  scenes: [
    { id: 'single-slit', build: buildSingleSlit, camera: { target: [0, .7, .64], phi: .85, theta: .12, zoom: 1.03 } },
    { id: 'double-slit', build: buildDoubleSlit, camera: { target: [0, .8, .12], phi: .88, theta: -.13, zoom: 1.03 } },
    { id: 'polarization', build: buildPolarization, camera: { target: [0, 1.1, 0], phi: .87, theta: .31, zoom: 1.01 } },
  ],
  beats: [
    { id: 'wavelets', scene: 'single-slit', title: '平面波与相干子波', short: '子波', duration: 4, at: .18,
      formula: tex`\Delta(y)=y\sin\theta,\qquad dE=Ce^{i\phi(y)}dy` },
    { id: 'phasor-curl', scene: 'single-slit', title: '相量链从直线卷成圆', short: '相量', duration: 5, at: 1,
      formula: (_, frame, { metrics }) => tex`\beta=${metrics.beta.toFixed(2)},\quad I/I_{\max}=(\sin\beta/\beta)^2=${metrics.sampleIntensity.toFixed(3)}` },
    { id: 'slit-check', scene: 'single-slit', title: '缝宽减半，中央明纹加宽', short: '缝宽', duration: 3, at: .8, parameterAt: .8,
      formula: (_, frame, { metrics }) => tex`\Delta(\sin\theta)=2\lambda/a=${decimal(metrics.centralSineWidth)}` },
    { id: 'two-slit-mod', scene: 'double-slit', title: '双缝快振荡乘单缝包络', short: '双缝', duration: 4, at: .24,
      formula: tex`I/I_{\max}=\cos^2(\pi d\sin\theta/\lambda)\,(\sin\beta/\beta)^2` },
    { id: 'missing-order', scene: 'double-slit', title: '干涉级次与衍射零点', short: '缺级', duration: 5, at: 1, parameterAt: 1,
      formula: (_, { params }, { metrics }) => tex`d/a=${decimal(params.ratio)},\quad m=\pm${metrics.trackedOrder},\quad I/I_{\max}=${metrics.orderHeight.toFixed(3)}` },
    { id: 'transverse-e', scene: 'polarization', title: '横波电场经过起偏器', short: '横波', duration: 4, at: .78,
      formula: tex`\mathbf E\perp\mathbf k,\qquad I_1=I_0/2` },
    { id: 'crossed-zero', scene: 'polarization', title: '正交偏振片使光消光', short: '消光', duration: 4, at: .88,
      formula: tex`I_{\rm crossed}=(I_0/2)\cos^2 90^\circ=0` },
    { id: 'malus-revive', scene: 'polarization', title: '插入中间偏振片，光重新透射', short: '复明', duration: 6, at: .9, parameterAt: .9,
      formula: (_, frame, { metrics }) => metrics.insertion < 1
        ? tex`\phi=${Math.round(metrics.middleAngle)}^\circ,\quad I_3/I_0=${metrics.transmission.toFixed(3)}`
        : tex`\phi=${Math.round(metrics.middleAngle)}^\circ,\quad I_3/I_0=\tfrac18\sin^2(2\phi)=${metrics.transmission.toFixed(3)}` },
  ],
  params: [
    { key: 'width', value: 1, format: decimal, beat: 'slit-check' },
    { key: 'ratio', value: 6, format: decimal, beat: 'missing-order' },
    { key: 'angle', value: 45, format: value => `${value}°`, beat: 'malus-revive' },
  ],
  initialTime: .16,
  transitionMs: 940,
  stageOptions: { spanMin: 5.65, spanAspect: 9.55, ariaLabel: '波动光学三维舞台，可拖动旋转，使用时间轴逐帧检查' },
  labels: { play: '播放', pause: '暂停', reverse: '倒放', timeline: '推导时间轴', beats: '推导步骤', theme: '明暗', ghost: '虚影', resetView: '复位视角' },
});

for (const link of root.querySelectorAll('[data-lecture-link]')) {
  link.addEventListener('click', () => book.activate(link.dataset.lectureLink));
  if (location.hash === link.hash) book.activate(link.dataset.lectureLink, { immediate: true });
}
