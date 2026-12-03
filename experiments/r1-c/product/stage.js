import * as THREE from 'three';
import { createCoralStage, ramp } from '../../../kit/coral-book-4d.js';
import { storyboard, defaults, age, systemTail, stageTail, weights } from './model.js';

const origin = -3.7, pitch = .14, height = 2.65;
const at = hours => origin + pitch * hours;
const lerp = THREE.MathUtils.lerp;

function profile() {
  const section = new THREE.Shape();
  section.moveTo(0, 0);
  section.lineTo(0, height);
  for (let hours = 1; hours <= 48; hours++) section.lineTo(pitch * hours, height * systemTail(hours));
  section.lineTo(48 * pitch, 0);
  section.closePath();
  return new THREE.ExtrudeGeometry(section, { depth: .25, bevelEnabled: false });
}

export function createStage(host) {
  const stage = createCoralStage(host, {home:[0,1.05,0],offset:[3,5.7,11],gridSize:11,spanMin:5.8});
  const box = new THREE.BoxGeometry();
  const books = new Map(storyboard.mechanisms.map(mechanism => {
    const group = new THREE.Group();
    stage.scene.add(group);
    return [mechanism.id, {mechanism, group, actors:new Map()}];
  }));
  const [race, pipeline] = [...books.values()];
  let active = race, params = {...defaults}, last;
  function body(book, name, style, shape = box) {
    const mesh = stage.solid(book.group, shape, style === 'ghost' ? stage.ghostFill : stage.material(style),
      style === 'ghost' ? stage.ghostEdge : stage.line);
    mesh.name = name;
    book.actors.set(name, mesh);
    return mesh;
  }
  const lanes = [body(race,'component-a','paper'),body(race,'component-b','puck')];
  const stop = body(race,'min-gate','hazard'), cut = body(race,'condition-plane','muted');
  const shape = profile();
  const survivor = body(race,'surviving-curve','paper',shape), original = body(race,'ghost-baseline','ghost',shape);
  const slice = body(race,'tail-slice','accent');
  const chambers = [1,2,3].map((number,index) => body(pipeline,`stage-${number}`,['paper','puck','accent'][index]));
  const cursor = body(pipeline,'continuing-slice','paper'), naive = body(pipeline,'naive-ghost','ghost');
  function place(mesh, pos, scale, value, progress) {
    mesh.position.fromArray(pos); mesh.scale.fromArray(scale);
    mesh.userData.value = value; mesh.userData.progress = progress;
  }
  const label = (mesh, text) => ({pos:mesh.position.toArray().map((v,i)=>i===1?v+.33:v), text});
  function lifetime(time, middle, end, target, ghost) {
    const raceProgress = ramp(time,0,middle*.78), clip = ramp(time,middle*.48,middle);
    const normalize = ramp(time,middle,middle+.52*(end-middle));
    const sweep = ramp(time,middle+.40*(end-middle),end);
    const clock = 48*raceProgress, first = Math.min(clock,32);
    lanes.forEach((lane,index) => {
      const length = Math.min(clock,[32,48][index]);
      place(lane,[at(length/2),.07,1.25+index*.65],[Math.max(.01,pitch*length),.32,.48],length,raceProgress);
    });
    place(stop,[at(first),.12,1.58],[.12,.7,1.45],first,raceProgress);
    const start = age*clip*(1-normalize), amplitude = lerp(systemTail(age*clip),1,normalize);
    place(cut,[at(age*clip),.53,.18],[.08,1.53,1.18],age*clip,clip);
    place(survivor,[at(start),0,-.5],[1,amplitude,1],amplitude,normalize);
    place(original,[at(0),0,-.54],[1,1,1],1,1); original.visible=ghost;
    const delta = (target-age)*sweep, probability = systemTail(delta);
    place(slice,[at(delta),height*probability/2,-.32],[.13,height*probability,.71],delta,sweep);
    slice.visible = time >= middle;
    const notes = time < middle ? [label(lanes[0],`A · ${lanes[0].userData.value.toFixed(1)} h`),label(lanes[1],`B · ${lanes[1].userData.value.toFixed(1)} h`)] :
      [label(slice,`剩余 ${delta.toFixed(1)} h`),{pos:[at(start),height*amplitude,-.5],text:`起点高度 ${amplitude.toFixed(3)}`}];
    return {metrics:{conditionalSurvival:probability, firstFailure:first, residualHours:delta},notes};
  }
  function repair(time,middle,end,target,ghost) {
    const split = ramp(time,middle*.57,middle), sweep = ramp(time,middle,end);
    const delta = (target-age)*sweep;
    let probability = 0;
    chambers.forEach((mesh,index) => {
      const open = ramp(time,index*middle*.18,(index+1)*middle*.18+.04);
      const share = weights[index]*stageTail(delta,3-index);
      probability += share;
      const breadth = Math.max(.02,open*lerp(2.0,weights[index]*7,split));
      const elevation = lerp(.48,height*stageTail(delta,3-index),split);
      place(mesh,[-2.55+index*2.55,elevation/2,-.35],[breadth,elevation,.25+open*1.15],share,open);
    });
    place(cursor,[at(delta),height*probability/2,1.55],[.5,height*probability,.7],probability,sweep);
    const comparison = Math.exp(-delta/10);
    place(naive,[at(delta),height*comparison/2,2.45],[.5,height*comparison,.7],comparison,sweep); naive.visible=ghost;
    return {metrics:{conditionalSurvival:probability,naiveSurvival:comparison,posterior:weights},
      notes:chambers.map((mesh,index)=>({pos:[mesh.position.x,mesh.scale.y+.07,-.35],text:`阶段 ${index+1} · ${split===1?(100*mesh.userData.value).toFixed(1)+'%':'展开'}`}))};
  }
  function frame(seconds, ghost, values, transitioning=false) {
    const phases = active.mechanism.phases, time = seconds/8;
    const phase = phases.findLast(checkpoint=>time>=checkpoint.t) ?? phases[0];
    return {active,seconds,time,ghost,values,transitioning,phaseName:phase.label,phaseId:phase.id};
  }
  window.__dimensifyProbe = () => {
    const actors = {};
    for (const [name,mesh] of last.active.actors) {
      actors[name] = {visible:mesh.visible && last.active.group.visible,pos:mesh.getWorldPosition(new THREE.Vector3()).toArray(),
        scale:mesh.getWorldScale(new THREE.Vector3()).toArray(),rotY:new THREE.Euler().setFromQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion())).y,
        progress:mesh.userData.progress,value:mesh.userData.value};
    }
    return {activeMechanism:last.active.mechanism.id,time:last.time,phase:last.phaseId,actors,metrics:last.metrics,
      ghostActive:last.ghost,transitioning:last.transitioning};
  };
  function draw(data, now, changed) {
    if (!stage.stepCamera(now) && !changed) return;
    const {phases} = data.active.mechanism;
    race.group.visible = data.active===race; pipeline.group.visible = data.active===pipeline;
    const panel = race.group.visible ? lifetime(data.time,phases[1].t,phases[2].t,data.values.tailHours,data.ghost) :
      repair(data.time,phases[1].t,phases[2].t,data.values.continueMinutes,data.ghost);
    last = {...data,metrics:panel.metrics}; stage.render(); stage.projectNotes(panel.notes);
    const root=host.closest('.cb');
    root.querySelector('.cb-phase').textContent=data.phaseName;
    root.querySelector('.cb-mass').textContent=data.time<phases[1].t?'':`条件尾概率 ${panel.metrics.conditionalSurvival.toFixed(4)}`;
  }
  return {duration:8,board:{...stage,draw},get snapshot(){return params;},dispose:stage.dispose,
    setParams(patch){ if (patch.mechanism) active=books.get(patch.mechanism); else params={...params,...patch}; },
    evaluate:(seconds,_action,ghost)=>frame(seconds,ghost,params),
    blend(before,after,amount){
      const values=Object.fromEntries(Object.keys(params).map(key=>[key,lerp(before.values[key],after.values[key],amount)]));
      return frame(after.seconds,after.ghost,values,true);
    }};
}
