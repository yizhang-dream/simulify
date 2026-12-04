import * as THREE from 'three';
import { createCoralStage } from '../../kit/coral-book-4d.js';
import {
  DEFAULTS, DURATION, LAMBDA_DIFF_UM, STEP_DEFAULT_CUE, doubleSlitIntensity,
  newtonDarkRingRadiusMm, obliqueFilmOpticalPath, phasorSpiral, singleSlitIntensity,
  slitStageGeometry, solve as solveModel, threeLayerReflection, wavefrontHeight,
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
  stage.compass({ mode: 'axes', labels: ['x', 'E', 'z'] });

  const { scene, solid } = stage;
  let params = { ...DEFAULTS };
  let baseline = { ...DEFAULTS };
  let customBaseline = false;
  let selected = -1;
  let currentStep = 0;
  let activeCue = STEP_DEFAULT_CUE[0];

  const box = new THREE.BoxGeometry();
  const sphereGeo = new THREE.SphereGeometry(0.085, 14, 10);
  const paperMat = stage.material('paper');
  const mutedMat = stage.material('muted');
  const accentMat = stage.material('accent');
  const hazardMat = stage.material('hazard');

  const bench = solid(scene, box, paperMat);
  bench.position.set(0, -0.38, 0);
  bench.scale.set(7.6, 0.42, 5.2);

  const pickTargets = [];

  // ── Assembly 0: Thin-Film Interference (5 sub-assemblies for 6 cues) ─────
  const filmGroup = new THREE.Group();
  scene.add(filmGroup);

  // 0A. Medium Wavelength Compression Slab (film-wavelength)
  const slabSub = new THREE.Group();
  filmGroup.add(slabSub);
  const slabBlock = solid(slabSub, box, paperMat);
  slabBlock.position.set(0, 0.50, 0);
  slabBlock.scale.set(2.3, 1.00, 2.3);
  slabBlock.userData.state = 0;
  pickTargets.push(slabBlock);

  const slabBasePlate = solid(slabSub, box, mutedMat);
  slabBasePlate.position.set(0, -0.06, 0);
  slabBasePlate.scale.set(6.8, 0.14, 2.8);

  const slabWaveCoral = stage.ribbon({ segments: 140, parent: slabSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.34 });
  const slabWaveGhost = stage.ribbon({ segments: 140, parent: slabSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.72, fillOpacity: 0.14 });
  const slabCrests = Array.from({ length: 4 }, () => {
    const m = solid(slabSub, sphereGeo, accentMat);
    m.scale.setScalar(1.1);
    return m;
  });

  // 0B. Oblique Film Compensation AD & CD (film-oblique)
  const obliqueSub = new THREE.Group();
  filmGroup.add(obliqueSub);
  const oblFilmBlock = solid(obliqueSub, box, paperMat);
  oblFilmBlock.position.set(0, 0.25, 0);
  oblFilmBlock.scale.set(5.4, 0.65, 2.4);
  oblFilmBlock.userData.state = 0;
  pickTargets.push(oblFilmBlock);

  const oblSubPlate = solid(obliqueSub, box, mutedMat);
  oblSubPlate.position.set(0, -0.11, 0);
  oblSubPlate.scale.set(5.6, 0.12, 2.6);

  const oblRayInc = stage.ribbon({ segments: 32, parent: obliqueSub, color: '#E05A47', opacity: 0.92, fillOpacity: 0.18 });
  const oblRayTop = stage.ribbon({ segments: 32, parent: obliqueSub, color: '#E05A47', opacity: 0.94, fillOpacity: 0.20 });
  const oblRayBot = stage.ribbon({ segments: 48, parent: obliqueSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.92, fillOpacity: 0.18 });
  const oblFrontCD = stage.ribbon({ segments: 8, parent: obliqueSub, color: '#E05A47', opacity: 0.85, fillOpacity: 0 });
  const oblAdHighlight = stage.ribbon({ segments: 8, parent: obliqueSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.92, fillOpacity: 0.22 });
  const oblGhostBot = stage.ribbon({ segments: 48, parent: obliqueSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });
  const oblPulseTop = solid(obliqueSub, sphereGeo, accentMat);
  const oblPulseBot = solid(obliqueSub, sphereGeo, hazardMat);

  // 0C. 3-Layer Half-Wave Loss & AR Coating (film-halfwave, film-ar)
  const stackSub = new THREE.Group();
  filmGroup.add(stackSub);
  const stackTopLayer = solid(stackSub, box, paperMat);
  stackTopLayer.position.set(0, 1.35, 0);
  stackTopLayer.scale.set(4.8, 0.34, 2.4);
  const stackMidLayer = solid(stackSub, box, mutedMat);
  stackMidLayer.position.set(0, 0.62, 0);
  stackMidLayer.scale.set(4.8, 0.56, 2.4);
  stackMidLayer.userData.state = 0;
  pickTargets.push(stackMidLayer);
  const stackBotLayer = solid(stackSub, box, hazardMat);
  stackBotLayer.position.set(0, 0.08, 0);
  stackBotLayer.scale.set(4.8, 0.48, 2.4);

  const stackIncRib = stage.ribbon({ segments: 48, parent: stackSub, color: '#E05A47', opacity: 0.88, fillOpacity: 0.16 });
  const stackRef1Rib = stage.ribbon({ segments: 64, parent: stackSub, color: '#E05A47', opacity: 0.94, fillOpacity: 0.22 });
  const stackRef2Rib = stage.ribbon({ segments: 64, parent: stackSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.90, fillOpacity: 0.16 });
  const stackSumRib = stage.ribbon({ segments: 64, parent: stackSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.86, fillOpacity: 0.22 });

  // 0D. Equal-Thickness Wedge vs Equal-Inclination Rings (film-fringes)
  const fringeSub = new THREE.Group();
  filmGroup.add(fringeSub);
  const wedgeBot = solid(fringeSub, box, paperMat);
  wedgeBot.position.set(0, 0.06, 0);
  wedgeBot.scale.set(4.6, 0.24, 3.0);
  wedgeBot.userData.state = 0;
  pickTargets.push(wedgeBot);

  const wedgeTop = solid(fringeSub, box, mutedMat);
  wedgeTop.scale.set(4.6, 0.18, 3.0);

  const wedgeStripes = Array.from({ length: 8 }, (_, k) => {
    const m = solid(fringeSub, box, k % 2 === 0 ? accentMat : hazardMat);
    m.scale.set(0.14, 0.04, 2.8);
    return m;
  });

  // Converging lens for equal-inclination Haidinger rings
  const hLensPts = [new THREE.Vector2(0, 0)];
  for (let i = 1; i <= 16; i++) {
    const r = (1.35 * i) / 16;
    const y = 0.22 * (1 - (r / 1.35) ** 2);
    hLensPts.push(new THREE.Vector2(r, y));
  }
  for (let i = 16; i >= 0; i--) {
    const r = (1.35 * i) / 16;
    const y = -0.22 * (1 - (r / 1.35) ** 2);
    hLensPts.push(new THREE.Vector2(r, y));
  }
  const hLensMesh = solid(fringeSub, new THREE.LatheGeometry(hLensPts, 36), paperMat);
  hLensMesh.position.set(0, 1.10, 0);

  const hFocalRings = Array.from({ length: 5 }, (_, k) => {
    // Inner sparse, outer dense: r_k ~ sqrt(const - k)
    const r = 0.25 + Math.sqrt(k + 0.5) * 0.42;
    const rg = new THREE.RingGeometry(r, r + 0.036, 48);
    rg.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: k % 2 === 0 ? '#E05A47' : '#1C1B19',
      transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false,
    });
    mat.userData.theme = dark => mat.color.set(k % 2 === 0 ? (dark ? '#E66E59' : '#E05A47') : (dark ? '#C8B9A6' : '#1C1B19'));
    const m = new THREE.Mesh(rg, mat);
    m.position.y = 1.72;
    fringeSub.add(m);
    return m;
  });
  const fringeRays = Array.from({ length: 4 }, () =>
    stage.ribbon({ segments: 24, parent: fringeSub, color: '#E05A47', opacity: 0.78, fillOpacity: 0.12 })
  );

  // 0E. Newton's Rings Closed-Volume Lens & Ray Paths (film-newton)
  const newtonSub = new THREE.Group();
  filmGroup.add(newtonSub);
  const filmClip = stage.clipPlane({ axis: 'z', initial: 0.02, size: [4.2, 2.2], parent: newtonSub });
  const glassPlate = solid(newtonSub, box, paperMat);
  glassPlate.position.set(0, 0.04, 0);
  glassPlate.scale.set(4.2, 0.28, 3.6);
  glassPlate.userData.state = 0;
  pickTargets.push(glassPlate);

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
  newtonSub.add(lensMesh);
  pickTargets.push(lensMesh);

  const lensCutOutline = stage.ribbon({ segments: 64, parent: newtonSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.9, fillOpacity: 0.08 });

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
    newtonSub.add(m);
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
    newtonSub.add(m);
    return m;
  });

  const rayInc = stage.ribbon({ segments: 48, parent: newtonSub, color: '#E05A47', opacity: 0.88, fillOpacity: 0.16 });
  const rayTop = stage.ribbon({ segments: 48, parent: newtonSub, color: '#E05A47', opacity: 0.92, fillOpacity: 0.18 });
  const rayBot = stage.ribbon({ segments: 48, parent: newtonSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.88, fillOpacity: 0.14 });
  const ghostRayBot = stage.ribbon({ segments: 48, parent: newtonSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.74, fillOpacity: 0.14 });

  // ── Assembly 1 & 2: 3D Wavefront + Open Observation Frame + Cue Overlays ─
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
  const cosRefRidge = stage.ribbon({ segments: 120, parent: diffGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.62, fillOpacity: 0.08 });
  const ghostRidge = stage.ribbon({ segments: 120, parent: diffGroup, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.74, fillOpacity: 0.14 });
  const probeLine = stage.ribbon({ segments: 4, parent: diffGroup, color: '#E05A47', opacity: 0.95, fillOpacity: 0 });
  const phasor3D = stage.ribbon({ segments: 48, parent: diffGroup, color: '#E05A47', opacity: 0.94, fillOpacity: 0.22 });
  const phasorResultant = stage.ribbon({ segments: 4, parent: diffGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.88, fillOpacity: 0 });

  // Huygens secondary wavelets & geometric shadow lines (single-huygens)
  const huygensGroup = new THREE.Group();
  diffGroup.add(huygensGroup);
  const huygensPoints = Array.from({ length: 7 }, () => {
    const m = solid(huygensGroup, sphereGeo, accentMat);
    m.scale.setScalar(0.55);
    return m;
  });
  const huygensArcs = Array.from({ length: 7 }, () =>
    stage.ribbon({ segments: 32, parent: huygensGroup, color: '#E05A47', opacity: 0.85, fillOpacity: 0 })
  );
  const shadowRayA = stage.ribbon({ segments: 4, parent: huygensGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.6, fillOpacity: 0 });
  const shadowRayB = stage.ribbon({ segments: 4, parent: huygensGroup, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.6, fillOpacity: 0 });

  // Half-wave zones overlay (single-zones)
  const zonesGroup = new THREE.Group();
  diffGroup.add(zonesGroup);
  const zoneStrips = Array.from({ length: 6 }, (_, i) =>
    solid(zonesGroup, box, i % 2 === 0 ? accentMat : hazardMat)
  );
  const zoneWaves = Array.from({ length: 6 }, (_, i) =>
    stage.ribbon({
      segments: 48,
      parent: zonesGroup,
      color: i % 2 === 0 ? '#E05A47' : '#1C1B19',
      darkColor: i % 2 === 0 ? '#E66E59' : '#C8B9A6',
      opacity: 0.88,
      fillOpacity: 0.14,
    })
  );

  // Horizon cutoff posts for double-missing
  const horizonNear = solid(diffGroup, box, accentMat);
  horizonNear.position.set(2.30, 0.95, 1.72);
  horizonNear.scale.set(0.06, 1.65, 0.06);
  const horizonFar = solid(diffGroup, box, accentMat);
  horizonFar.position.set(2.30, 0.95, -1.72);
  horizonFar.scale.set(0.06, 1.65, 0.06);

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

  // ── Assembly 3: Polarization (4 sub-groups for 5 cues) ──────────────────
  const polGroup = new THREE.Group();
  scene.add(polGroup);

  // 3A. Longitudinal Sound vs Transverse EM (polar-transverse)
  const longitudinalSub = new THREE.Group();
  polGroup.add(longitudinalSub);
  const longAxis = stage.ribbon({ segments: 4, parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  longAxis.update(u => [-2.8 + 5.6 * u, 0.95, -1.15], u => [-2.8 + 5.6 * u, 0.95, -1.15], 0.45);
  const transAxis = stage.ribbon({ segments: 4, parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  transAxis.update(u => [-2.8 + 5.6 * u, 0.95, 0.95], u => [-2.8 + 5.6 * u, 0.95, 0.95], 0.45);
  const longParticles = Array.from({ length: 14 }, (_, i) => {
    const m = solid(longitudinalSub, sphereGeo, i % 2 === 0 ? paperMat : mutedMat);
    m.scale.setScalar(1.25);
    m.userData.state = 3;
    pickTargets.push(m);
    return m;
  });
  const transE = stage.ribbon({ segments: 110, parent: longitudinalSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.30 });
  const transB = stage.ribbon({ segments: 110, parent: longitudinalSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.80, fillOpacity: 0.16 });

  // 3B. Natural Light 1/2 Attenuation & 3-Polarizer Assembly (polar-natural, polar-three, polar-lab)
  const threePolSub = new THREE.Group();
  polGroup.add(threePolSub);
  const p1Ring = solid(threePolSub, new THREE.TorusGeometry(0.95, 0.06, 10, 32), mutedMat);
  p1Ring.rotation.y = Math.PI / 2;
  p1Ring.position.set(-2.0, 0.95, 0);
  const p1Slats = solid(threePolSub, box, paperMat);
  p1Slats.position.set(-2.0, 0.95, 0);
  p1Slats.scale.set(0.05, 1.75, 0.10);

  const p2Ring = solid(threePolSub, new THREE.TorusGeometry(0.95, 0.065, 10, 32), accentMat);
  p2Ring.rotation.y = Math.PI / 2;
  p2Ring.position.set(0.0, 0.95, 0);
  const p2Slats = solid(threePolSub, box, accentMat);
  p2Slats.position.set(0.0, 0.95, 0);
  p2Slats.scale.set(0.06, 1.75, 0.10);
  p2Ring.userData.state = p2Slats.userData.state = 3;
  pickTargets.push(p2Ring, p2Slats);

  const p3Ring = solid(threePolSub, new THREE.TorusGeometry(0.95, 0.06, 10, 32), hazardMat);
  p3Ring.rotation.y = Math.PI / 2;
  p3Ring.position.set(2.0, 0.95, 0);
  const p3Slats = solid(threePolSub, box, hazardMat);
  p3Slats.position.set(2.0, 0.95, 0);
  p3Slats.scale.set(0.05, 0.10, 1.75);

  const polAxis = stage.ribbon({ segments: 4, parent: threePolSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.45, fillOpacity: 0 });
  polAxis.update(u => [-3.15 + 6.3 * u, 0.95, 0], u => [-3.15 + 6.3 * u, 0.95, 0], 0.45);

  const natAzimuths = [0, Math.PI / 6, Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, (5 * Math.PI) / 6];
  const natPhases = [0, 1.0, 2.1, 3.1, 4.2, 5.2];
  const natWaves = natAzimuths.map((alpha, idx) => ({
    alpha,
    phaseOffset: natPhases[idx],
    eRib: stage.ribbon({ segments: 36, parent: threePolSub, color: '#E05A47', opacity: 0.68, fillOpacity: 0.10 }),
    bRib: stage.ribbon({ segments: 36, parent: threePolSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.50, fillOpacity: 0.06 }),
  }));

  const eWave = stage.ribbon({ segments: 120, parent: threePolSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.28 });
  const bWave = stage.ribbon({ segments: 120, parent: threePolSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.76, fillOpacity: 0.14 });
  const eGhost = stage.ribbon({ segments: 120, parent: threePolSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });

  const polKnob = solid(threePolSub, new THREE.SphereGeometry(0.14, 14, 10), accentMat);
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

  // 3C. N-Polarizer Helical Cascade (polar-ncascade)
  const nCascadeSub = new THREE.Group();
  polGroup.add(nCascadeSub);
  const ncP1Ring = solid(nCascadeSub, new THREE.TorusGeometry(0.90, 0.05, 8, 28), mutedMat);
  ncP1Ring.rotation.y = Math.PI / 2;
  ncP1Ring.position.set(-2.3, 0.95, 0);
  const ncP1Slat = solid(nCascadeSub, box, paperMat);
  ncP1Slat.position.set(-2.3, 0.95, 0);
  ncP1Slat.scale.set(0.04, 1.65, 0.08);
  const ncP3Ring = solid(nCascadeSub, new THREE.TorusGeometry(0.90, 0.05, 8, 28), hazardMat);
  ncP3Ring.rotation.y = Math.PI / 2;
  ncP3Ring.position.set(2.3, 0.95, 0);
  const ncP3Slat = solid(nCascadeSub, box, hazardMat);
  ncP3Slat.position.set(2.3, 0.95, 0);
  ncP3Slat.scale.set(0.04, 0.08, 1.65);

  const ncPool = Array.from({ length: 12 }, () => {
    const ring = solid(nCascadeSub, new THREE.TorusGeometry(0.84, 0.04, 8, 24), accentMat);
    ring.rotation.y = Math.PI / 2;
    ring.userData.state = 3;
    const slat = solid(nCascadeSub, box, accentMat);
    slat.scale.set(0.04, 1.54, 0.07);
    slat.userData.state = 3;
    pickTargets.push(ring, slat);
    return { ring, slat };
  });
  const ncEWave = stage.ribbon({ segments: 140, parent: nCascadeSub, color: '#E05A47', opacity: 0.96, fillOpacity: 0.28 });
  const ncBWave = stage.ribbon({ segments: 140, parent: nCascadeSub, color: '#1C1B19', darkColor: '#C8B9A6', opacity: 0.72, fillOpacity: 0.14 });
  const ncGhost = stage.ribbon({ segments: 140, parent: nCascadeSub, color: '#2E6480', darkColor: '#74B5D6', opacity: 0.68, fillOpacity: 0.12 });

  stage.pick(pickTargets, {
    onHover: obj => handlers.onHoverState?.(obj?.userData.state ?? -1),
    onSelect: obj => handlers.onSelectState?.(obj.userData.state),
  });

  function draw(frame, now, changed) {
    const moved = stage.stepCamera(now);
    if (!changed && !moved) return false;
    const { step, u, params: p, baseParams, ghostActive } = frame;
    const cue = frame.cue || activeCue || STEP_DEFAULT_CUE[step];
    currentStep = step;

    filmGroup.visible = step === 0;
    diffGroup.visible = step === 1 || step === 2;
    polGroup.visible = step === 3;

    const notes = [{ pos: frame.notePos, text: frame.note, alpha: frame.noteAlpha }];

    if (step === 0) {
      slabSub.visible = cue === 'film-wavelength';
      obliqueSub.visible = cue === 'film-oblique';
      stackSub.visible = cue === 'film-halfwave' || cue === 'film-ar';
      fringeSub.visible = cue === 'film-fringes';
      newtonSub.visible = cue === 'film-newton';

      const omega = u * Math.PI * 4;
      if (slabSub.visible) {
        const kAir = (2 * Math.PI * 550) / p.filmLambdaNm * 1.45;
        const kMed = kAir * p.filmN;
        const kBaseMed = kAir * baseParams.filmN;
        const phaseAtX = (x, kM) => {
          if (x < -1.15) return kAir * (x + 1.15);
          if (x <= 1.15) return kM * (x + 1.15);
          return kM * 2.3 + kAir * (x - 1.15);
        };
        slabWaveCoral.update(
          s => {
            const x = mix(-3.3, 3.3, s);
            const y = 0.55 + 0.36 * Math.sin(phaseAtX(x, kMed) - omega);
            return [x, y, 0.35];
          },
          s => [mix(-3.3, 3.3, s), 0.55, 0.35],
          0.96
        );
        slabWaveGhost.update(
          s => {
            const x = mix(-3.3, 3.3, s);
            const y = 0.55 + 0.36 * Math.sin(phaseAtX(x, kBaseMed) - omega);
            return [x, y, -0.35];
          },
          s => [mix(-3.3, 3.3, s), 0.55, -0.35],
          ghostActive ? 0.74 : 0
        );
        slabCrests.forEach((m, idx) => {
          const x = -2.6 + ((idx * 1.65 + u * 5.2) % 5.2);
          const y = 0.55 + 0.36 * Math.sin(phaseAtX(x, kMed) - omega);
          m.position.set(x, y, 0.35);
        });
        notes.push(
          { pos: [-2.3, 1.12, 0.35], text: `空气 λ₀=${Math.round(p.filmLambdaNm)} nm`, kind: 'pin' },
          { pos: [0, 1.16, 0], text: `介质 n=${p.filmN.toFixed(2)}`, kind: 'pin' },
          { pos: [2.3, 1.12, 0.35], text: `λₙ=${frame.mediumLambdaNm.toFixed(0)} nm`, kind: 'edge' }
        );
      } else if (obliqueSub.visible) {
        const { iRad, rRad, adUm, geomOpdUm } = frame.oblique;
        const { iRad: bIRad, rRad: bRRad } = obliqueFilmOpticalPath(baseParams.filmThicknessUm, 1.0, baseParams.filmN, baseParams.incidentDeg);
        const hFilm = 0.65;
        const xA = -1.2;
        const xB = xA + hFilm * Math.tan(rRad);
        const xC = xB + hFilm * Math.tan(rRad);
        const yTop = 0.575;
        const yBot = -0.075;
        const dxIn = 1.45 * Math.sin(iRad);
        const dyIn = 1.45 * Math.cos(iRad);
        const dLen = (xC - xA) * Math.sin(iRad);
        const xD = xA + dLen * Math.sin(iRad);
        const yD = yTop + dLen * Math.cos(iRad);

        oblRayInc.update(s => [mix(xA - dxIn, xA, s), mix(yTop + dyIn, yTop, s), 0.25], s => [mix(xA - dxIn, xA, s), mix(yTop + dyIn, yTop, s), 0.25], 0.92);
        oblRayTop.update(s => [mix(xA, xA + dxIn + 0.6, s), mix(yTop, yTop + dyIn + 0.4, s), 0.25], s => [mix(xA, xA + dxIn + 0.6, s), mix(yTop, yTop + dyIn + 0.4, s), 0.25], 0.94);
        oblRayBot.update(
          s => s < 0.5
            ? [mix(xA, xB, s * 2), mix(yTop, yBot, s * 2), 0.25]
            : [mix(xB, xC, (s - 0.5) * 2), mix(yBot, yTop, (s - 0.5) * 2), 0.25],
          s => s < 0.5
            ? [mix(xA, xB, s * 2), mix(yTop, yBot, s * 2), 0.25]
            : [mix(xB, xC, (s - 0.5) * 2), mix(yBot, yTop, (s - 0.5) * 2), 0.25],
          0.92
        );
        oblFrontCD.update(s => [mix(xC, xD, s), mix(yTop, yD, s), 0.25], s => [mix(xC, xD, s), mix(yTop, yD, s), 0.25], 0.85);
        oblAdHighlight.update(s => [mix(xA, xD, s), mix(yTop, yD, s), 0.28], s => [mix(xA, xD, s), mix(yTop, yD, s), 0.28], 0.94);

        const bxB = xA + hFilm * Math.tan(bRRad);
        const bxC = bxB + hFilm * Math.tan(bRRad);
        oblGhostBot.update(
          s => s < 0.5
            ? [mix(xA, bxB, s * 2), mix(yTop, yBot, s * 2), -0.25]
            : [mix(bxB, bxC, (s - 0.5) * 2), mix(yBot, yTop, (s - 0.5) * 2), -0.25],
          null,
          ghostActive ? 0.68 : 0
        );
        const pTopPos = u < 0.5 ? [mix(xA - dxIn, xA, u * 2), mix(yTop + dyIn, yTop, u * 2), 0.25] : [mix(xA, xD + 0.5 * Math.sin(iRad), (u - 0.5) * 2), mix(yTop, yD + 0.5 * Math.cos(iRad), (u - 0.5) * 2), 0.25];
        const pBotPos = u < 0.5 ? [mix(xA, xB, u * 2), mix(yTop, yBot, u * 2), 0.25] : [mix(xB, xC, (u - 0.5) * 2), mix(yBot, yTop, (u - 0.5) * 2), 0.25];
        oblPulseTop.position.set(...pTopPos);
        oblPulseBot.position.set(...pBotPos);
        notes.push(
          { pos: [xA, yTop + 0.14, 0.25], text: '分束点 A', kind: 'pin' },
          { pos: [(xA + xD) / 2, (yTop + yD) / 2 + 0.18, 0.28], text: `补偿段 AD=${adUm.toFixed(2)}μm`, kind: 'edge' },
          { pos: [xB, yBot - 0.06, 0.25], text: `B (r=${frame.oblique.rDeg.toFixed(1)}° · δ=${geomOpdUm.toFixed(2)}μm)`, kind: 'pin' }
        );
      } else if (stackSub.visible) {
        const { topFlip, botFlip, netHalfWave, n1, n2, n3 } = frame.stackInfo;
        const flip1 = topFlip ? Math.PI : 0;
        const flip2 = botFlip ? Math.PI : 0;
        stackIncRib.update(s => [-1.45, mix(2.05, 0.90, s), 0.25 * Math.sin(10 * s - omega)], s => [-1.45, mix(2.05, 0.90, s), 0], 0.88);
        stackRef1Rib.update(s => [-0.45, mix(0.90, 2.15, s), 0.26 * Math.sin(10 * s - omega + flip1)], s => [-0.45, mix(0.90, 2.15, s), 0], 0.94);
        stackRef2Rib.update(s => [0.55, mix(0.32, 2.15, s), 0.26 * Math.sin(12 * s - omega + flip2)], s => [0.55, mix(0.32, 2.15, s), 0], 0.90);
        stackSumRib.update(
          s => [1.55, mix(0.90, 2.15, s), 0.20 * (Math.sin(10 * s - omega + flip1) + Math.sin(10 * s - omega + flip2 + (cue === 'film-ar' ? Math.PI : 0)))],
          s => [1.55, mix(0.90, 2.15, s), 0],
          0.88
        );
        notes.push(
          { pos: [-1.45, 1.95, 0], text: `n₁=${n1.toFixed(2)}`, kind: 'pin' },
          { pos: [-0.45, 0.95, 0.3], text: `上反射 ${topFlip ? 'π 倒相' : '无倒相'}`, kind: 'edge' },
          { pos: [0.55, 0.36, 0.3], text: `下反射 ${botFlip ? 'π 倒相' : '无倒相'}`, kind: 'edge' },
          { pos: [1.55, 1.95, 0], text: `n₂=${n2.toFixed(2)} / n₃=${n3.toFixed(2)} · δ'=${netHalfWave > 0 ? 'λ/2' : '0'}`, kind: 'pin' }
        );
      } else if (fringeSub.visible) {
        const isIncl = p.fringeMode === 1;
        wedgeTop.position.set(0, isIncl ? 0.56 : 0.42, 0);
        wedgeTop.rotation.z = isIncl ? 0 : 0.14;
        hLensMesh.visible = isIncl;
        hFocalRings.forEach((m, idx) => {
          m.visible = isIncl;
          const sc = 0.85 + 0.12 * Math.sin(omega * 0.25 + idx * 0.1);
          m.scale.set(sc, 1, sc);
        });
        wedgeStripes.forEach((m, idx) => {
          m.visible = !isIncl;
          m.position.set(-1.75 + idx * 0.50, 0.22 + 0.04 * idx + 0.02 * Math.sin(omega + idx), 0);
        });
        fringeRays.forEach((rib, idx) => {
          const x0 = -1.35 + idx * 0.9;
          if (!isIncl) {
            rib.update(s => [x0, mix(1.9, 0.45, s), 0.12 * Math.sin(10 * s - omega)], s => [x0, mix(1.9, 0.45, s), 0], 0.78);
          } else {
            const ang = (idx - 1.5) * 0.38;
            rib.update(s => [mix(x0, Math.sin(ang) * 0.95, s), mix(0.56, 1.72, s), 0.08 * Math.sin(8 * s - omega)], null, 0.80);
          }
        });
        notes.push(
          { pos: [0, isIncl ? 1.85 : 1.35, 0], text: isIncl ? '后焦面等倾环（内疏外密）' : '平行正入射等厚直条纹', kind: 'pin' },
          { pos: [1.4, 0.48, 0.8], text: isIncl ? '平行平板 e 恒定' : '空气劈尖 e(x) 线性增', kind: 'pin' }
        );
      } else {
        filmClip.setPosition(0.02, true);
        const liftY = (p.lensLiftUm / 0.85) * 0.26;
        lensMesh.position.y = liftY;
        lensCutOutline.update(
          s => {
            const r = mix(-lensRadius, lensRadius, s);
            const yBot = liftY + 0.18 + 0.36 * ((r / lensRadius) ** 2);
            return [r, yBot, 0.03];
          },
          s => [mix(-lensRadius, lensRadius, s), liftY + 0.80, 0.03],
          0.9
        );
        const r1Live = newtonDarkRingRadiusMm(1, p.lensR, p.filmLambdaNm, p.newtonN, p.lensLiftUm);
        const r1Base = newtonDarkRingRadiusMm(1, baseParams.lensR, baseParams.filmLambdaNm, baseParams.newtonN, baseParams.lensLiftUm);
        const scaleLive = Math.max(0.15, r1Live / baseR1Ref);
        const scaleBase = Math.max(0.15, r1Base / baseR1Ref);
        ringMeshes.forEach(m => {
          m.scale.set(scaleLive, 1, scaleLive);
          m.material.opacity = 0.72;
        });
        ghostRingMeshes.forEach(m => {
          m.visible = ghostActive;
          m.scale.set(scaleBase, 1, scaleBase);
        });

        const rRay = 0.72;
        const yLens = liftY + 0.18 + 0.36 * ((rRay / lensRadius) ** 2);
        const kRay = (2 * Math.PI * 550) / p.filmLambdaNm * 2.2;
        const gapPhase = ((2 * p.newtonN * (yLens - 0.18)) / 0.16) * Math.PI * (550 / p.filmLambdaNm);
        const baseGapPhase = ((2 * baseParams.newtonN * (yLens - 0.18)) / 0.16) * Math.PI * (550 / baseParams.filmLambdaNm);

        rayInc.update(s => [mix(-0.85, rRay, s), mix(1.75, yLens, s), 0.22 + 0.08 * Math.sin(kRay * s - omega)], s => [mix(-0.85, rRay, s), mix(1.75, yLens, s), 0.22], 0.88);
        rayTop.update(s => [mix(rRay, rRay + 0.92, s), mix(yLens, 1.75, s), 0.22 + 0.08 * Math.sin(kRay * (1 + s) - omega)], s => [mix(rRay, rRay + 0.92, s), mix(yLens, 1.75, s), 0.22], 0.92);
        rayBot.update(
          s => s < 0.18
            ? [mix(rRay, rRay + 0.14, s / 0.18), mix(yLens, 0.19, s / 0.18), 0.22 + 0.08 * Math.sin(kRay * (1 + 0.15 * (s / 0.18)) - omega)]
            : [mix(rRay + 0.14, rRay + 1.08, (s - 0.18) / 0.82), mix(0.19, 1.75, (s - 0.18) / 0.82), 0.22 + 0.08 * Math.sin(kRay * (1 + (s - 0.18) / 0.82) - omega + Math.PI + gapPhase)],
          s => s < 0.18
            ? [mix(rRay, rRay + 0.14, s / 0.18), mix(yLens, 0.19, s / 0.18), 0.22]
            : [mix(rRay + 0.14, rRay + 1.08, (s - 0.18) / 0.82), mix(0.19, 1.75, (s - 0.18) / 0.82), 0.22],
          0.88
        );
        ghostRayBot.update(
          s => s < 0.18
            ? [mix(rRay, rRay + 0.14, s / 0.18), mix(yLens, 0.19, s / 0.18), 0.22]
            : [mix(rRay + 0.14, rRay + 1.08, (s - 0.18) / 0.82), mix(0.19, 1.75, (s - 0.18) / 0.82), 0.22 + 0.08 * Math.sin(kRay * (1 + (s - 0.18) / 0.82) - omega + Math.PI + baseGapPhase)],
          null,
          ghostActive ? 0.74 : 0
        );
        notes.push(
          { pos: [-1.05, 0.88 + liftY, 0.2], text: '平凸透镜', kind: 'pin' },
          { pos: [0.0, 0.22, 1.15], text: `间隙 n=${p.newtonN.toFixed(2)}`, kind: 'pin' },
          { pos: [1.35, 0.45, 0.35], text: '半波损失 π', kind: 'pin' }
        );
      }
    } else if (step === 1 || step === 2) {
      const slitX = -2.2;
      const isDouble = step === 2;
      const { gap, sep } = slitStageGeometry(p.slitWidthUm, p.slitRatio, isDouble);
      waveClip.setPosition(p.cutX, true);
      cutKnob.position.set(p.cutX, 1.48, 1.92);
      cutKnob.visible = cue === 'single-phasor' || cue === 'single-integral' || cue === 'single-halving' || step === 2;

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

      screenRidge.update(s => [2.30, 0.16 + 1.55 * intensityFn(s), mix(-1.72, 1.72, s)], s => [2.30, 0.16, mix(-1.72, 1.72, s)], 0.96);
      singleEnvRidge.update(
        s => [2.27, 0.16 + 1.55 * singleSlitIntensity(mix(-1.0, 1.0, s), p.slitWidthUm, LAMBDA_DIFF_UM), mix(-1.72, 1.72, s)],
        s => [2.27, 0.16, mix(-1.72, 1.72, s)],
        isDouble ? 0.84 : 0
      );
      cosRefRidge.update(
        s => {
          const sine = mix(-1.0, 1.0, s);
          const gamma = (Math.PI * p.slitRatio * p.slitWidthUm * sine) / LAMBDA_DIFF_UM;
          return [2.24, 0.16 + 1.55 * (Math.cos(gamma) ** 2), mix(-1.72, 1.72, s)];
        },
        s => [2.24, 0.16, mix(-1.72, 1.72, s)],
        cue === 'double-factor' ? 0.56 : 0
      );
      ghostRidge.update(
        s => [2.22, 0.16 + 1.55 * baseIntensityFn(s), mix(-1.72, 1.72, s)],
        s => [2.22, 0.16, mix(-1.72, 1.72, s)],
        ghostActive ? 0.74 : 0
      );

      // Cue-specific overlays in diffGroup
      huygensGroup.visible = cue === 'single-huygens';
      if (huygensGroup.visible) {
        const omega = u * Math.PI * 2;
        const rWave = 0.35 + ((u * 2.2) % 2.2);
        huygensPoints.forEach((pt, idx) => {
          const z = mix(-gap * 0.85, gap * 0.85, idx / 6);
          pt.position.set(slitX + 0.08, 0.68, z);
          huygensArcs[idx].update(
            s => {
              const ang = mix(-Math.PI * 0.42, Math.PI * 0.42, s);
              return [slitX + 0.08 + rWave * Math.cos(ang), 0.70, z + rWave * Math.sin(ang)];
            },
            null,
            0.85
          );
        });
        shadowRayA.update(s => [mix(slitX, 2.30, s), 0.70, -gap], null, 0.65);
        shadowRayB.update(s => [mix(slitX, 2.30, s), 0.70, gap], null, 0.65);
      }

      zonesGroup.visible = cue === 'single-zones';
      if (zonesGroup.visible) {
        const M = p.zoneCount;
        const stripW = (2 * gap) / M;
        const omega = u * Math.PI * 4;
        for (let i = 0; i < 6; i++) {
          const vis = i < M;
          zoneStrips[i].visible = vis;
          if (vis) {
            const zc = -gap + (i + 0.5) * stripW;
            zoneStrips[i].position.set(slitX + 0.16, 0.78, zc);
            zoneStrips[i].scale.set(0.08, 0.52, stripW * 0.92);
            const phaseFlip = (i % 2) * Math.PI;
            zoneWaves[i].update(
              s => [mix(slitX + 0.2, 2.25, s), 0.82 + 0.22 * Math.sin(10 * s - omega + phaseFlip), zc * (1 - 0.5 * s)],
              s => [mix(slitX + 0.2, 2.25, s), 0.82, zc * (1 - 0.5 * s)],
              0.88
            );
          } else {
            zoneWaves[i].update(() => [0, 0, 0], null, 0);
          }
        }
      }

      const showPhasor = cue === 'single-phasor';
      const probeZ = p.probeSin * 1.72;
      const probeY = 0.16 + 1.55 * frame.iSingleSample;
      probeLine.update(s => [2.31, mix(0.16, probeY, s), probeZ], null, (step === 1 && (showPhasor || cue === 'single-integral')) ? 0.95 : 0);

      const spiral = phasorSpiral(frame.betaSample, 48, 1.45);
      const startPt = spiral[0];
      const endPt = spiral[spiral.length - 1];
      phasor3D.update(
        s => {
          const pt = spiral[Math.min(spiral.length - 1, Math.floor(s * (spiral.length - 1)))];
          return [-0.35 + pt[2] * 0.85, 1.48 + pt[1] * 0.65, pt[0] * 0.65];
        },
        s => [-0.35 + mix(-1, 1, s) * 0.85, 1.48, 0],
        showPhasor ? 0.94 : 0
      );
      phasorResultant.update(
        s => [-0.35 + mix(startPt[2], endPt[2], s) * 0.85, 1.48 + mix(startPt[1], endPt[1], s) * 0.65, mix(startPt[0], endPt[0], s) * 0.65],
        s => [-0.35 + mix(startPt[2], endPt[2], s) * 0.85, 1.48, 0],
        showPhasor ? 0.88 : 0
      );

      horizonNear.visible = horizonFar.visible = cue === 'double-missing' || cue === 'double-q3';

      if (step === 1) {
        notes.push(
          { pos: [-2.2, 1.05, 0], text: `单缝 a=${p.slitWidthUm.toFixed(2)} μm`, kind: 'pin' },
          { pos: [2.32, 1.95, 1.05], text: '远屏 I(θ)', kind: 'pin' }
        );
        if (cue === 'single-huygens') notes.push({ pos: [0.0, 0.88, 0], text: '次波球面叠加越过阴影', kind: 'edge' });
        else if (cue === 'single-zones') notes.push({ pos: [0.0, 1.25, 0], text: `${p.zoneCount} 个半波带`, kind: 'edge' });
        else if (showPhasor) notes.push({ pos: [-0.35, 1.90, 0.35], text: '相量螺旋 (Re E, Im E, s)', kind: 'pin' });
      } else {
        notes.push(
          { pos: [-2.2, 1.05, 0], text: `双缝 d/a=${p.slitRatio.toFixed(1)}`, kind: 'pin' },
          { pos: [2.30, 1.78, 0], text: 'm=0', kind: 'edge' }
        );
        if (frame.doubleSummary?.missing?.length) {
          const m1 = frame.doubleSummary.missing[0];
          const sineM = (m1 * LAMBDA_DIFF_UM) / frame.doubleSummary.dUm;
          if (sineM <= 1.0) {
            notes.push({ pos: [2.30, 0.36, sineM * 1.72], text: `缺级 m=±${m1}`, kind: 'edge' });
          }
        }
        if (cue === 'double-q3') {
          notes.push({ pos: [2.30, 0.50, -(5 * LAMBDA_DIFF_UM / frame.doubleSummary.dUm) * 1.72], text: '末级 m=±5 (0.0324)', kind: 'edge' });
        }
      }
    } else {
      longitudinalSub.visible = cue === 'polar-transverse';
      threePolSub.visible = cue === 'polar-natural' || cue === 'polar-three' || cue === 'polar-lab';
      nCascadeSub.visible = cue === 'polar-ncascade';
      const phase0 = u * Math.PI * 6;

      if (longitudinalSub.visible) {
        longParticles.forEach((m, i) => {
          const x0 = -2.5 + (i / 13) * 5.0;
          const dx = 0.24 * Math.sin(2.4 * x0 - phase0);
          m.position.set(x0 + dx, 0.95, -1.15);
        });
        transE.update(s => { const x = mix(-2.8, 2.8, s); return [x, 0.95 + 0.68 * Math.sin(3.6 * x - phase0), 0.95]; }, s => [mix(-2.8, 2.8, s), 0.95, 0.95], 0.96);
        transB.update(s => { const x = mix(-2.8, 2.8, s); return [x, 0.95, 0.95 + 0.50 * Math.sin(3.6 * x - phase0)]; }, s => [mix(-2.8, 2.8, s), 0.95, 0.95], 0.80);
        notes.push(
          { pos: [0, 1.32, -1.15], text: '声波纵振（沿 k 轴对称）', kind: 'pin' },
          { pos: [0, 1.65, 0.95], text: '光波横振 E ⊥ B ⊥ k', kind: 'pin' }
        );
      } else if (nCascadeSub.visible) {
        const N = p.polarCount;
        const stepRad = (Math.PI / 2) / (N + 1);
        ncPool.forEach((item, idx) => {
          const vis = idx < N;
          item.ring.visible = item.slat.visible = vis;
          if (vis) {
            const x = mix(-1.85, 1.85, (idx + 1) / (N + 1));
            const ang = (idx + 1) * stepRad;
            item.ring.position.set(x, 0.95, 0);
            item.slat.position.set(x, 0.95, 0);
            item.slat.rotation.x = ang;
          }
        });
        const evalCascade = x => {
          if (x <= -2.3) return { ang: 0, amp: 0.72 };
          if (x >= 2.3) return { ang: Math.PI / 2, amp: 0.72 * Math.sqrt(frame.nCascade.ratioToI1) };
          const frac = (x + 2.3) / 4.6;
          const stageIdx = Math.min(N, Math.floor(frac * (N + 1)));
          return { ang: stageIdx * stepRad, amp: 0.72 * (Math.cos(stepRad) ** stageIdx) };
        };
        ncEWave.update(s => {
          const x = mix(-2.9, 2.9, s);
          const { ang, amp } = evalCascade(x);
          const v = amp * Math.sin(4.6 * x - phase0);
          return [x, 0.95 + v * Math.cos(ang), v * Math.sin(ang)];
        }, s => [mix(-2.9, 2.9, s), 0.95, 0], 0.96);
        ncBWave.update(s => {
          const x = mix(-2.9, 2.9, s);
          const { ang, amp } = evalCascade(x);
          const v = amp * 0.70 * Math.sin(4.6 * x - phase0);
          return [x, 0.95 - v * Math.sin(ang), v * Math.cos(ang)];
        }, s => [mix(-2.9, 2.9, s), 0.95, 0], 0.72);
        ncGhost.update(s => {
          const x = mix(-2.9, 2.9, s);
          const k = 4.6 * x - phase0;
          const amp = x < 0 ? 0.72 : x < 2.3 ? 0.72 * Math.SQRT1_2 : 0.36;
          const ang = x < 0 ? 0 : x < 2.3 ? Math.PI / 4 : Math.PI / 2;
          const v = amp * Math.sin(k);
          return [x, 0.95 + v * Math.cos(ang), v * Math.sin(ang)];
        }, s => [mix(-2.9, 2.9, s), 0.95, 0], ghostActive ? 0.68 : 0);
        notes.push(
          { pos: [-2.3, 2.05, 0], text: 'P₁ (0°)', kind: 'pin' },
          { pos: [0, 2.15, 0], text: `N=${N} 片 (${frame.nCascade.stepDeg.toFixed(1)}°/步)`, kind: 'pin' },
          { pos: [2.3, 2.05, 0], text: 'P₃ (90°)', kind: 'pin' }
        );
      } else {
        const rad = (p.midAngle * Math.PI) / 180;
        const baseRad = (baseParams.midAngle * Math.PI) / 180;
        const showP3 = cue !== 'polar-natural';
        p3Ring.visible = p3Slats.visible = showP3;
        p2Slats.rotation.x = rad;
        polKnob.position.set(0, 0.95 + 0.95 * Math.cos(rad), 0.95 * Math.sin(rad));

        natWaves.forEach(({ alpha, phaseOffset, eRib, bRib }) => {
          const ca = Math.cos(alpha);
          const sa = Math.sin(alpha);
          eRib.update(s => { const x = mix(-3.15, -2.0, s); const amp = 0.56 * Math.sin(4.6 * x - phase0 + phaseOffset); return [x, 0.95 + amp * ca, amp * sa]; }, s => [mix(-3.15, -2.0, s), 0.95, 0], 0.68);
          bRib.update(s => { const x = mix(-3.15, -2.0, s); const amp = 0.38 * Math.sin(4.6 * x - phase0 + phaseOffset); return [x, 0.95 - amp * sa, amp * ca]; }, s => [mix(-3.15, -2.0, s), 0.95, 0], 0.50);
        });

        const polWaveState = (x, angleRad) => {
          const k = 4.6 * x - phase0;
          if (x < 0.0) return { alpha: 0, eAmp: 0.72 * Math.sin(k), bAmp: 0.52 * Math.sin(k) };
          if (!showP3 || x < 2.0) {
            const c = Math.cos(angleRad);
            return { alpha: angleRad, eAmp: 0.72 * c * Math.sin(k), bAmp: 0.52 * c * Math.sin(k) };
          }
          const cs = Math.cos(angleRad) * Math.sin(angleRad);
          return { alpha: Math.PI / 2, eAmp: 0.72 * cs * Math.sin(k), bAmp: 0.52 * cs * Math.sin(k) };
        };
        eWave.update(s => { const x = mix(-2.0, 3.15, s); const { alpha, eAmp } = polWaveState(x, rad); return [x, 0.95 + eAmp * Math.cos(alpha), eAmp * Math.sin(alpha)]; }, s => [mix(-2.0, 3.15, s), 0.95, 0], 0.96);
        bWave.update(s => { const x = mix(-2.0, 3.15, s); const { alpha, bAmp } = polWaveState(x, rad); return [x, 0.95 - bAmp * Math.sin(alpha), bAmp * Math.cos(alpha)]; }, s => [mix(-2.0, 3.15, s), 0.95, 0], 0.76);
        eGhost.update(s => { const x = mix(-2.0, 3.15, s); const { alpha, eAmp } = polWaveState(x, baseRad); return [x, 0.95 + eAmp * Math.cos(alpha), eAmp * Math.sin(alpha)]; }, s => [mix(-2.0, 3.15, s), 0.95, 0], ghostActive ? 0.65 : 0);

        notes.push(
          { pos: [-2.0, 2.20, 0], text: 'P₁ (0°)', kind: 'pin' },
          { pos: [0.0, 2.25, 0], text: `P₂ (${Math.round(p.midAngle)}°)`, kind: 'pin' }
        );
        if (showP3) notes.push({ pos: [2.0, 2.20, 0], text: 'P₃ (90°)', kind: 'pin' });
        else notes.push({ pos: [1.5, 1.65, 0], text: 'I₁ = I₀/2', kind: 'edge' });
      }
    }

    if (selected >= 0) {
      const labels = ['薄膜干涉', '单缝波面', '双缝调制', '横波偏振'];
      notes.unshift({ pos: [0, 1.95, 0], text: labels[selected] + ' · ' + frame.readout });
    }
    stage.render();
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
    get snapshot() { return solveModel(params, currentStep, selected, false, baseline, activeCue); },
    get baselineSnapshot() { return solveModel(baseline, currentStep, selected, false, baseline, activeCue); },
    get isCustomBaseline() { return customBaseline; },
    getParams() { return { ...params }; },
    setParams(patch) {
      params = { ...params, ...patch };
    },
    setCue(id) {
      if (id) activeCue = id;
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
      return solveModel(params, evalTime, selected, ghost, baseline, activeCue);
    },
    dispose() { stage.dispose(); },
  };
}
