import * as THREE from 'three';
import { createCoralStage } from '../../kit/coral-book-4d.js';
import {
  DEFAULTS, DURATION, doubleSlitIntensity, malusThreePolarizers,
  phasorSpiral, singleSlitIntensity, solve as solveModel,
} from './model.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;

export function solve(params, time) {
  return solveModel(params, time, -1, true, DEFAULTS);
}

export function createStage(host, handlers = {}) {
  const stage = createCoralStage(host, {
    home: [0, 0.58, 0],
    offset: [6.8, 6.2, 9.6],
    spanMin: 6.4,
    spanAspect: 9.8,
    allowPerspective: true,
    enablePan: true,
    maxPolarAngle: Math.PI * 0.86,
    ariaLabel: '波动光学三维实验台，可拖动旋转、缩放、平移或拖拽 3D 剖切面与偏振片',
    onOrbitStart: handlers.onOrbitStart,
  });
  stage.compass({ mode: 'axes', labels: ['k', 'E', 'B'] });

  const { scene, solid, line } = stage;
  let params = { ...DEFAULTS };
  let baseline = { ...DEFAULTS };
  let customBaseline = false;
  let selected = -1;
  let currentStep = 0;

  // Persistent Coral-Hatched optical bench base
  const box = new THREE.BoxGeometry();
  const paperMat = stage.material('paper');
  const mutedMat = stage.material('muted');
  const accentMat = stage.material('accent');
  const hazardMat = stage.material('hazard');
  const bench = solid(scene, box, paperMat);
  bench.position.set(0, -0.38, 0);
  bench.scale.set(7.6, 0.42, 5.2);

  // Pickable central anchor & 4 module assemblies so clicking canvas center picks cleanly
  const pickTargets = [];

  // ── Assembly 0: Thin-Film & Newton's Rings 3D Cutaway ─────────────────
  const filmGroup = new THREE.Group();
  scene.add(filmGroup);
  const filmClip = stage.clipPlane({ axis: 'z', initial: 0.15, size: [4.2, 2.4], parent: filmGroup });
  const glassPlate = solid(filmGroup, box, paperMat);
  glassPlate.position.set(0, 0.04, 0);
  glassPlate.scale.set(4.2, 0.28, 3.6);
  glassPlate.userData.state = 0;
  pickTargets.push(glassPlate);

  const lensMat = stage.material({ preset: 'paper', space: 'world', contourStep: 0.12 });
  lensMat.clippingPlanes = [filmClip.plane];
  const lensGeo = new THREE.SphereGeometry(2.8, 36, 20, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32);
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.position.set(0, 3.01, 0);
  lensMesh.userData.state = 0;
  filmGroup.add(lensMesh);
  pickTargets.push(lensMesh);

  // Concentric Newton interference rings on glass surface
  const ringMeshes = Array.from({ length: 6 }, (_, k) => {
    const r = 0.28 + k * 0.24;
    const rg = new THREE.RingGeometry(r, r + 0.045, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? '#E05A47' : '#1C1B19', transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false });
    mat.userData.theme = dark => mat.color.set(k % 2 === 0 ? (dark ? '#E66E59' : '#E05A47') : (dark ? '#C8B9A6' : '#1C1B19'));
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 0.175;
    filmGroup.add(m);
    return m;
  });
  const rayTop = stage.ribbon({ segments: 48, parent: filmGroup, color: '#E05A47', opacity: 0.9, fillOpacity: 0.18 });
  const rayBot = stage.ribbon({ segments: 48, parent: filmGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.85, fillOpacity: 0.14 });
  const ghostRayBot = stage.ribbon({ segments: 48, parent: filmGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.72, fillOpacity: 0.14 });

  // ── Assembly 1 & 2: 3D Continuous Wavefront Surface + Cutaway + Phasor Spiral ──
  const diffGroup = new THREE.Group();
  scene.add(diffGroup);
  const waveClip = stage.clipPlane({ axis: 'x', initial: params.cutX, size: [4.2, 2.5], parent: diffGroup });
  const waveMat = stage.material({ preset: 'paper', space: 'world', contourStep: 0.16 });
  waveMat.clippingPlanes = [waveClip.plane];
  const waveSurf = stage.surface({ nx: 44, nz: 30, xRange: [-2.2, 1.85], zRange: [-1.75, 1.75], parent: diffGroup, paint: waveMat });
  waveSurf.mesh.userData.state = 1;
  pickTargets.push(waveSurf.mesh);

  // Slit barrier jaws + center septum (appears in double-slit mode)
  const jawLeft = solid(diffGroup, box, hazardMat);
  const jawRight = solid(diffGroup, box, hazardMat);
  const septum = solid(diffGroup, box, hazardMat);
  jawLeft.userData.state = jawRight.userData.state = 1;
  septum.userData.state = 2;
  pickTargets.push(jawLeft, jawRight, septum);

  // Upright far-field observation screen & intensity ridge + Ghost ridge
  const screenWall = solid(diffGroup, box, paperMat);
  screenWall.position.set(2.42, 0.88, 0);
  screenWall.scale.set(0.18, 2.15, 3.8);
  screenWall.userData.state = 2;
  pickTargets.push(screenWall);

  const screenRidge = stage.ribbon({ segments: 96, parent: diffGroup, color: '#E05A47', opacity: 0.95, fillOpacity: 0.34 });
  const singleEnvRidge = stage.ribbon({ segments: 96, parent: diffGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.78, fillOpacity: 0.10 });
  const ghostRidge = stage.ribbon({ segments: 96, parent: diffGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.72, fillOpacity: 0.14 });
  const phasor3D = stage.ribbon({ segments: 48, parent: diffGroup, color: '#E05A47', opacity: 0.92, fillOpacity: 0.24 });

  // Draggable 3D handle for waveClip cutaway plane
  const cutKnob = solid(diffGroup, new THREE.SphereGeometry(0.13, 14, 10), accentMat);
  cutKnob.position.set(params.cutX, 1.55, 1.9);
  stage.dragHandle(cutKnob, {
    planeNormal: [0, 1, 0],
    planePoint: [0, 1.55, 0],
    onDrag(hit) {
      const nextCut = clamp(hit.x, -1.4, 2.2);
      params = { ...params, cutX: nextCut };
      handlers.onParamChange?.({ cutX: nextCut });
    },
  });

  // ── Assembly 3: 3D Transverse EM Wave & Three Polarizers ──────────────
  const polGroup = new THREE.Group();
  scene.add(polGroup);
  const p1Ring = solid(polGroup, new THREE.TorusGeometry(0.95, 0.06, 10, 32), mutedMat);
  p1Ring.rotation.y = Math.PI / 2;
  p1Ring.position.set(-2.0, 0.95, 0);
  const p1Slats = solid(polGroup, box, paperMat);
  p1Slats.position.set(-2.0, 0.95, 0);
  p1Slats.scale.set(0.05, 1.75, 0.10);

  const p2Ring = solid(polGroup, new THREE.TorusGeometry(0.95, 0.065, 10, 32), accentMat);
  p2Ring.rotation.y = Math.PI / 2;
  p2Ring.position.set(0.0, 0.95, 0);
  const p2Slats = solid(polGroup, box, accentMat);
  p2Slats.position.set(0.0, 0.95, 0);
  p2Slats.scale.set(0.06, 1.75, 0.10);
  p2Ring.userData.state = p2Slats.userData.state = 3;
  pickTargets.push(p2Ring, p2Slats);

  const p3Ring = solid(polGroup, new THREE.TorusGeometry(0.95, 0.06, 10, 32), hazardMat);
  p3Ring.rotation.y = Math.PI / 2;
  p3Ring.position.set(2.0, 0.95, 0);
  const p3Slats = solid(polGroup, box, hazardMat);
  p3Slats.position.set(2.0, 0.95, 0);
  p3Slats.scale.set(0.05, 0.10, 1.75);

  const polAxis = stage.ribbon({ segments: 4, parent: polGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  polAxis.update(u => [-3.1 + 6.2 * u, 0.95, 0], u => [-3.1 + 6.2 * u, 0.95, 0], 0.45);

  const eWave = stage.ribbon({ segments: 120, parent: polGroup, color: '#E05A47', opacity: 0.96, fillOpacity: 0.28 });
  const bWave = stage.ribbon({ segments: 120, parent: polGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.72, fillOpacity: 0.14 });
  const eGhost = stage.ribbon({ segments: 120, parent: polGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.65, fillOpacity: 0.12 });

  // Draggable 3D handle on P2 ring rim to rotate polarization angle phi directly in 3D
  const polKnob = solid(polGroup, new THREE.SphereGeometry(0.14, 14, 10), accentMat);
  stage.dragHandle(polKnob, {
    planeNormal: [1, 0, 0],
    planePoint: [0, 0.95, 0],
    onDrag(hit) {
      const dy = hit.y - 0.95;
      const dz = hit.z;
      const rawDeg = Math.abs(THREE.MathUtils.radToDeg(Math.atan2(dz, Math.max(0.01, dy))));
      const nextAngle = Math.round(clamp(rawDeg, 0, 90));
      params = { ...params, midAngle: nextAngle };
      handlers.onParamChange?.({ midAngle: nextAngle });
    },
  });

  stage.pick(pickTargets, {
    onHover: obj => handlers.onHoverState?.(obj?.userData.state ?? -1),
    onSelect: obj => handlers.onSelectState?.(obj.userData.state),
  });

  function draw(frame, now, changed) {
    const moved = stage.stepCamera(now);
    if (!changed && !moved) return false;
    const { step, u, params: p, baseParams, ghostActive } = frame;
    currentStep = step;

    filmGroup.visible = step === 0;
    diffGroup.visible = step === 1 || step === 2;
    polGroup.visible = step === 3;

    if (step === 0) {
      const cutZ = mix(1.6, -0.1, clamp(u * 1.4, 0, 1));
      filmClip.setPosition(cutZ, true);
      const scaleN = 1.38 / p.filmN;
      ringMeshes.forEach((m, k) => {
        const s = Math.sqrt(scaleN) * (0.95 + 0.08 * Math.sin(u * Math.PI * 2));
        m.scale.set(s, 1, s);
        m.material.opacity = 0.72;
      });
      const phaseShift = Math.PI * (p.filmN / 1.38);
      const baseShift = Math.PI * (baseParams.filmN / 1.38);
      rayTop.update(
        s => [-1.4 + 2.8 * s, 0.65 + 0.24 * Math.sin(s * 14 - u * 6), 0.35],
        s => [-1.4 + 2.8 * s, 0.65, 0.35],
        0.92
      );
      rayBot.update(
        s => [-1.4 + 2.8 * s, 0.36 + 0.24 * Math.sin(s * 14 - u * 6 + phaseShift), 0.35],
        s => [-1.4 + 2.8 * s, 0.36, 0.35],
        0.85
      );
      ghostRayBot.update(
        s => [-1.4 + 2.8 * s, 0.36 + 0.24 * Math.sin(s * 14 - u * 6 + baseShift), 0.35],
        s => [-1.4 + 2.8 * s, 0.36, 0.35],
        ghostActive ? 0.72 : 0
      );
    } else if (step === 1 || step === 2) {
      const slitX = -2.2;
      const gap = 0.28 * p.slitWidth;
      const isDouble = step === 2;
      const sep = isDouble ? clamp(0.18 * p.slitRatio * p.slitWidth, gap + 0.14, 0.95) : 0;
      waveClip.setPosition(p.cutX, true);
      cutKnob.position.set(p.cutX, 1.55, 1.9);

      if (!isDouble) {
        septum.visible = false;
        const jawLen = Math.max(0.2, 1.75 - gap);
        jawLeft.position.set(slitX, 0.42, -(gap + jawLen / 2));
        jawLeft.scale.set(0.22, 1.1, jawLen);
        jawRight.position.set(slitX, 0.42, gap + jawLen / 2);
        jawRight.scale.set(0.22, 1.1, jawLen);
      } else {
        septum.visible = true;
        const innerHalf = Math.max(0.08, sep - gap);
        septum.position.set(slitX, 0.42, 0);
        septum.scale.set(0.22, 1.1, innerHalf * 2);
        const outerStart = sep + gap;
        const jawLen = Math.max(0.2, 1.75 - outerStart);
        jawLeft.position.set(slitX, 0.42, -(outerStart + jawLen / 2));
        jawLeft.scale.set(0.22, 1.1, jawLen);
        jawRight.position.set(slitX, 0.42, outerStart + jawLen / 2);
        jawRight.scale.set(0.22, 1.1, jawLen);
      }

      const omega = u * Math.PI * 4;
      waveSurf.update((x, z) => {
        const dx = Math.max(0.15, x - slitX);
        if (!isDouble) {
          const r = Math.hypot(dx, z);
          const env = singleSlitIntensity(z / Math.max(0.6, r), p.slitWidth);
          return 0.22 + 0.34 * Math.sqrt(env) * Math.cos(6.2 * r - omega);
        }
        const r1 = Math.hypot(dx, z - sep);
        const r2 = Math.hypot(dx, z + sep);
        const env = singleSlitIntensity(z / Math.max(0.7, Math.hypot(dx, z)), p.slitWidth);
        const sumAmp = 0.5 * (Math.cos(6.2 * r1 - omega) + Math.cos(6.2 * r2 - omega));
        return 0.22 + 0.36 * Math.sqrt(env) * sumAmp;
      });

      const intensityFn = s => {
        const sine = mix(-0.68, 0.68, s);
        return isDouble
          ? doubleSlitIntensity(sine, p.slitWidth, p.slitRatio)
          : singleSlitIntensity(sine, p.slitWidth);
      };
      const baseIntensityFn = s => {
        const sine = mix(-0.68, 0.68, s);
        return isDouble
          ? doubleSlitIntensity(sine, baseParams.slitWidth, baseParams.slitRatio)
          : singleSlitIntensity(sine, baseParams.slitWidth);
      };
      screenRidge.update(
        s => [2.28, 0.16 + 1.55 * intensityFn(s), mix(-1.72, 1.72, s)],
        s => [2.28, 0.16, mix(-1.72, 1.72, s)],
        0.95
      );
      singleEnvRidge.update(
        s => [2.25, 0.16 + 1.55 * singleSlitIntensity(mix(-0.68, 0.68, s), p.slitWidth), mix(-1.72, 1.72, s)],
        s => [2.25, 0.16, mix(-1.72, 1.72, s)],
        isDouble ? 0.78 : 0
      );
      ghostRidge.update(
        s => [2.22, 0.16 + 1.55 * baseIntensityFn(s), mix(-1.72, 1.72, s)],
        s => [2.22, 0.16, mix(-1.72, 1.72, s)],
        ghostActive ? 0.68 : 0
      );

      // 3D Complex Phasor Spiral floating above optical axis
      const spiral = phasorSpiral(frame.betaSample, 48, 1.45);
      phasor3D.update(
        s => {
          const pt = spiral[Math.min(spiral.length - 1, Math.floor(s * (spiral.length - 1)))];
          return [-0.35 + pt[2] * 0.85, 1.45 + pt[1] * 0.65, pt[0] * 0.65];
        },
        s => [-0.35 + mix(-1, 1, s) * 0.85, 1.45, 0],
        step === 1 ? 0.92 : 0.35
      );
    } else {
      // Step 3: 3D Transverse EM Wave + 3 Polarizers
      const rad = p.midAngle * Math.PI / 180;
      const baseRad = baseParams.midAngle * Math.PI / 180;
      p2Slats.rotation.x = rad;
      polKnob.position.set(0, 0.95 + 0.95 * Math.cos(rad), 0.95 * Math.sin(rad));

      const phase0 = u * Math.PI * 6;
      const eTip = (x, angleRad) => {
        const k = 4.6 * x - phase0;
        if (x < -2.0) {
          const amp = 0.72 * Math.sin(k) + 0.28 * Math.cos(k * 1.3);
          return [x, 0.95 + amp * Math.cos(0.6 * x), amp * Math.sin(0.6 * x)];
        }
        if (x < 0.0) {
          const amp = 0.72 * Math.sin(k);
          return [x, 0.95 + amp, 0];
        }
        if (x < 2.0) {
          const amp = 0.72 * Math.cos(angleRad) * Math.sin(k);
          return [x, 0.95 + amp * Math.cos(angleRad), amp * Math.sin(angleRad)];
        }
        const amp = 0.72 * Math.cos(angleRad) * Math.sin(angleRad) * Math.sin(k);
        return [x, 0.95, amp];
      };
      const bTip = (x, angleRad) => {
        const k = 4.6 * x - phase0;
        if (x < -2.0) return [x, 0.95, 0];
        if (x < 0.0) return [x, 0.95, -0.52 * Math.sin(k)];
        if (x < 2.0) {
          const amp = 0.52 * Math.cos(angleRad) * Math.sin(k);
          return [x, 0.95 + amp * Math.sin(angleRad), -amp * Math.cos(angleRad)];
        }
        const amp = 0.52 * Math.cos(angleRad) * Math.sin(angleRad) * Math.sin(k);
        return [x, 0.95 + amp, 0];
      };

      eWave.update(s => eTip(mix(-3.1, 3.1, s), rad), s => [mix(-3.1, 3.1, s), 0.95, 0], 0.96);
      bWave.update(s => bTip(mix(-3.1, 3.1, s), rad), s => [mix(-3.1, 3.1, s), 0.95, 0], 0.72);
      eGhost.update(s => eTip(mix(-3.1, 3.1, s), baseRad), s => [mix(-3.1, 3.1, s), 0.95, 0], ghostActive ? 0.58 : 0);
    }

    stage.render();
    const notes = [{ pos: frame.notePos, text: frame.note, alpha: frame.noteAlpha }];
    if (step === 0) {
      notes.push(
        { pos: [-1.1, 0.85, 0.2], text: '平凸透镜', kind: 'pin' },
        { pos: [0.0, 0.22, 1.2], text: '空气隙 e(r)', kind: 'pin' },
        { pos: [1.3, 0.45, 0.4], text: '半波损失 π', kind: 'pin' }
      );
    } else if (step === 1) {
      notes.push(
        { pos: [-2.2, 1.05, 0], text: `单缝 a=${p.slitWidth.toFixed(2)}`, kind: 'pin' },
        { pos: [-0.35, 1.85, 0.4], text: '相量螺旋 (Re E, Im E, s)', kind: 'pin' },
        { pos: [2.42, 1.95, 1.1], text: '远屏 I(θ)', kind: 'pin' }
      );
    } else if (step === 2) {
      notes.push(
        { pos: [-2.2, 1.05, 0], text: `双缝 d/a=${p.slitRatio.toFixed(1)}`, kind: 'pin' },
        { pos: [2.28, 1.78, 0], text: 'm=0', kind: 'edge' }
      );
      if (frame.missing?.length) {
        const m1 = frame.missing[0];
        const sineM = m1 * 0.16 / (p.slitRatio * p.slitWidth);
        if (sineM <= 0.68) {
          const zM = (sineM / 0.68) * 1.72;
          notes.push({ pos: [2.28, 0.35, zM], text: `缺级 m=±${m1}`, kind: 'edge' });
        }
      }
    } else {
      notes.push(
        { pos: [-2.0, 2.05, 0], text: 'P₁ (0°)', kind: 'pin' },
        { pos: [0.0, 2.05, 0], text: `P₂ (${Math.round(p.midAngle)}°)`, kind: 'pin' },
        { pos: [2.0, 2.05, 0], text: 'P₃ (90°)', kind: 'pin' },
        { pos: [-0.9, 1.65, 0], text: '电场 E', kind: 'edge' },
        { pos: [-0.9, 0.95, -0.6], text: '磁场 B', kind: 'edge' }
      );
    }
    if (selected >= 0) {
      const labels = ['薄膜剖切', '单缝波面', '双缝调制', '横波偏振'];
      notes.unshift({ pos: [0, 1.95, 0], text: labels[selected] + ' · ' + frame.readout });
    }
    stage.projectNotes(notes);
    return true;
  }

  const board = {
    stage,
    get cameraMoving() { return stage.cameraMoving; },
    get active() { return stage.active; },
    view: name => stage.view(name),
    focusOn: (pt, opts) => stage.focusOn(pt, opts),
    setCamera: pose => stage.setCamera(pose),
    getCamera: () => stage.getCamera(),
    theme: dark => stage.theme(dark),
    draw,
  };

  return {
    duration: DURATION,
    board,
    get snapshot() { return solveModel(params, currentStep, selected, false, baseline); },
    get baselineSnapshot() { return solveModel(baseline, currentStep, selected, false, baseline); },
    get isCustomBaseline() { return customBaseline; },
    getParams() { return { ...params }; },
    setParams(patch) {
      params = { ...params, ...patch };
    },
    pinBaseline() { baseline = { ...params }; customBaseline = true; },
    resetBaseline() { baseline = { ...DEFAULTS }; customBaseline = false; },
    divergenceStep() {
      for (const k of [0, 1, 2, 3]) {
        const a = solveModel(params, k);
        const b = solveModel(baseline, k);
        if (Math.abs(a.summaryRows[k].val - b.summaryRows[k].val) > 1e-4) return k;
      }
      return null;
    },
    focusTile(i) {
      const pts = [[0, 0.5, 0], [-0.4, 0.8, 0], [1.4, 0.9, 0], [0, 0.95, 0]];
      if (pts[i]) board.focusOn(pts[i]);
    },
    select: i => { selected = i; },
    evaluate(time, action, ghost) {
      const evalTime = action ? clamp(action.from + action.u * 0.94, 0, DURATION) : time;
      return solveModel(params, evalTime, selected, ghost, baseline);
    },
    dispose() { stage.dispose(); },
  };
}
