import * as THREE from 'three';
import { createCoralStage } from '../../kit/coral-book-4d.js';
import {
  DEFAULTS, DURATION, LAMBDA_DIFF_UM, doubleSlitIntensity,
  newtonDarkRingRadiusMm, phasorSpiral, singleSlitIntensity,
  slitStageGeometry, solve as solveModel, wavefrontHeight,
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
  stage.compass({ mode: 'axes', labels: ['r', 'e', 'z'] });

  const { scene, solid } = stage;
  let params = { ...DEFAULTS };
  let baseline = { ...DEFAULTS };
  let customBaseline = false;
  let selected = -1;
  let currentStep = 0;

  const box = new THREE.BoxGeometry();
  const paperMat = stage.material('paper');
  const mutedMat = stage.material('muted');
  const accentMat = stage.material('accent');
  const hazardMat = stage.material('hazard');

  const bench = solid(scene, box, paperMat);
  bench.position.set(0, -0.38, 0);
  bench.scale.set(7.6, 0.42, 5.2);

  const pickTargets = [];

  // ── Assembly 0: Newton's Rings Closed-Volume Lens & Ray Paths ──────────
  const filmGroup = new THREE.Group();
  scene.add(filmGroup);
  const filmClip = stage.clipPlane({ axis: 'z', initial: 0.02, size: [4.2, 2.2], parent: filmGroup });
  const glassPlate = solid(filmGroup, box, paperMat);
  glassPlate.position.set(0, 0.04, 0);
  glassPlate.scale.set(4.2, 0.28, 3.6);
  glassPlate.userData.state = 0;
  pickTargets.push(glassPlate);

  // Closed-volume plano-convex lens via LatheGeometry
  const lensRadius = 1.55;
  const lensPts = [new THREE.Vector2(0, 0.18)];
  for (let i = 1; i <= 24; i++) {
    const r = (lensRadius * i) / 24;
    const y = 0.18 + 0.36 * ((r / lensRadius) ** 2);
    lensPts.push(new THREE.Vector2(r, y));
  }
  lensPts.push(new THREE.Vector2(lensRadius, 0.80));
  lensPts.push(new THREE.Vector2(0, 0.80));
  const lensGeo = new THREE.LatheGeometry(lensPts, 48);
  const lensMat = stage.material({ preset: 'paper', space: 'world', contourStep: 0.12 });
  lensMat.side = THREE.DoubleSide;
  lensMat.clippingPlanes = [filmClip.plane];
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.userData.state = 0;
  filmGroup.add(lensMesh);
  pickTargets.push(lensMesh);

  // Crisp cutaway cross-section outline on the z = 0.03 cut plane
  const lensCutOutline = stage.ribbon({ segments: 64, parent: filmGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.9, fillOpacity: 0.08 });
  lensCutOutline.update(
    s => {
      const r = mix(-lensRadius, lensRadius, s);
      const yBot = 0.18 + 0.36 * ((r / lensRadius) ** 2);
      return [r, yBot, 0.03];
    },
    s => [mix(-lensRadius, lensRadius, s), 0.80, 0.03],
    0.9
  );

  // Physically scaled Newton dark/bright rings + blue-gray baseline Ghost rings
  const baseR1Ref = newtonDarkRingRadiusMm(1, DEFAULTS.lensR, DEFAULTS.filmLambdaNm);
  const ringMeshes = Array.from({ length: 6 }, (_, k) => {
    const r = 0.24 + k * 0.21;
    const rg = new THREE.RingGeometry(r, r + 0.042, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: k % 2 === 0 ? '#E05A47' : '#1C1B19',
      transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
    });
    mat.userData.theme = dark => mat.color.set(k % 2 === 0 ? (dark ? '#E66E59' : '#E05A47') : (dark ? '#C8B9A6' : '#1C1B19'));
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 0.185;
    filmGroup.add(m);
    return m;
  });

  const ghostRingMeshes = Array.from({ length: 6 }, (_, k) => {
    const r = 0.24 + k * 0.21;
    const rg = new THREE.RingGeometry(r, r + 0.036, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#2E6480', transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false,
    });
    mat.userData.theme = dark => mat.color.set(dark ? '#74B5D6' : '#2E6480');
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 0.186;
    m.visible = false;
    filmGroup.add(m);
    return m;
  });

  const rayInc = stage.ribbon({ segments: 48, parent: filmGroup, color: '#E05A47', opacity: 0.88, fillOpacity: 0.16 });
  const rayTop = stage.ribbon({ segments: 48, parent: filmGroup, color: '#E05A47', opacity: 0.92, fillOpacity: 0.18 });
  const rayBot = stage.ribbon({ segments: 48, parent: filmGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.88, fillOpacity: 0.14 });
  const ghostRayBot = stage.ribbon({ segments: 48, parent: filmGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.74, fillOpacity: 0.14 });

  // ── Assembly 1 & 2: 3D Wavefront + Open Observation Frame + Phasor ──────
  const diffGroup = new THREE.Group();
  scene.add(diffGroup);
  const waveClip = stage.clipPlane({ axis: 'x', initial: params.cutX, size: [4.2, 2.5], parent: diffGroup });
  const waveMat = stage.material({ preset: 'paper', space: 'world', contourStep: 0.16 });
  waveMat.clippingPlanes = [waveClip.plane];
  const waveSurf = stage.surface({ nx: 52, nz: 34, xRange: [-2.2, 1.95], zRange: [-1.75, 1.75], parent: diffGroup, paint: waveMat });
  waveSurf.mesh.userData.state = 1;
  pickTargets.push(waveSurf.mesh);

  const jawLeft = solid(diffGroup, box, hazardMat);
  const jawRight = solid(diffGroup, box, hazardMat);
  const septum = solid(diffGroup, box, hazardMat);
  jawLeft.userData.state = jawRight.userData.state = 1;
  septum.userData.state = 2;
  pickTargets.push(jawLeft, jawRight, septum);

  // Open architectural observation screen (low sill + slim frame + translucent backdrop)
  const screenSill = solid(diffGroup, box, paperMat);
  screenSill.position.set(2.34, 0.08, 0);
  screenSill.scale.set(0.24, 0.16, 3.8);
  screenSill.userData.state = 2;
  pickTargets.push(screenSill);

  const postNear = solid(diffGroup, box, mutedMat);
  postNear.position.set(2.34, 0.96, 1.84);
  postNear.scale.set(0.10, 1.82, 0.10);
  const postFar = solid(diffGroup, box, mutedMat);
  postFar.position.set(2.34, 0.96, -1.84);
  postFar.scale.set(0.10, 1.82, 0.10);
  const topRail = solid(diffGroup, box, mutedMat);
  topRail.position.set(2.34, 1.86, 0);
  topRail.scale.set(0.08, 0.07, 3.78);

  const backdropGeo = new THREE.PlaneGeometry(3.56, 1.66);
  backdropGeo.rotateY(Math.PI / 2);
  const backdropMat = new THREE.MeshBasicMaterial({
    color: '#1C1B19', transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false,
  });
  backdropMat.userData.theme = dark => backdropMat.color.set(dark ? '#F6EDDF' : '#1C1B19');
  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
  backdropMesh.position.set(2.34, 0.99, 0);
  diffGroup.add(backdropMesh);

  const screenRidge = stage.ribbon({ segments: 120, parent: diffGroup, color: '#E05A47', opacity: 0.96, fillOpacity: 0.34 });
  const singleEnvRidge = stage.ribbon({ segments: 120, parent: diffGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.82, fillOpacity: 0.08 });
  const ghostRidge = stage.ribbon({ segments: 120, parent: diffGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.74, fillOpacity: 0.14 });
  const probeLine = stage.ribbon({ segments: 4, parent: diffGroup, color: '#E05A47', opacity: 0.95, fillOpacity: 0 });
  const phasor3D = stage.ribbon({ segments: 48, parent: diffGroup, color: '#E05A47', opacity: 0.94, fillOpacity: 0.22 });
  const phasorResultant = stage.ribbon({ segments: 4, parent: diffGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.88, fillOpacity: 0 });

  const cutKnob = solid(diffGroup, new THREE.SphereGeometry(0.13, 14, 10), accentMat);
  cutKnob.position.set(params.cutX, 1.48, 1.92);
  stage.dragHandle(cutKnob, {
    planeNormal: [0, 1, 0],
    planePoint: [0, 1.48, 0],
    onDrag(hit) {
      const nextCut = clamp(hit.x, -1.4, 2.0);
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
  polAxis.update(u => [-3.15 + 6.3 * u, 0.95, 0], u => [-3.15 + 6.3 * u, 0.95, 0], 0.45);

  // Multi-azimuth unpolarized natural light (x in [-3.15, -2.0]) with E x B || +k
  const natAzimuths = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const natPhases = [0, 2.1, 4.2];
  const natWaves = natAzimuths.map((alpha, idx) => ({
    alpha,
    phaseOffset: natPhases[idx],
    eRib: stage.ribbon({ segments: 44, parent: polGroup, color: '#E05A47', opacity: 0.72, fillOpacity: 0.12 }),
    bRib: stage.ribbon({ segments: 44, parent: polGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.56, fillOpacity: 0.08 }),
  }));

  // Polarized waves after P1 (x in [-2.0, 3.15])
  const eWave = stage.ribbon({ segments: 120, parent: polGroup, color: '#E05A47', opacity: 0.96, fillOpacity: 0.28 });
  const bWave = stage.ribbon({ segments: 120, parent: polGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.76, fillOpacity: 0.14 });
  const eGhost = stage.ribbon({ segments: 120, parent: polGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });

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
      filmClip.setPosition(0.02, true);
      const scaleLive = newtonDarkRingRadiusMm(1, p.lensR, p.filmLambdaNm) / baseR1Ref;
      const scaleBase = newtonDarkRingRadiusMm(1, baseParams.lensR, baseParams.filmLambdaNm) / baseR1Ref;
      ringMeshes.forEach(m => {
        m.scale.set(scaleLive, 1, scaleLive);
        m.material.opacity = 0.72;
      });
      ghostRingMeshes.forEach(m => {
        m.visible = ghostActive;
        m.scale.set(scaleBase, 1, scaleBase);
      });

      const rRay = 0.72;
      const yLens = 0.18 + 0.36 * ((rRay / lensRadius) ** 2);
      const omega = u * Math.PI * 4;
      const kRay = (2 * Math.PI * 550) / p.filmLambdaNm * 2.2;
      const gapPhase = ((2 * (yLens - 0.18)) / 0.16) * Math.PI * (550 / p.filmLambdaNm);
      const baseGapPhase = ((2 * (yLens - 0.18)) / 0.16) * Math.PI * (550 / baseParams.filmLambdaNm);

      rayInc.update(
        s => {
          const x = mix(-0.85, rRay, s);
          const y = mix(1.75, yLens, s);
          return [x, y, 0.22 + 0.08 * Math.sin(kRay * s - omega)];
        },
        s => [mix(-0.85, rRay, s), mix(1.75, yLens, s), 0.22],
        0.88
      );
      rayTop.update(
        s => {
          const x = mix(rRay, rRay + 0.92, s);
          const y = mix(yLens, 1.75, s);
          return [x, y, 0.22 + 0.08 * Math.sin(kRay * (1 + s) - omega)];
        },
        s => [mix(rRay, rRay + 0.92, s), mix(yLens, 1.75, s), 0.22],
        0.92
      );
      rayBot.update(
        s => {
          if (s < 0.18) {
            const q = s / 0.18;
            const x = mix(rRay, rRay + 0.14, q);
            const y = mix(yLens, 0.19, q);
            return [x, y, 0.22 + 0.08 * Math.sin(kRay * (1 + 0.15 * q) - omega)];
          }
          const q = (s - 0.18) / 0.82;
          const x = mix(rRay + 0.14, rRay + 1.08, q);
          const y = mix(0.19, 1.75, q);
          return [x, y, 0.22 + 0.08 * Math.sin(kRay * (1 + q) - omega + Math.PI + gapPhase)];
        },
        s => {
          if (s < 0.18) {
            const q = s / 0.18;
            return [mix(rRay, rRay + 0.14, q), mix(yLens, 0.19, q), 0.22];
          }
          const q = (s - 0.18) / 0.82;
          return [mix(rRay + 0.14, rRay + 1.08, q), mix(0.19, 1.75, q), 0.22];
        },
        0.88
      );
      ghostRayBot.update(
        s => {
          if (s < 0.18) {
            const q = s / 0.18;
            return [mix(rRay, rRay + 0.14, q), mix(yLens, 0.19, q), 0.22];
          }
          const q = (s - 0.18) / 0.82;
          return [
            mix(rRay + 0.14, rRay + 1.08, q),
            mix(0.19, 1.75, q),
            0.22 + 0.08 * Math.sin(kRay * (1 + q) - omega + Math.PI + baseGapPhase),
          ];
        },
        s => {
          if (s < 0.18) {
            const q = s / 0.18;
            return [mix(rRay, rRay + 0.14, q), mix(yLens, 0.19, q), 0.22];
          }
          const q = (s - 0.18) / 0.82;
          return [mix(rRay + 0.14, rRay + 1.08, q), mix(0.19, 1.75, q), 0.22];
        },
        ghostActive ? 0.74 : 0
      );
    } else if (step === 1 || step === 2) {
      const slitX = -2.2;
      const isDouble = step === 2;
      const { gap, sep } = slitStageGeometry(p.slitWidthUm, p.slitRatio, isDouble);
      waveClip.setPosition(p.cutX, true);
      cutKnob.position.set(p.cutX, 1.48, 1.92);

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

      waveSurf.update((x, z) => wavefrontHeight(x, z, u, p.slitWidthUm, p.slitRatio, isDouble, slitX));

      const intensityFn = s => {
        const sine = mix(-1.0, 1.0, s);
        return isDouble
          ? doubleSlitIntensity(sine, p.slitWidthUm, p.slitRatio, LAMBDA_DIFF_UM)
          : singleSlitIntensity(sine, p.slitWidthUm, LAMBDA_DIFF_UM);
      };
      const baseIntensityFn = s => {
        const sine = mix(-1.0, 1.0, s);
        return isDouble
          ? doubleSlitIntensity(sine, baseParams.slitWidthUm, baseParams.slitRatio, LAMBDA_DIFF_UM)
          : singleSlitIntensity(sine, baseParams.slitWidthUm, LAMBDA_DIFF_UM);
      };

      screenRidge.update(
        s => [2.30, 0.16 + 1.55 * intensityFn(s), mix(-1.72, 1.72, s)],
        s => [2.30, 0.16, mix(-1.72, 1.72, s)],
        0.96
      );
      singleEnvRidge.update(
        s => [2.27, 0.16 + 1.55 * singleSlitIntensity(mix(-1.0, 1.0, s), p.slitWidthUm, LAMBDA_DIFF_UM), mix(-1.72, 1.72, s)],
        s => [2.27, 0.16, mix(-1.72, 1.72, s)],
        isDouble ? 0.82 : 0
      );
      ghostRidge.update(
        s => [2.24, 0.16 + 1.55 * baseIntensityFn(s), mix(-1.72, 1.72, s)],
        s => [2.24, 0.16, mix(-1.72, 1.72, s)],
        ghostActive ? 0.74 : 0
      );

      const probeZ = p.probeSin * 1.72;
      const probeY = 0.16 + 1.55 * frame.iSingleSample;
      probeLine.update(
        s => [2.31, mix(0.16, probeY, s), probeZ],
        s => [2.31, mix(0.16, probeY, s), probeZ],
        step === 1 ? 0.95 : 0
      );

      // 3D Complex Phasor Spiral driven strictly by spatial parameter probeSin (frame.betaSample)
      const spiral = phasorSpiral(frame.betaSample, 48, 1.45);
      const startPt = spiral[0];
      const endPt = spiral[spiral.length - 1];
      phasor3D.update(
        s => {
          const pt = spiral[Math.min(spiral.length - 1, Math.floor(s * (spiral.length - 1)))];
          return [-0.35 + pt[2] * 0.85, 1.48 + pt[1] * 0.65, pt[0] * 0.65];
        },
        s => [-0.35 + mix(-1, 1, s) * 0.85, 1.48, 0],
        step === 1 ? 0.94 : 0
      );
      phasorResultant.update(
        s => [
          -0.35 + mix(startPt[2], endPt[2], s) * 0.85,
          1.48 + mix(startPt[1], endPt[1], s) * 0.65,
          mix(startPt[0], endPt[0], s) * 0.65,
        ],
        s => [-0.35 + mix(startPt[2], endPt[2], s) * 0.85, 1.48, 0],
        step === 1 ? 0.88 : 0
      );
    } else {
      // Step 3: 3D Transverse EM Wave + 3 Polarizers (E x B || +k)
      const rad = (p.midAngle * Math.PI) / 180;
      const baseRad = (baseParams.midAngle * Math.PI) / 180;
      p2Slats.rotation.x = rad;
      polKnob.position.set(0, 0.95 + 0.95 * Math.cos(rad), 0.95 * Math.sin(rad));

      const phase0 = u * Math.PI * 6;
      natWaves.forEach(({ alpha, phaseOffset, eRib, bRib }) => {
        const ca = Math.cos(alpha);
        const sa = Math.sin(alpha);
        eRib.update(
          s => {
            const x = mix(-3.15, -2.0, s);
            const amp = 0.56 * Math.sin(4.6 * x - phase0 + phaseOffset);
            return [x, 0.95 + amp * ca, amp * sa];
          },
          s => [mix(-3.15, -2.0, s), 0.95, 0],
          0.72
        );
        bRib.update(
          s => {
            const x = mix(-3.15, -2.0, s);
            const amp = 0.40 * Math.sin(4.6 * x - phase0 + phaseOffset);
            return [x, 0.95 - amp * sa, amp * ca];
          },
          s => [mix(-3.15, -2.0, s), 0.95, 0],
          0.56
        );
      });

      const polWaveState = (x, angleRad) => {
        const k = 4.6 * x - phase0;
        if (x < 0.0) {
          return { alpha: 0, eAmp: 0.72 * Math.sin(k), bAmp: 0.52 * Math.sin(k) };
        }
        if (x < 2.0) {
          const c = Math.cos(angleRad);
          return { alpha: angleRad, eAmp: 0.72 * c * Math.sin(k), bAmp: 0.52 * c * Math.sin(k) };
        }
        const cs = Math.cos(angleRad) * Math.sin(angleRad);
        return { alpha: Math.PI / 2, eAmp: 0.72 * cs * Math.sin(k), bAmp: 0.52 * cs * Math.sin(k) };
      };
      const eTip = (x, angleRad) => {
        const { alpha, eAmp } = polWaveState(x, angleRad);
        return [x, 0.95 + eAmp * Math.cos(alpha), eAmp * Math.sin(alpha)];
      };
      const bTip = (x, angleRad) => {
        const { alpha, bAmp } = polWaveState(x, angleRad);
        return [x, 0.95 - bAmp * Math.sin(alpha), bAmp * Math.cos(alpha)];
      };

      eWave.update(s => eTip(mix(-2.0, 3.15, s), rad), s => [mix(-2.0, 3.15, s), 0.95, 0], 0.96);
      bWave.update(s => bTip(mix(-2.0, 3.15, s), rad), s => [mix(-2.0, 3.15, s), 0.95, 0], 0.76);
      eGhost.update(s => eTip(mix(-2.0, 3.15, s), baseRad), s => [mix(-2.0, 3.15, s), 0.95, 0], ghostActive ? 0.65 : 0);
    }

    stage.render();
    const notes = [{ pos: frame.notePos, text: frame.note, alpha: frame.noteAlpha }];
    if (step === 0) {
      notes.push(
        { pos: [-1.05, 0.88, 0.2], text: '平凸透镜', kind: 'pin' },
        { pos: [0.0, 0.22, 1.15], text: '空气隙 e(r)', kind: 'pin' },
        { pos: [1.35, 0.45, 0.35], text: '半波损失 π', kind: 'pin' }
      );
    } else if (step === 1) {
      notes.push(
        { pos: [-2.2, 1.05, 0], text: `单缝 a=${p.slitWidthUm.toFixed(2)} μm`, kind: 'pin' },
        { pos: [-0.35, 1.90, 0.35], text: '相量螺旋 (Re E, Im E, s)', kind: 'pin' },
        { pos: [2.32, 1.95, 1.05], text: '远屏 I(θ)', kind: 'pin' }
      );
    } else if (step === 2) {
      notes.push(
        { pos: [-2.2, 1.05, 0], text: `双缝 d/a=${p.slitRatio.toFixed(1)}`, kind: 'pin' },
        { pos: [2.30, 1.78, 0], text: 'm=0', kind: 'edge' }
      );
      if (frame.doubleSummary?.missing?.length) {
        const m1 = frame.doubleSummary.missing[0];
        const sineM = (m1 * LAMBDA_DIFF_UM) / frame.doubleSummary.dUm;
        if (sineM <= 1.0) {
          const zM = sineM * 1.72;
          notes.push({ pos: [2.30, 0.36, zM], text: `缺级 m=±${m1}`, kind: 'edge' });
        }
      }
    } else {
      notes.push(
        { pos: [-2.0, 2.25, 0], text: 'P₁ (0°)', kind: 'pin' },
        { pos: [0.0, 2.30, 0], text: `P₂ (${Math.round(p.midAngle)}°)`, kind: 'pin' },
        { pos: [2.0, 2.25, 0], text: 'P₃ (90°)', kind: 'pin' },
        { pos: [-0.9, 1.68, 0], text: '电场 E', kind: 'edge' },
        { pos: [-0.9, 0.95, 0.65], text: '磁场 B', kind: 'edge' }
      );
    }
    if (selected >= 0) {
      const labels = ['牛顿环剖切', '单缝波面', '双缝调制', '横波偏振'];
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
