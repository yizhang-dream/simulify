import katex from 'katex';
import { createSceneDeck } from '../kit/action-kit.js';
import { deviceTail, erlangTail, repairConditional } from './model.js';
import { sceneSpecs } from './stage.js';

const root = document.querySelector('.sd-book');
const reader = root.querySelector('.cb-reader');
const chapters = root.querySelector('#chapters');
const m = parts => `<span data-tex>${escapeMath(parts.raw[0])}</span>`;
const d = parts => `<div data-tex data-display>${escapeMath(parts.raw[0])}</div>`;

function escapeMath(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

chapters.innerHTML = `
<section id="race" tabindex="-1" aria-labelledby="race-title">
  <div class="cb-kicker">§10.1</div>
  <h2 id="race-title">两只元件，一台设备</h2>
  <h3 lang="en">Original Problem</h3>
  <p class="sd-problem" lang="en">A device operates only as long as both of its components operate. Their independent lifetimes are exponentially distributed with means 40 and 60 hours. Find the distribution of the lifetime of the device. Given that the device is still working after 20 hours, what is the probability it lasts at least 35 hours in total?</p>
  <h3>中文翻译</h3>
  <p>一台设备有两个元件，任一元件失效，设备就停止工作。两只元件的寿命独立，分别服从均值为 40 小时与 60 小时的指数分布。求设备寿命的分布。已知设备已经工作超过 20 小时，求它的总寿命至少为 35 小时的概率。</p>
  <h3>中文讲解</h3>
  <p>用 ${m`T_1\sim\mathrm{Exp}(1/40)`} 和 ${m`T_2\sim\mathrm{Exp}(1/60)`} 表示元件寿命，这里的参数是失效率。设备在第一只元件失效时停止，因此 ${m`T=\min(T_1,T_2)`}。要让设备越过 ${m`u`} 小时，两只元件都必须越过同一个时刻。独立性让两项生存概率相乘。</p>
  ${d`\Pr(T>u)=\Pr(T_1>u)\Pr(T_2>u)=e^{-u/40}e^{-u/60}=e^{-u/24}.`}
  <p>所以设备寿命服从 ${m`\mathrm{Exp}(1/24)`}，相应密度为 ${m`f_T(u)=\tfrac1{24}e^{-u/24}`}（${m`u\ge 0`}）。舞台中有限个元件对用来演示首次失效。实体下方的连续轮廓来自这个精确密度，其高度按统一比例放大以便观察。</p>
  <aside class="cb-definition">
    <strong>条件截切与无记忆性</strong>
    <p>在 20 小时处切去左侧，把保留的密度除以 ${m`\Pr(T>20)`}，让其总质量恢复为 1。再把起点平移到 0。平移后的密度与 Ghost 表示的原始密度重合。</p>
    ${d`f_{T-20\,\mid\,T>20}(v)=\frac{f_T(20+v)}{\Pr(T>20)}=\frac1{24}e^{-v/24},\quad v\ge0.`}
  </aside>
  <p>从 20 小时等到 35 小时只需要再过 15 小时。寿命连续，单点概率为零，所以等号是否包含在尾事件里不改变结果。</p>
  ${d`\Pr(T\ge35\mid T>20)=\Pr(T\ge15)=e^{-15/24}\approx0.5353.`}
  <div class="sd-interact">
    <label for="race-delta">额外等待 Δt <input id="race-delta" type="range" min="5" max="45" value="15" step="1"></label>
    <output for="race-delta" id="race-output"></output>
  </div>
  <h3 lang="en">English Solution</h3>
  <p lang="en">For ${m`u\ge0`}, the event that the device is working at time ${m`u`} is the intersection of the two component survival events. Since the lifetimes are independent, the rates add and yield ${m`T\sim\mathrm{Exp}(1/24)`}. The event ${m`T\ge35`} is contained in ${m`T>20`}, so the conditional probability is the ratio of the two tails.</p>
  ${d`\frac{e^{-35/24}}{e^{-20/24}}=e^{-(35-20)/24}=e^{-15/24}.`}
  <p lang="en">The cancellation works for every positive increment because both tails are exponentials with the same rate. This is the memoryless property of the device lifetime.</p>
</section>
<section id="repair" tabindex="-1" aria-labelledby="repair-title">
  <div class="cb-kicker">§10.3</div>
  <h2 id="repair-title">维修到了哪一段</h2>
  <h3 lang="en">Original Problem</h3>
  <p class="sd-problem" lang="en">A repair job consists of three sequential stages. The duration of each stage is independent and exponentially distributed with mean 10 minutes. Given that the job is still unfinished after 20 minutes, find the probability it is still unfinished after 40 minutes.</p>
  <h3>中文翻译</h3>
  <p>一项维修依次经过三个工位。每段耗时独立，均服从均值为 10 分钟的指数分布。已知维修超过 20 分钟还未结束，求它超过 40 分钟仍未结束的概率。</p>
  <h3>中文讲解</h3>
  <p>设 ${m`X_i\sim\mathrm{Exp}(1/10)`}，总维修时间 ${m`S=X_1+X_2+X_3\sim\mathrm{Erlang}(3,1/10)`}。用同速率的 Poisson 过程 ${m`N(s)`} 表示按时完成的工序数，可以在第三次到达时停止计数。总维修时间超过 ${m`s`}，等价于在 ${m`s`} 之前至多完成两道工序。</p>
  ${d`\overline F_S(s)=\Pr(N(s)\le2)=e^{-s/10}\left(1+\frac{s}{10}+\frac12\left(\frac{s}{10}\right)^2\right).`}
  <p>在 20 分钟截停时，未完工的实体可能分布在任何一站。三个工位的权重取自 ${m`N(20)=0,1,2`} 的概率，共同因子 ${m`e^{-2}`} 抵消，剩下的相对权重是 ${m`1:2:2`}。舞台的有限个实体用于呈现这些工位，层的厚度由精确权重决定。</p>
  <div class="cb-table">
    <table><caption>20 分钟后未完工的工位分布</caption>
      <thead><tr><th scope="col">当前工位</th><th scope="col">已完成</th><th scope="col">后验权重</th><th scope="col">剩余工序数</th></tr></thead>
      <tbody><tr><th scope="row">第 1 站</th><td>0</td><td>20%</td><td>3</td></tr><tr><th scope="row">第 2 站</th><td>1</td><td>40%</td><td>2</td></tr><tr><th scope="row">第 3 站</th><td>2</td><td>40%</td><td>1</td></tr></tbody>
    </table>
  </div>
  <aside class="cb-definition">
    <strong>当前工序无记忆，维修余时是三种情况的混合</strong>
    <p>当前工序的剩余时间仍是指数分布。再加上尚未开始的工序，三层分别具有三段、两段和一段的 Erlang 尾概率。如果把所有未完工实体都当作已经在最后一站，得到的就是舞台上的单站 Ghost。</p>
    ${d`\begin{aligned}\Pr(S>40\mid S>20)&=\frac{\overline F_S(40)}{\overline F_S(20)}=\frac{13}{5}e^{-2}\approx0.3519,\\e^{-20/10}&\approx 0.1353\quad\text{(single stage).}\end{aligned}`}
  </aside>
  <div class="sd-interact">
    <label for="repair-delta">额外等待 Δs <input id="repair-delta" type="range" min="5" max="45" value="20" step="1"></label>
    <output for="repair-delta" id="repair-output"></output>
  </div>
  <h3 lang="en">English Solution</h3>
  <p lang="en">The sum of three independent exponentials with rate ${m`1/10`} is Erlang with shape 3. Its survival function is the probability of at most two Poisson arrivals by time ${m`s`}. At 20 and 40 minutes the Poisson means are 2 and 4, so the respective tails are ${m`5e^{-2}`} and ${m`13e^{-4}`}. Dividing gives ${m`(13/5)e^{-2}`}.</p>
  <p lang="en">Equivalently, let ${m`Q_k(v)`} be the survival function of an Erlang variable with shape ${m`k`} and rate ${m`1/10`}. Conditional on being unfinished, the job has three, two, or one stages left with the posterior weights in the table. The law of total probability then gives the same tail ratio for every extra wait ${m`v\ge0`}.</p>
  ${d`\frac15Q_3(v)+\frac25Q_2(v)+\frac25Q_1(v)=\frac{\overline F_S(20+v)}{\overline F_S(20)}.`}
</section>`;

for (const node of chapters.querySelectorAll('[data-tex]')) {
  katex.render(node.textContent, node, { displayMode: node.hasAttribute('data-display'), throwOnError: true });
}

const darkPreference = matchMedia('(prefers-color-scheme: dark)');
const themeButton = root.querySelector('.cb-theme');
const deck = createSceneDeck(root.querySelector('#mechanisms'), sceneSpecs.map(spec => ({
  ...spec, section: document.getElementById(spec.id),
})), { scrollRoot: reader, dark: darkPreference.matches });

function setTheme(dark) {
  root.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  deck.setTheme(dark);
}

setTheme(darkPreference.matches);
let manualTheme = false;
themeButton.addEventListener('click', () => {
  manualTheme = true;
  setTheme(root.dataset.theme !== 'dark');
});
darkPreference.addEventListener('change', event => {
  if (!manualTheme) setTheme(event.matches);
});

for (const { id } of sceneSpecs) {
  const input = document.getElementById(`${id}-delta`);
  const output = document.getElementById(`${id}-output`);
  function sync() {
    const delta = Number(input.value);
    const isRace = id === 'race';
    const unit = isRace ? 'h' : 'min';
    const tail = isRace ? deviceTail(delta) : repairConditional(delta);
    input.setAttribute('aria-valuetext', `${delta} ${unit}`);
    output.textContent = isRace ? `${delta} ${unit} · ${tail.toFixed(4)}`
      : `${delta} ${unit} · 真值 ${tail.toFixed(4)} / Ghost ${erlangTail(delta, 1).toFixed(4)}`;
    deck.setData(id, { delta });
  }
  input.addEventListener('input', sync);
  sync();
}
