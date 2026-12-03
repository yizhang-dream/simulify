import { createStage } from './stage.js';
import { storyboard } from './model.js';

const chapters = [{
  number:'10.1',title:'两个元件都正常，设备才能运行',figure:'寿命赛跑与条件切面',
  guide:'前方两轨记录一对样本，后方曲线表示总体的生存概率。',
  html:String.raw`<h3>Original problem</h3><blockquote lang="en">Two independent components have exponential lifetimes with means 40 and 60 hours. Both must function for the device to operate. Given survival to hour 20, what is the probability of at least 15 further hours of operation?</blockquote>
    <p>设备已经工作了 20 小时。要求的是它还能否再工作 15 小时。图中两条轨道表示同一次试验中的两个元件；其中一个失效就足以使设备停机。</p>
    <button data-mechanism="parallel-lifetimes" class="cb-choice">重看两条寿命的赛跑</button>
    <h3>从一次失效到总体寿命</h3><p>取一对示意寿命 32 h 和 48 h。计时开始后两条轨道同步延长，短轨先停，固定了本次的系统寿命 32 h。样本寿命可以改变；下面的曲线对所有可能样本取概率。</p>
    <aside class="cb-definition"><strong>串联系统的生存函数</strong><p>设 \(T_1\sim\operatorname{Exp}(1/40)\)、\(T_2\sim\operatorname{Exp}(1/60)\)，括号内为每小时失效率。因为 \(T=\min(T_1,T_2)\)，事件 \(T>t\) 要求两个元件同时存活。独立性给出</p>
    \[\bar F_T(t)=e^{-t/40}e^{-t/60}=e^{-t/24},\quad t\ge0.\]
    <p>于是 \(T\sim\operatorname{Exp}(1/24)\)，设备平均寿命为 24 h。</p></aside>
    <h3>在第 20 小时重新计时</h3><p>条件平面左侧的寿命已被观察排除。保留下来的曲线起点为 \(\bar F_T(20)\)。将横轴平移 20 h，再把纵坐标除以这一高度，起点恰好回到 1。</p>
    \[\Pr(T>20+x\mid T>20)=\frac{e^{-(20+x)/24}}{e^{-20/24}}=e^{-x/24}.\]
    <p>开启 Ghost 可以看到条件化后的整条曲线与零时刻曲线重合。这就是指数寿命的无记忆性。连续分布在单点处的概率为零，故本题的严格和非严格不等号给出相同答案。</p>
    \[\Pr(T\ge35\mid T>20)=e^{-(35-20)/24}\approx0.5353.\]
    <label class="cb-slider">目标时刻 <input data-param="tailHours" type="range" min="25" max="55" value="35"> <output>35</output> h</label>
    <h3>English solution</h3><p lang="en">The first failure stops the device, so independence adds the two failure rates. Conditioning on survival through hour 20 divides the survival at hour 35 by the survival at hour 20. The quotient depends only on the additional 15 hours.</p>`
},{
  number:'10.3',title:'维修尚未结束，目前在哪一段？',figure:'三段维修与剩余等待',
  guide:'每个阶段的宽度表示后验权重，高度表示该组继续等待的概率。',
  html:String.raw`<h3>Original problem</h3><blockquote lang="en">A repair consists of three successive independent exponential stages, each with mean 10 minutes. Given that the repair is unfinished after 20 minutes, find the probability that it takes more than 20 additional minutes.</blockquote>
    <p>维修必须依次完成三段。现在知道第 20 分钟时仍未结束，但不知道已完成几段。求再等 20 分钟仍未修好的概率。</p>
    <button data-mechanism="erlang-pipeline" class="cb-choice">重看三阶段维修</button>
    <h3>用完成次数描述总时长</h3><p>令 \(S=X_1+X_2+X_3\sim\operatorname{Erlang}(3,1/10)\)。把三个指数间隔视作速率为每分钟 0.1 的泊松过程的前三个间隔。若 \(N(s)\) 是截至 \(s\) 的到达次数，则 \(S>s\iff N(s)\le2\)。</p>
    \[\bar F_S(s)=e^{-s/10}\left(1+s/10+\tfrac12(s/10)^2\right).\]
    <aside class="cb-definition"><strong>筛出尚未结束的维修</strong><p>在第 20 分钟，零次、一次、两次完成的概率分别为 \(e^{-2},2e^{-2},2e^{-2}\)。除以三者之和 \(5e^{-2}\)，得到下表。每行的剩余段数决定其后续衰减速度。</p></aside>
    <table><thead><tr><th>当前阶段</th><th>剩余段数</th><th>后验权重</th><th>再等 20 min 的生存率</th></tr></thead><tbody>
    <tr><th>一</th><td>3</td><td>20%</td><td>\(5e^{-2}\)</td></tr><tr><th>二</th><td>2</td><td>40%</td><td>\(3e^{-2}\)</td></tr><tr><th>三</th><td>1</td><td>40%</td><td>\(e^{-2}\)</td></tr></tbody></table>
    <p>继续等待时，三块的宽度保留条件权重，高度分别按三段、两段和一段的剩余生存函数下降。加权相加得到下面的比值。</p>
    \[\Pr(S>40\mid S>20)=\frac{13e^{-4}}{5e^{-2}}=\frac{13}{5}e^{-2}\approx0.3519.\]
    <p>若假定维修已进入最后一段，才会得到 \(e^{-2}\approx0.1353\)。前景的虚影按这个单段假设继续等待，与实际的混合概率逐渐分开。</p>
    <label class="cb-slider">继续到 <input data-param="continueMinutes" type="range" min="25" max="65" value="40"> <output>40</output> min</label>
    <h3>English solution</h3><p lang="en">Survival to minute 20 leaves three possible current stages. Their probabilities are proportional to the first three Poisson masses. Mixing their residual survival functions gives 0.3519. Assuming one exponential stage remains gives 0.1353 and understates the waiting time.</p>`
}];
export const book = {
  title:document.title,breadcrumb:'Assignment 10 · 条件尾概率',intro:'同样已经等了 20 个时间单位，为什么一种等待可以重新开始计时，另一种却必须记住当前阶段？',source:'§10.1 · 设备寿命　 /　 §10.3 · 维修时间',
  legend:[{key:'pillar',label:'生存量'},{key:'transit',label:'当前切面'}],ghostLegend:'起点 / 单段参考',ghostLabel:'Ghost 对照',
  tickLabels:['起点','条件切面','继续等待'],sections:chapters.map((chapter,index)=>({...chapter,id:storyboard.mechanisms[index].id,time:0})),createStage,
  bind(reader,api){
    const root=reader.closest('.cb'), nav=root.querySelector('nav');
    let selected=storyboard.mechanisms[0].id;
    function activate(id){ selected=id; api.setParams({mechanism:id}); api.setTime(0); }
    reader.addEventListener('click',event=>{const button=event.target.closest('[data-mechanism]'); if(button) activate(button.dataset.mechanism);});
    new MutationObserver(()=>{
      const current=[...nav.children].findIndex(button=>button.getAttribute('aria-current')==='location');
      const id=storyboard.mechanisms[current]?.id;
      if(root.querySelector('.cb-follow input').checked && id && id!==selected) activate(id);
    }).observe(nav,{attributes:true,subtree:true,attributeFilter:['aria-current']});
    reader.addEventListener('input',event=>{
      const key=event.target.dataset.param;
      if(key){ const id=event.target.closest('section').dataset.section; if(selected!==id) activate(id);
        if(api.time!==api.duration) api.setTime(api.duration);
        event.target.nextElementSibling.value=event.target.value; api.setParams({[key]:Number(event.target.value)}); }
    });
    return {};
  }
};
