import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
export const ease = x => x * x * (3 - 2 * x);
export const ramp = (x, a, b) => ease(clamp((x - a) / (b - a), 0, 1));
export const invEase = y => {
  const c = clamp(y, 0, 1);
  return 0.5 - Math.sin(Math.asin(1 - 2 * c) / 3);
};
const COV_KIND_LABELS = {
  definition: '定义', example: '例题', derivation: '推导', concept: '概念',
  homework: '作业', physics: '机制', theorem: '定理', algorithm: '算法',
  experiment: '实验', summary: '小结',
};
const SUBSCRIPT_RE = /(?<![A-Za-z_])([A-Za-z\u0391-\u03A9\u03B1-\u03C9])_([A-Za-z0-9]{1,4})\b/g;

function renderFormattedText(el, rawText) {
  const text = String(rawText ?? '');
  el.textContent = '';
  let last = 0;
  for (const m of text.matchAll(SUBSCRIPT_RE)) {
    const start = m.index ?? 0;
    const prev = start > 0 ? text[start - 1] : '';
    const next = text[start + m[0].length] ?? '';
    if (prev === '/' || prev === '.' || prev === '-' || next === '.' || next === '/' || next === '-') continue;
    if (start > last) el.append(document.createTextNode(text.slice(last, start)));
    el.append(document.createTextNode(m[1]));
    const sub = document.createElement('sub');
    sub.textContent = m[2];
    el.append(sub);
    last = start + m[0].length;
  }
  if (last < text.length) el.append(document.createTextNode(text.slice(last)));
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const ink = '#1C1B19', coral = '#E05A47', paper = '#FAF6EE';
export const CORAL_PALETTE = Object.freeze({
  ink, coral, paper, hazardCap: '#693D36', hazardSide: '#5A3530', puckCap: '#ED836E',
});
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

const paperLight = { cap: paper, side: paper, ink, hatch: coral };
const paperDark = { cap: '#3A3631', side: '#302C28', ink: '#161412', hatch: '#E66E59' };
const presets = {
  paper: [{}, {}],
  puck: [{ cap: '#ED836E' }, { cap: '#C87461', side: '#74483F' }],
  hazard: [{ cap: '#693D36', side: '#5A3530' }, { cap: '#794C42', side: '#5E3D35' }],
  accent: [{ cap: coral, side: '#B54A39' }, { cap: '#DE8069', side: '#9E5546' }],
  muted: [{ cap: '#D6CEC0', side: '#BDB3A3' }, { cap: '#564F46', side: '#423D37' }],
};

export function createCoralMaterial(options = {}, dpr = { value: 1 }) {
  const opts = typeof options === 'string' ? { preset: options } : options;
  const [light, dark] = presets[opts.preset ?? 'paper'];
  const palettes = [
    { ...paperLight, ...light, ...opts, ...opts.light },
    { ...paperDark, ...dark, ...opts.dark },
  ];
  const mat = printFill(dpr, { space: opts.space ?? 'screen', contourStep: opts.contourStep ?? 0 });
  mat.uniforms.alpha.value = opts.alpha ?? 1;
  mat.userData.theme = darkMode => {
    for (const key of Object.keys(paperLight)) mat.uniforms[key].value.set(palettes[Number(darkMode)][key]);
  };
  mat.userData.theme(false);
  return mat;
}

export function createTextPlate(text, options = {}) {
  const { color = ink, darkColor = '#EFE6D8', sub = '', width = 1.02, height = .50, anisotropy = 4 } = options;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  if (sub) {
    g.font = 'bold italic 86px Georgia'; g.fillText(text, 28, 80);
    g.font = 'bold 56px Georgia'; g.fillText(sub, 78, 102);
  } else {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 64px "JetBrains Mono", Georgia, sans-serif';
    g.fillText(String(text), 128, 66);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 5;
  let lastDark = null;
  mesh.userData.theme = dark => {
    const d = Boolean(dark);
    if (d === lastDark) return;
    lastDark = d;
    mesh.material.color.set(d ? darkColor : color);
  };
  mesh.userData.theme(false);
  mesh.onBeforeRender = (_, scene) => mesh.userData.theme(Boolean(scene.userData.dark));
  return mesh;
}

export function createCoralStage(host, options = {}) {
  const {
    spanMin = 6.85, spanAspect = 10.25, home: homeArr = [0, .38, 0],
    offset: offsetArr = [6.6, 7.8, 10.4], gridSize = 13.5, gridDivisions = 20,
    gridY = -.445, safeTopRatio = 0, safeBottomRatio = 0,
    projection = 'ortho', fov = 34, enablePan = false, maxPolarAngle = Math.PI / 2,
    allowPerspective = false,
    ariaLabel = '立体交互舞台，可拖动旋转或使用视角按钮',
    onOrbitStart = null,
    onNeedFrame = null,
  } = options;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', ariaLabel);
  host.prepend(canvas);
  const notes = [];
  const noteCache = [];
  let noteOverflow = null;
  const picks = new Set();
  const handleMeshes = new Set();
  const wakeListeners = new Set();
  if (onNeedFrame) wakeListeners.add(onNeedFrame);
  function notifyWake() {
    for (const fn of wakeListeners) fn();
  }
  function onNeedFrameSubscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    wakeListeners.add(fn);
    return () => wakeListeners.delete(fn);
  }
  const stageAbort = new AbortController();
  const scene = new THREE.Scene();
  const orthoCamera = new THREE.OrthographicCamera(-5, 5, 5, -5, .05, 100);
  const perspCamera = new THREE.PerspectiveCamera(fov, 1, .05, 120);
  let projMode = projection === 'perspective' ? 'perspective' : 'ortho';
  let camera = projMode === 'perspective' ? perspCamera : orthoCamera;
  const home = vec(...homeArr), homeOffset = vec(...offsetArr);
  orthoCamera.position.copy(home).add(homeOffset);
  perspCamera.position.copy(home).add(homeOffset);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.copy(home); orbit.enableDamping = true; orbit.enablePan = Boolean(enablePan);
  orbit.minZoom = .62; orbit.maxZoom = 2.8; orbit.minDistance = 3.5; orbit.maxDistance = 32;
  orbit.maxPolarAngle = maxPolarAngle;
  orbit.update();
  let moved = true, cameraMove = null, orbiting = false, userControlled = false;
  orbit.addEventListener('change', () => { moved = true; notifyWake(); });
  orbit.addEventListener('start', () => { cameraMove = null; orbiting = true; userControlled = true; onOrbitStart?.(); notifyWake(); });
  orbit.addEventListener('end', () => { orbiting = false; notifyWake(); });
  canvas.addEventListener('wheel', () => notifyWake(), { passive: true, signal: stageAbort.signal });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); }, { signal: stageAbort.signal });
  canvas.addEventListener('webglcontextrestored', () => { resize(); notifyWake(); }, { signal: stageAbort.signal });
  const dpr = { value: 1 };
  const edgeCache = new WeakMap();
  const materials = new Set();
  const line = new THREE.LineBasicMaterial({ color: ink, transparent: true });
  const ghostFill = new THREE.MeshBasicMaterial({ color: '#2E6480', opacity: .20, transparent: true, depthWrite: false });
  const ghostEdge = new THREE.LineBasicMaterial({ color: '#2E6480', transparent: true, opacity: .72 });
  const grid = new THREE.GridHelper(gridSize, gridDivisions, '#978e80', '#a69a89');
  grid.position.y = gridY; grid.material.transparent = true; grid.material.opacity = .19;
  scene.add(grid);
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.98)'); grad.addColorStop(.55, 'rgba(0,0,0,.73)');
  grad.addColorStop(1, 'rgba(0,0,0,0)'); sctx.fillStyle = grad; sctx.fillRect(0, 0, 64, 64);
  const shadowMap = new THREE.CanvasTexture(shadowCanvas);
  const shadowGeo = new THREE.PlaneGeometry();
  const sphere = new THREE.Spherical(), anchor = vec(0, 0, 0), handleWorld = vec(0, 0, 0);

  function isObjectVisible(obj) {
    for (let o = obj; o; o = o.parent) if (!o.visible) return false;
    return true;
  }
  function getHandleScreenRects() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h || !handleMeshes.size) return [];
    scene.updateMatrixWorld();
    const out = [];
    for (const mesh of handleMeshes) {
      if (!isObjectVisible(mesh)) continue;
      mesh.getWorldPosition(handleWorld);
      handleWorld.project(camera);
      if (Math.abs(handleWorld.z) > 1) continue;
      out.push({
        x: (handleWorld.x + 1) * w / 2,
        y: (1 - handleWorld.y) * h / 2,
        r: 17,
      });
    }
    return out;
  }

  let homePose = null;
  const SMOOTH_GEOMS = new Set(['SphereGeometry', 'TorusGeometry', 'LatheGeometry']);
  function solid(parent, geom, material, outline = line) {
    const mesh = new THREE.Mesh(geom, material);
    if (outline !== false && !(outline === line && SMOOTH_GEOMS.has(geom?.type))) {
      let e = edgeCache.get(geom);
      if (!e) { e = new THREE.EdgesGeometry(geom, 24); edgeCache.set(geom, e); }
      mesh.add(new THREE.LineSegments(e, outline));
    }
    parent.add(mesh);
    return mesh;
  }
  function glass(parent, geom, {
    color = '#FAF6EE', darkColor = '#564F46', edgeColor = ink, darkEdgeColor = '#C8B9A6',
    opacity = 0.16, edgeOpacity = 0.72,
  } = {}) {
    const fillMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
    });
    fillMat.userData.theme = dark => fillMat.color.set(dark ? darkColor : color);
    fillMat.userData.theme(Boolean(scene.userData.dark));
    materials.add(fillMat);
    const mesh = new THREE.Mesh(geom, fillMat);
    mesh.renderOrder = 2;
    let e = edgeCache.get(geom);
    if (!e) { e = new THREE.EdgesGeometry(geom, 24); edgeCache.set(geom, e); }
    const edgeMat = new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: edgeOpacity });
    edgeMat.userData.theme = dark => edgeMat.color.set(dark ? darkEdgeColor : edgeColor);
    edgeMat.userData.theme(Boolean(scene.userData.dark));
    materials.add(edgeMat);
    mesh.add(new THREE.LineSegments(e, edgeMat));
    parent.add(mesh);
    return mesh;
  }
  function dashed({ points = [[0, 0, 0], [1, 0, 0]], parent = scene, color = ink, darkColor = '#C8B9A6',
    opacity = 0.72, dashSize = 0.12, gapSize = 0.08 } = {}) {
    const geom = new THREE.BufferGeometry().setFromPoints(points.map(p => vec(...p)));
    const mat = new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize, gapSize });
    mat.userData.theme = dark => mat.color.set(dark ? darkColor : color);
    mat.userData.theme(Boolean(scene.userData.dark));
    materials.add(mat);
    const lineObj = new THREE.Line(geom, mat);
    lineObj.computeLineDistances();
    lineObj.frustumCulled = false;
    parent.add(lineObj);
    function update(pts, activeOpacity = opacity) {
      mat.opacity = activeOpacity;
      lineObj.visible = activeOpacity > 0.002 && pts.length >= 2;
      if (!lineObj.visible) return;
      geom.setFromPoints(pts.map(p => (p.isVector3 ? p : vec(...p))));
      lineObj.computeLineDistances();
    }
    return { line: lineObj, update };
  }
  function vector({ parent = scene, color = coral, darkColor = paperDark.hatch, radius = 0.026 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    mat.userData.theme = dark => mat.color.set(dark ? darkColor : color);
    mat.userData.theme(Boolean(scene.userData.dark));
    materials.add(mat);
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), mat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.5, radius * 6.5, 10), mat);
    group.add(shaft, tip);
    parent.add(group);
    const up = vec(0, 1, 0), dir = vec(0, 1, 0), fromV = vec(0, 0, 0), toV = vec(0, 1, 0);
    function update(from, to, activeOpacity = 1) {
      fromV.set(...from); toV.set(...to);
      dir.subVectors(toV, fromV);
      const len = dir.length();
      group.visible = activeOpacity > 0.002 && len > 1e-4;
      mat.opacity = activeOpacity;
      if (!group.visible) return;
      const tipLen = Math.min(len * 0.45, radius * 6.5);
      const shaftLen = Math.max(1e-4, len - tipLen);
      dir.normalize();
      group.position.copy(fromV);
      group.quaternion.setFromUnitVectors(up, dir);
      shaft.scale.set(1, shaftLen, 1);
      shaft.position.set(0, shaftLen * 0.5, 0);
      tip.scale.set(1, tipLen / (radius * 6.5), 1);
      tip.position.set(0, shaftLen + tipLen * 0.5, 0);
    }
    return { group, update };
  }
  function dropShadow(parent = scene) {
    const mesh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 6;
    parent.add(mesh);
    return mesh;
  }
  function setCamera(pose = {}) {
    cameraMove = null;
    const prevDamping = orbit.enableDamping;
    orbit.enableDamping = false;
    if (pose.target) {
      if (pose.target.isVector3) orbit.target.copy(pose.target);
      else orbit.target.fromArray(pose.target);
    } else {
      orbit.target.copy(home);
    }
    const base = new THREE.Spherical().setFromVector3(homeOffset);
    const radius = pose.radius ?? base.radius;
    const phi = clamp(pose.phi ?? base.phi, 0.005, Math.PI / 2);
    const theta = pose.theta ?? base.theta;
    sphere.set(radius, phi, theta);
    camera.position.setFromSpherical(sphere).add(orbit.target);
    camera.zoom = clamp(Number.isFinite(pose.zoom) ? pose.zoom : 1, orbit.minZoom, orbit.maxZoom);
    camera.updateProjectionMatrix();
    orbit.update();
    orbit.enableDamping = prevDamping;
    if (pose.resetUser) userControlled = false;
    moved = true;
    notifyWake();
  }
  function getCamera() {
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
    return {
      target: orbit.target.toArray(),
      radius: s.radius,
      phi: s.phi,
      theta: s.theta,
      zoom: camera.zoom,
    };
  }
  function focusOn(point, { blend = 0.42, zoom = null, force = false } = {}) {
    if (!force && userControlled) return;
    const targetPt = point.isVector3 ? point.clone() : vec(...point);
    const toTarget = home.clone().lerp(targetPt, clamp(blend, 0, 1));
    const pose = camera.position.clone(), damping = orbit.enableDamping;
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = damping;
    camera.position.copy(pose);
    const fromTarget = orbit.target.clone();
    const current = sphere.setFromVector3(camera.position.clone().sub(fromTarget)).clone();
    cameraMove = {
      start: performance.now(), duration: prefersReducedMotion() ? 0 : 420,
      current, fromTarget, toTarget,
      radius: current.radius,
      phi: current.phi, theta: 0,
      zoom: camera.zoom,
      targetZoom: Number.isFinite(zoom) ? clamp(zoom, orbit.minZoom, orbit.maxZoom) : camera.zoom,
      reset: Number.isFinite(zoom),
    };
    notifyWake();
  }
  function setHomePose(pose = null) {
    homePose = pose ? { ...pose } : null;
  }
  function flyTo(pose = {}, { duration = 480, force = false } = {}) {
    if (!force && userControlled) return;
    if (force) userControlled = false;
    const dPose = camera.position.clone(), damping = orbit.enableDamping;
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = damping;
    camera.position.copy(dPose);
    const fromTarget = orbit.target.clone();
    const current = sphere.setFromVector3(camera.position.clone().sub(fromTarget)).clone();
    const base = new THREE.Spherical().setFromVector3(homeOffset);
    const toTarget = pose.target ? (pose.target.isVector3 ? pose.target.clone() : vec(...pose.target)) : home.clone();
    const destPhi = clamp(pose.phi ?? base.phi, 0.005, Math.PI / 2);
    const destTheta = pose.theta ?? base.theta;
    const destRadius = pose.radius ?? base.radius;
    const delta = destTheta - current.theta;
    cameraMove = {
      start: performance.now(), duration: prefersReducedMotion() ? 0 : duration,
      current, fromTarget, toTarget,
      radius: destRadius, phi: destPhi, theta: Math.atan2(Math.sin(delta), Math.cos(delta)),
      zoom: camera.zoom, targetZoom: Number.isFinite(pose.zoom) ? clamp(pose.zoom, orbit.minZoom, orbit.maxZoom) : 1,
      reset: true,
    };
    notifyWake();
  }
  function view(name) {
    if (name === '复位' && homePose) {
      flyTo(homePose, { duration: 450, force: true });
      return;
    }
    // Drain orbit inertia before interpolating, preserving the current visible pose.
    const pose = camera.position.clone(), damping = orbit.enableDamping;
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = damping;
    camera.position.copy(pose);
    if (name === '复位') userControlled = false;
    const fromTarget = orbit.target.clone();
    const current = sphere.setFromVector3(camera.position.clone().sub(fromTarget)).clone();
    const dest = new THREE.Spherical().setFromVector3(homeOffset);
    if (name === '正视') { dest.phi = Math.PI / 2; dest.theta = 0; }
    if (name === '俯视') { dest.phi = .005; dest.theta = 0; }
    const delta = dest.theta - current.theta;
    cameraMove = {
      start: performance.now(), duration: prefersReducedMotion() ? 0 : 450,
      current, fromTarget, toTarget: home.clone(),
      radius: name === '复位' ? dest.radius : current.radius,
      phi: dest.phi, theta: Math.atan2(Math.sin(delta), Math.cos(delta)),
      zoom: camera.zoom, targetZoom: 1, reset: name === '复位',
    };
    notifyWake();
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const aspect = w / h, baseSpan = Math.max(spanMin, spanAspect / aspect);
    const usable = Math.max(0.55, 1 - safeTopRatio - safeBottomRatio);
    const span = baseSpan / usable;
    const shift = ((safeBottomRatio - safeTopRatio) / 2) * span;
    orthoCamera.top = span / 2 - shift; orthoCamera.bottom = -span / 2 - shift;
    orthoCamera.right = span * aspect / 2; orthoCamera.left = -orthoCamera.right;
    orthoCamera.updateProjectionMatrix();
    perspCamera.aspect = aspect;
    perspCamera.updateProjectionMatrix();
    dpr.value = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(dpr.value);
    renderer.setSize(w, h, false);
    for (const c of noteCache) c.w = 0;
    moved = true;
    notifyWake();
  }
  function setProjection(mode) {
    const next = mode === 'perspective' ? 'perspective' : 'ortho';
    if (next === projMode) return;
    const prevCam = camera;
    const nextCam = next === 'perspective' ? perspCamera : orthoCamera;
    const dist = prevCam.position.distanceTo(orbit.target);
    if (next === 'perspective') {
      const visibleSpan = (orthoCamera.top - orthoCamera.bottom) / Math.max(0.25, orthoCamera.zoom);
      const targetDist = clamp((visibleSpan / 2) / Math.tan(THREE.MathUtils.degToRad(perspCamera.fov / 2)), 3.5, 32);
      const dir = prevCam.position.clone().sub(orbit.target).normalize();
      nextCam.position.copy(orbit.target).addScaledVector(dir, targetDist);
    } else {
      const visibleSpan = 2 * dist * Math.tan(THREE.MathUtils.degToRad(perspCamera.fov / 2));
      const baseSpan = orthoCamera.top - orthoCamera.bottom;
      orthoCamera.zoom = clamp(baseSpan / Math.max(0.5, visibleSpan), orbit.minZoom, orbit.maxZoom);
      orthoCamera.updateProjectionMatrix();
      const baseDist = homeOffset.length();
      const dir = prevCam.position.clone().sub(orbit.target).normalize();
      nextCam.position.copy(orbit.target).addScaledVector(dir, baseDist);
    }
    nextCam.up.copy(prevCam.up);
    projMode = next;
    camera = nextCam;
    orbit.object = camera;
    orbit.update();
    moved = true;
    notifyWake();
  }
  function getProjection() { return projMode; }
  const observer = new ResizeObserver(resize); observer.observe(host); resize();
  let dprMedia = null;
  function onDprChange() { resize(); watchDpr(); }
  function watchDpr() {
    dprMedia?.removeEventListener('change', onDprChange);
    if (typeof window === 'undefined' || !window.matchMedia) return;
    dprMedia = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dprMedia.addEventListener('change', onDprChange, { once: true });
  }
  watchDpr();

  function stepCamera(now) {
    if (cameraMove) {
      const m = cameraMove, u = m.duration <= 0 ? 1 : clamp((now - m.start) / m.duration, 0, 1), f = ease(u);
      orbit.target.lerpVectors(m.fromTarget, m.toTarget, f);
      sphere.set(mix(m.current.radius, m.radius, f), mix(m.current.phi, m.phi, f), m.current.theta + f * m.theta);
      camera.position.setFromSpherical(sphere).add(orbit.target);
      if (m.reset) {
        if (camera.isOrthographicCamera) {
          camera.zoom = mix(m.zoom, m.targetZoom ?? 1, f);
          camera.updateProjectionMatrix();
        } else {
          camera.position.copy(orbit.target).addScaledVector(
            camera.position.clone().sub(orbit.target).normalize(),
            mix(m.current.radius, homeOffset.length(), f)
          );
        }
      }
      if (u === 1) cameraMove = null;
      moved = true;
    }
    const orbitMoved = orbit.update();
    const shouldDraw = moved || orbitMoved;
    moved = false;
    return shouldDraw;
  }
  function projectNotes(items) {
    const w = host.clientWidth, h = host.clientHeight, occupied = [];
    if (!w || !h) return;
    const hostRect = host.getBoundingClientRect();
    for (const sel of ['.cb-cameras', '.cb-guide', '.cb-compass']) {
      const el = host.querySelector(sel);
      if (!el || el.hidden || el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const left = r.left - hostRect.left - 6;
      const right = r.right - hostRect.left + 6;
      const top = r.top - hostRect.top - 6;
      const bottom = r.bottom - hostRect.top + 6;
      occupied.push({ x: (left + right) / 2, width: right - left, top, bottom });
    }
    for (const hr of getHandleScreenRects()) {
      occupied.push({ x: hr.x, width: hr.r * 2 + 12, top: hr.y - hr.r - 6, bottom: hr.y + hr.r + 6 });
    }
    const compact = h < 180 || w <= 480;
    let filteredItems = items.filter(it => it?.pos && it?.text && (it.alpha ?? 1) > .001);
    if (compact) {
      filteredItems = filteredItems.filter(it => {
        const k = it.kind ?? 'callout';
        return k === 'callout' || k === 'hud';
      });
      if (h < 200) filteredItems = filteredItems.slice(0, 1);
    }
    let count = 0;
    const overflowed = [];
    for (const { pos, text, alpha = 1, kind = 'callout' } of filteredItems) {
      if (kind !== 'hud') {
        if (pos.isVector3) anchor.copy(pos); else anchor.fromArray(pos);
        anchor.project(camera);
        if (Math.abs(anchor.z) > 1) {
          overflowed.push({ text, alpha });
          continue;
        }
      }
      let note = notes[count];
      let cache = noteCache[count];
      if (!note) {
        note = document.createElement('span');
        note.className = 'cb-note';
        host.append(note);
        notes.push(note);
        cache = { text: '', kind: '', w: 0, h: 0, left: '', top: '', opacity: '' };
        noteCache.push(cache);
      }
      count++;
      if (cache.kind !== kind) {
        note.className = kind === 'pin' ? 'cb-note is-pin' : kind === 'edge' ? 'cb-note is-edge' : kind === 'hud' ? 'cb-note is-hud' : 'cb-note';
        cache.kind = kind;
        cache.w = 0;
      }
      if (cache.text !== text || !cache.w) {
        if (cache.text !== text) {
          renderFormattedText(note, text);
          cache.text = text;
        }
        cache.w = note.offsetWidth;
        cache.h = note.offsetHeight;
      }
      if (kind === 'hud') {
        const nextOpacity = String(alpha);
        if (cache.opacity !== nextOpacity) { note.style.opacity = nextOpacity; cache.opacity = nextOpacity; }
        if (cache.left !== '') { note.style.left = ''; cache.left = ''; }
        if (cache.top !== '') { note.style.top = ''; cache.top = ''; }
        if (alpha > .001 && cache.w > 0) {
          occupied.push({ x: 12 + cache.w / 2, width: cache.w + 8, top: 4, bottom: 8 + cache.h + 6 });
        }
        continue;
      }
      const width = cache.w, height = cache.h;
      const clampX = raw => width >= w - 10 ? w / 2 : clamp(raw, width / 2 + 5, w - width / 2 - 5);
      const x0 = clampX((anchor.x + 1) * w / 2);
      const y = clamp((1 - anchor.y) * h / 2, height + 5, h - 6);
      const xCandidates = [...new Set([
        x0, clampX(x0 + width * 0.62), clampX(x0 - width * 0.62),
        clampX(x0 + width * 1.12), clampX(x0 - width * 1.12),
      ])];
      let best = null;
      for (const cx of xCandidates) {
        const nearby = occupied.filter(b => Math.abs(cx - b.x) < (width + b.width) / 2 + 4);
        const candidates = [y, ...nearby.flatMap(b => [b.top - 6, b.bottom + height + 6])];
        for (const v of candidates) {
          if (v < height + 5 || v > h - 6) continue;
          if (!nearby.every(b => v <= b.top - 6 || v - height >= b.bottom + 6)) continue;
          const cost = Math.hypot(cx - x0, v - y);
          if (!best || cost < best.cost) best = { x: cx, bottom: v, cost };
        }
      }
      const nextOpacity = String(!best ? 0 : alpha);
      if (cache.opacity !== nextOpacity) {
        note.style.opacity = nextOpacity;
        cache.opacity = nextOpacity;
      }
      if (!best) {
        overflowed.push({ text, alpha });
        continue;
      }
      const nextLeft = best.x + 'px', nextTop = best.bottom + 'px';
      if (cache.left !== nextLeft) { note.style.left = nextLeft; cache.left = nextLeft; }
      if (cache.top !== nextTop) { note.style.top = nextTop; cache.top = nextTop; }
      occupied.push({ x: best.x, width, top: best.bottom - height, bottom: best.bottom });
    }
    for (let i = count; i < notes.length; i++) {
      if (noteCache[i].opacity !== '0') {
        notes[i].style.opacity = '0';
        noteCache[i].opacity = '0';
      }
    }
    if (overflowed.length && !compact) {
      if (!noteOverflow) {
        noteOverflow = document.createElement('div');
        noteOverflow.className = 'cb-note-overflow';
        host.append(noteOverflow);
      }
      noteOverflow.hidden = false;
      noteOverflow.replaceChildren(...overflowed.map(item => {
        const s = document.createElement('span');
        renderFormattedText(s, item.text);
        s.style.opacity = String(item.alpha);
        return s;
      }));
    } else if (noteOverflow) {
      noteOverflow.hidden = true;
    }
  }
  function projectNote(pos, text, alpha) { projectNotes([{ pos, text, alpha }]); }
  function material(opts) {
    const mat = createCoralMaterial(opts, dpr);
    materials.add(mat);
    mat.userData.theme(Boolean(scene.userData.dark));
    return mat;
  }
  function arc(curve, { parent = scene, segments = 80, radialSegments = 8, radius = .035, color = coral } = {}) {
    const paint = new THREE.MeshBasicMaterial({ color, transparent: true });
    paint.userData.theme = dark => paint.color.set(dark && color === coral ? paperDark.hatch : color);
    materials.add(paint);
    paint.userData.theme(Boolean(scene.userData.dark));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, radialSegments, false), paint);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.4, radius * 6.5, 9), paint);
    parent.add(tube, tip);
    const axis = vec(0, 1, 0);
    const positions = tube.geometry.attributes.position;
    const original = positions.array.slice();
    const curveLength = Math.max(1e-6, curve.getLength());
    const ringVerts = radialSegments + 1;
    const segIndices = radialSegments * 6;
    let prevStart = 0, prevEnd = 0;
    function update(progress, opacity = 1, startLift = 0, endLift = 0) {
      const u = clamp(progress, 0, 1);
      tube.visible = tip.visible = u > 0 && opacity > .001;
      paint.opacity = opacity;
      if (!tube.visible) return;
      if (startLift !== prevStart || endLift !== prevEnd) {
        for (let i = 0; i < positions.count; i++) {
          const lift = mix(startLift, endLift, Math.floor(i / ringVerts) / segments);
          positions.setY(i, original[i * 3 + 1] + lift);
        }
        positions.needsUpdate = true;
        tube.geometry.computeBoundingSphere();
        prevStart = startLift; prevEnd = endLift;
      }
      tube.geometry.setDrawRange(0, Math.floor(segments * u) * segIndices);
      curve.getPointAt(u, tip.position);
      tip.position.y += mix(startLift, endLift, u);
      const tangent = curve.getTangentAt(u);
      tangent.y += (endLift - startLift) / curveLength;
      tip.quaternion.setFromUnitVectors(axis, tangent.normalize());
    }
    update(0);
    return { tube, tip, update };
  }
  function carrier(geom, { parent = scene, paint = material('puck'), width = .76, height = .49 } = {}) {
    const mesh = solid(parent, geom, paint), shadow = dropShadow(parent);
    function update(position, size, ground) {
      mesh.visible = shadow.visible = size > .001;
      mesh.position.copy(position);
      mesh.scale.set(width * size, height * size, width * size);
      const altitude = Math.max(0, position.y - ground);
      shadow.position.set(position.x, ground + .015, position.z);
      shadow.scale.setScalar(Math.max(.35, 1.23 - .34 * altitude) * size);
      shadow.material.opacity = clamp(.9 - .37 * altitude, .18, .9);
    }
    return { mesh, shadow, update };
  }
  function bar({ parent = scene, geom = new THREE.BoxGeometry(), paint = material('paper'),
    outline = line, x = 0, z = 0, width = .84, gain = 1.72 } = {}) {
    const mesh = solid(parent, geom, paint, outline), ghost = solid(parent, geom, ghostFill, ghostEdge);
    function update(value, baseline = 0, floor = 0) {
      for (const [body, amount, breadth] of [[mesh, value, width], [ghost, baseline, width * 1.24]]) {
        body.visible = amount > .0001;
        body.scale.set(breadth, Math.max(.001, amount * gain), breadth);
        body.position.set(x, floor + body.scale.y / 2 + (body === ghost ? .002 : 0), z);
      }
    }
    return { mesh, ghost, update };
  }
  function pick(targets, { onHover, onSelect } = {}) {
    const controller = new AbortController();
    picks.add(controller);
    const ray = new THREE.Raycaster(), point = new THREE.Vector2();
    const down = new Map();
    let hovered = null, dragged = false;
    function hit(e) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      point.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height);
      scene.updateMatrixWorld();
      ray.setFromCamera(point, camera);
      return ray.intersectObjects(targets, false).find(({ object }) => {
        for (let o = object; o; o = o.parent) if (!o.visible) return false;
        return true;
      })?.object ?? null;
    }
    function hover(obj) {
      if (obj !== hovered) {
        hovered = obj;
        canvas.style.cursor = obj ? 'pointer' : '';
        onHover?.(obj);
      }
    }
    function listen(type, fn) { canvas.addEventListener(type, fn, { signal: controller.signal }); }
    listen('pointerdown', e => {
      if (e.button !== 0) return;
      dragged = down.size > 0;
      down.set(e.pointerId, [e.clientX, e.clientY]);
    });
    listen('pointermove', e => {
      const start = down.get(e.pointerId);
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) dragged = true;
      if (!down.size && !e.buttons && e.pointerType !== 'touch') hover(hit(e));
    });
    listen('pointerup', e => {
      const start = down.get(e.pointerId);
      down.delete(e.pointerId);
      if (!start || dragged || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
      const obj = hit(e);
      if (obj) onSelect?.(obj);
    });
    listen('pointercancel', e => { down.delete(e.pointerId); hover(null); });
    listen('pointerleave', () => hover(null));
    return () => { controller.abort(); picks.delete(controller); canvas.style.cursor = ''; };
  }
  function surface({ nx = 44, nz = 28, xRange = [-2.6, 2.6], zRange = [-1.8, 1.8], parent = scene,
    paint = null, gridLines = true, color = ink, darkColor = '#C8B9A6', opacity = 0.92 } = {}) {
    const mat = paint ?? material({ preset: 'paper', space: 'world', contourStep: 0.25 });
    mat.side = THREE.DoubleSide;
    const vertCount = (nx + 1) * (nz + 1);
    const geom = new THREE.BufferGeometry();
    const posArr = new Float32Array(vertCount * 3);
    const indices = [];
    for (let iz = 0; iz <= nz; iz++) {
      const vz = mix(zRange[0], zRange[1], iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const vx = mix(xRange[0], xRange[1], ix / nx);
        const k = (iz * (nx + 1) + ix) * 3;
        posArr[k] = vx; posArr[k + 1] = 0; posArr[k + 2] = vz;
        if (iz < nz && ix < nx) {
          const a = iz * (nx + 1) + ix, b = a + 1, c = a + nx + 1, d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
    geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, mat);
    parent.add(mesh);
    let wire = null;
    const lineSegs = [];
    if (gridLines) {
      for (let iz = 0; iz <= nz; iz += 4) {
        for (let ix = 0; ix < nx; ix++) lineSegs.push(iz * (nx + 1) + ix, iz * (nx + 1) + ix + 1);
      }
      for (let ix = 0; ix <= nx; ix += 4) {
        for (let iz = 0; iz < nz; iz++) lineSegs.push(iz * (nx + 1) + ix, (iz + 1) * (nx + 1) + ix);
      }
      const wGeom = new THREE.BufferGeometry();
      wGeom.setAttribute('position', geom.attributes.position);
      wGeom.setIndex(lineSegs);
      const wMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: opacity * 0.42 });
      wMat.userData.theme = dark => wMat.color.set(dark ? darkColor : color);
      wMat.userData.theme(Boolean(scene.userData.dark));
      wire = new THREE.LineSegments(wGeom, wMat);
      mesh.add(wire);
    }
    function update(heightFn) {
      const attr = geom.attributes.position;
      for (let iz = 0; iz <= nz; iz++) {
        const z = mix(zRange[0], zRange[1], iz / nz);
        for (let ix = 0; ix <= nx; ix++) {
          const x = mix(xRange[0], xRange[1], ix / nx);
          attr.setY(iz * (nx + 1) + ix, heightFn(x, z, ix / nx, iz / nz));
        }
      }
      attr.needsUpdate = true;
      geom.computeVertexNormals();
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
    }
    return { mesh, wire, material: mat, update };
  }
  function ribbon({ segments = 96, parent = scene, color = coral, darkColor = paperDark.hatch,
    opacity = 0.85, fillOpacity = 0.22 } = {}) {
    const stripGeom = new THREE.BufferGeometry();
    const stripPos = new Float32Array((segments + 1) * 2 * 3);
    const stripIdx = [];
    for (let i = 0; i < segments; i++) {
      const a = 2 * i, b = a + 1, c = a + 2, d = a + 3;
      stripIdx.push(a, c, b, b, c, d);
    }
    stripGeom.setAttribute('position', new THREE.BufferAttribute(stripPos, 3));
    stripGeom.setIndex(stripIdx);
    const stripMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: fillOpacity, side: THREE.DoubleSide, depthWrite: false });
    stripMat.userData.theme = dark => stripMat.color.set(dark ? darkColor : color);
    stripMat.userData.theme(Boolean(scene.userData.dark));
    const strip = new THREE.Mesh(stripGeom, stripMat);
    strip.frustumCulled = false;
    const edgeGeom = new THREE.BufferGeometry();
    const edgePos = new Float32Array((segments + 1) * 3);
    edgeGeom.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
    const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    edgeMat.userData.theme = dark => edgeMat.color.set(dark ? darkColor : color);
    edgeMat.userData.theme(Boolean(scene.userData.dark));
    const lineObj = new THREE.Line(edgeGeom, edgeMat);
    lineObj.frustumCulled = false;
    parent.add(strip, lineObj);
    function update(tipFn, baseFn = null, activeOpacity = opacity) {
      stripMat.opacity = fillOpacity * activeOpacity;
      edgeMat.opacity = activeOpacity;
      strip.visible = lineObj.visible = activeOpacity > 0.002;
      if (!strip.visible) return;
      const sa = stripGeom.attributes.position;
      const ea = edgeGeom.attributes.position;
      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const tip = tipFn(u, i);
        const base = baseFn ? baseFn(u, i) : [tip[0], 0, tip[2]];
        sa.setXYZ(2 * i, base[0], base[1], base[2]);
        sa.setXYZ(2 * i + 1, tip[0], tip[1], tip[2]);
        ea.setXYZ(i, tip[0], tip[1], tip[2]);
      }
      sa.needsUpdate = true;
      ea.needsUpdate = true;
      stripGeom.computeBoundingBox();
      edgeGeom.computeBoundingBox();
    }
    return { strip, line: lineObj, update };
  }
  function clipPlane({ axis = 'x', initial = 0, size = [2.6, 2.4], parent = scene, color = coral } = {}) {
    const normal = vec(axis === 'x' ? -1 : 0, axis === 'y' ? -1 : 0, axis === 'z' ? -1 : 0);
    const plane = new THREE.Plane(normal, initial);
    const frameGeom = new THREE.EdgesGeometry(new THREE.PlaneGeometry(size[0], size[1]));
    const frameMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72 });
    frameMat.userData.theme = dark => frameMat.color.set(dark ? paperDark.hatch : color);
    frameMat.userData.theme(Boolean(scene.userData.dark));
    const frame = new THREE.LineSegments(frameGeom, frameMat);
    if (axis === 'x') frame.rotation.y = Math.PI / 2;
    else if (axis === 'y') frame.rotation.x = Math.PI / 2;
    const fillPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })
    );
    fillPlane.userData.theme = dark => fillPlane.material.color.set(dark ? paperDark.hatch : color);
    fillPlane.userData.theme(Boolean(scene.userData.dark));
    frame.add(fillPlane);
    parent.add(frame);
    function setPosition(val, visible = true) {
      plane.constant = val;
      frame.visible = visible;
      if (axis === 'x') frame.position.x = val;
      else if (axis === 'y') frame.position.y = val;
      else frame.position.z = val;
    }
    setPosition(initial, true);
    return { plane, frame, setPosition };
  }
  function dragHandle(mesh, { planeNormal = [0, 1, 0], planePoint = [0, 0, 0], onStart, onDrag, onEnd } = {}) {
    handleMeshes.add(mesh);
    const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
    const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(vec(...planeNormal).normalize(), vec(...planePoint));
    const hitVec = vec(0, 0, 0), startVec = vec(0, 0, 0);
    let activeId = null;
    if (mesh.geometry) {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const r = mesh.geometry.boundingSphere?.radius ?? 0.14;
      const hitProxy = new THREE.Mesh(
        new THREE.SphereGeometry(r * 2.2, 10, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      mesh.add(hitProxy);
      const ringGeo = new THREE.RingGeometry(r * 1.28, r * 1.56, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: ink, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false });
      ringMat.userData.theme = dark => ringMat.color.set(dark ? '#FAF6EE' : ink);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      mesh.add(ringMesh);
    }
    const projectToPlane = e => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pt.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height);
      ray.setFromCamera(pt, camera);
      return ray.ray.intersectPlane(dragPlane, hitVec) ? hitVec.clone() : null;
    };
    const isVisible = isObjectVisible;
    const hitsHandle = e => {
      if (!isVisible(mesh)) return false;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      pt.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height);
      scene.updateMatrixWorld();
      ray.setFromCamera(pt, camera);
      return ray.intersectObject(mesh, true).length > 0;
    };
    const onDown = e => {
      if (e.button !== 0 || !hitsHandle(e)) return;
      const hit = projectToPlane(e);
      if (!hit) return;
      activeId = e.pointerId;
      startVec.copy(hit);
      orbit.enabled = false;
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture?.(activeId);
      e.stopPropagation();
      onStart?.(hit);
      notifyWake();
    };
    const onMove = e => {
      if (activeId !== e.pointerId) {
        if (activeId === null && !e.buttons && e.pointerType !== 'touch') {
          if (hitsHandle(e)) canvas.style.cursor = 'grab';
          else if (canvas.style.cursor === 'grab') canvas.style.cursor = '';
        }
        return;
      }
      const hit = projectToPlane(e);
      if (hit) {
        onDrag?.(hit, startVec);
        notifyWake();
      }
    };
    const onUp = e => {
      if (activeId !== e.pointerId) return;
      if (canvas.hasPointerCapture?.(activeId)) canvas.releasePointerCapture(activeId);
      activeId = null;
      orbit.enabled = true;
      canvas.style.cursor = '';
      onEnd?.();
      notifyWake();
    };
    canvas.addEventListener('pointerdown', onDown, { capture: true, signal: stageAbort.signal });
    window.addEventListener('pointermove', onMove, { signal: stageAbort.signal });
    window.addEventListener('pointerup', onUp, { signal: stageAbort.signal });
    window.addEventListener('pointercancel', onUp, { signal: stageAbort.signal });
    return () => {
      handleMeshes.delete(mesh);
      canvas.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }
  function measure3D() {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    scene.traverse(obj => {
      if (!obj.visible || obj === grid || obj.geometry === shadowGeo) return;
      if (obj.isMesh && obj.geometry) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
          tmp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          box.union(tmp);
        }
      }
    });
    if (box.isEmpty()) return { spanX: 0, spanY: 0, spanZ: 0, aspect3D: 0, projection: projMode };
    const size = box.getSize(new THREE.Vector3());
    return {
      spanX: Number(size.x.toFixed(3)),
      spanY: Number(size.y.toFixed(3)),
      spanZ: Number(size.z.toFixed(3)),
      aspect3D: Number((size.y / Math.max(1e-4, Math.hypot(size.x, size.z))).toFixed(3)),
      projection: projMode,
    };
  }
  let compassEl = null, compassCfg = null;
  const invCamQuat = new THREE.Quaternion(), axisVec = vec(0, 0, 0);
  function updateCompass() {
    if (!compassEl || !compassCfg) return;
    invCamQuat.copy(camera.quaternion).invert();
    const cx = 28, cy = 28, r = 15;
    const dirs = compassCfg.mode === 'board'
      ? [
          { v: [0, 0, -1], label: compassCfg.labels[0] ?? '上', cls: 'is-accent' },
          { v: [1, 0, 0], label: compassCfg.labels[1] ?? '右', cls: '' },
          { v: [0, 0, 1], label: compassCfg.labels[2] ?? '下', cls: '' },
          { v: [-1, 0, 0], label: compassCfg.labels[3] ?? '左', cls: '' },
        ]
      : [
          { v: [1, 0, 0], label: compassCfg.labels[0] ?? 'x', cls: 'is-accent' },
          { v: [0, 1, 0], label: compassCfg.labels[1] ?? 'y', cls: '' },
          { v: [0, 0, 1], label: compassCfg.labels[2] ?? 'z', cls: '' },
        ];
    const svg = compassEl.firstElementChild;
    svg.replaceChildren();
    const ns = 'http://www.w3.org/2000/svg';
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', cx); circle.setAttribute('cy', cy); circle.setAttribute('r', '2');
    circle.setAttribute('class', 'cb-compass-origin');
    svg.append(circle);
    for (const d of dirs) {
      axisVec.set(...d.v).applyQuaternion(invCamQuat);
      const ex = cx + axisVec.x * r, ey = cy - axisVec.y * r;
      const lineEl = document.createElementNS(ns, 'line');
      lineEl.setAttribute('x1', cx); lineEl.setAttribute('y1', cy);
      lineEl.setAttribute('x2', ex.toFixed(1)); lineEl.setAttribute('y2', ey.toFixed(1));
      lineEl.setAttribute('class', 'cb-compass-arm ' + d.cls);
      const txt = document.createElementNS(ns, 'text');
      const tx = cx + axisVec.x * (r + 8), ty = cy - axisVec.y * (r + 8);
      txt.setAttribute('x', tx.toFixed(1)); txt.setAttribute('y', (ty + 3).toFixed(1));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('class', 'cb-compass-label ' + d.cls);
      txt.textContent = d.label;
      svg.append(lineEl, txt);
    }
  }
  function compass(opts = {}) {
    if (opts === false) {
      if (compassEl) compassEl.hidden = true;
      return {
        setVisible(v) { if (compassEl) compassEl.hidden = !v; },
        update(next = {}) { compass(next); },
        dispose() { compassEl?.remove(); compassEl = null; compassCfg = null; },
      };
    }
    const mode = opts.mode ? (opts.mode === 'board' ? 'board' : 'axes') : (compassCfg?.mode ?? 'axes');
    const labels = opts.labels ?? compassCfg?.labels ?? [];
    compassCfg = { mode, labels };
    if (!compassEl) {
      compassEl = document.createElement('div');
      compassEl.className = 'cb-compass';
      compassEl.setAttribute('aria-hidden', 'true');
      compassEl.innerHTML = '<svg viewBox="0 0 56 56" width="56" height="56"></svg>';
      host.append(compassEl);
    }
    compassEl.hidden = opts.visible === false;
    if (!compassEl.hidden) updateCompass();
    return {
      setVisible(v) { if (compassEl) { compassEl.hidden = !v; if (v) updateCompass(); } },
      update(next = {}) { compass(next); },
      dispose() { compassEl?.remove(); compassEl = null; compassCfg = null; },
    };
  }
  function render() { renderer.render(scene, camera); updateCompass(); }
  function theme(dark) {
    scene.userData.dark = dark;
    grid.material.opacity = dark ? .33 : .19;
    line.color.set(dark ? '#C8B9A6' : ink);
    ghostEdge.color.set(dark ? '#74B5D6' : '#2E6480');
    ghostFill.color.copy(ghostEdge.color);
    for (const mat of materials) mat.userData.theme(dark);
    scene.traverse(obj => obj.userData.theme?.(dark));
    moved = true;
    notifyWake();
  }
  function dispose() {
    stageAbort.abort(); observer.disconnect(); orbit.dispose(); wakeListeners.clear();
    dprMedia?.removeEventListener('change', onDprChange); dprMedia = null;
    const assets = new Set([...materials, line, ghostFill, ghostEdge, shadowMap, shadowGeo]);
    scene.traverse(o => {
      if (o.geometry) assets.add(o.geometry);
      for (const mat of [].concat(o.material ?? [])) {
        assets.add(mat);
        if (mat.map) assets.add(mat.map);
      }
    });
    assets.forEach(a => a.dispose());
    renderer.dispose(); canvas.remove(); notes.forEach(note => note.remove()); noteOverflow?.remove(); compassEl?.remove();
    handleMeshes.clear();
    picks.forEach(controller => controller.abort());
  }
  return {
    get scene() { return scene; }, get camera() { return camera; }, renderer, canvas, orbit, dpr, line, ghostFill, ghostEdge, grid,
    material, arc, carrier, bar, surface, ribbon, clipPlane, dragHandle, compass, pick, projectNotes, getHandleScreenRects,
    solid, glass, dashed, vector, dropShadow, view, focusOn, flyTo, setHomePose, setCamera, getCamera, setProjection, getProjection, measure3D, allowPerspective,
    stepCamera, projectNote, render, theme, dispose,
    onNeedFrame: onNeedFrameSubscribe,
    get cameraMoving() { return cameraMove !== null; },
    get active() { return cameraMove !== null || orbiting || moved; },
    markDirty() { moved = true; notifyWake(); },
  };
}

function printFill(dpr, { space = 'screen', contourStep = 0 } = {}) {
  const worldSpace = space === 'world';
  return new THREE.ShaderMaterial({
    transparent: true, clipping: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    uniforms: { cap: { value: new THREE.Color() }, side: { value: new THREE.Color() },
      ink: { value: new THREE.Color(ink) }, hatch: { value: new THREE.Color() },
      alpha: { value: 1 }, contourStep: { value: contourStep }, dpr },
    vertexShader: `varying vec3 nEye;
      ${worldSpace ? 'varying vec3 vWorldPos, vWorldNorm;' : ''}
      #include <clipping_planes_pars_vertex>
      void main(){
        nEye = normalMatrix * normal;
        ${worldSpace ? 'vec4 wp = modelMatrix * vec4(position, 1.); vWorldPos = wp.xyz; vWorldNorm = normalize(mat3(modelMatrix) * normal);' : ''}
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `varying vec3 nEye; uniform vec3 cap, side, ink, hatch; uniform float dpr, alpha, contourStep;
      ${worldSpace ? 'varying vec3 vWorldPos, vWorldNorm;' : ''}
      #include <clipping_planes_pars_fragment>
      void main(){
        #include <clipping_planes_fragment>
        vec3 n = normalize(nEye);
        ${worldSpace ? `
        vec3 wn = abs(normalize(vWorldNorm));
        float u = wn.y > 0.6 ? (vWorldPos.x - vWorldPos.z) : (wn.x > wn.z ? (vWorldPos.z - vWorldPos.y) : (vWorldPos.x - vWorldPos.y));
        float d = abs(fract(u * 4.5 + 0.5) - 0.5) * 6.;
        float line = 1. - smoothstep(.36, .85, d);
        float cLine = contourStep > 0. ? (1. - smoothstep(.04, .10, abs(fract(vWorldPos.y / contourStep + .5) - .5))) : 0.;
        vec3 wall = mix(ink, mix(side, hatch, max(line * 0.72, cLine * 0.85)), smoothstep(-.18, .12, n.x));
        vec3 c = mix(wall, mix(cap, hatch, cLine * 0.65), smoothstep(.55, .72, (n * mat3(viewMatrix)).y));
        ` : `
        float d = abs(fract((gl_FragCoord.x-gl_FragCoord.y)*0.7071/(6.*dpr)+0.5)-0.5)*6.;
        float line = 1.-smoothstep(.32,.32+.95/dpr,d);
        vec3 wall = mix(ink, mix(side,hatch,line), smoothstep(-.056,-.044,n.x));
        vec3 c = mix(wall,cap,smoothstep(.624,.636,(n * mat3(viewMatrix)).y));
        `}
        gl_FragColor = vec4(c,alpha);
        #include <colorspace_fragment>
      }`,
  });
}

function tileLabel(text, hazard, anisotropy) {
  return createTextPlate('s', { sub: text, anisotropy, color: hazard ? paper : ink,
    darkColor: hazard ? paper : '#EFE6D8' });
}

export class JoinedArc extends THREE.Curve {
  constructor(first, second, split, firstEnd = 1) {
    super();
    Object.assign(this, { first, second, split, firstEnd });
  }
  getPoint(t, out) {
    if (t < this.split) return this.first.getPoint(t / this.split * this.firstEnd, out);
    return this.second.getPoint((t - this.split) / (1 - this.split), out);
  }
}

function pathFor(edge, states, actions) {
  const p = states[edge.from], q = states[edge.to];
  const start = vec(p.x+.12, .30, p.z-.26), end = vec(q.x+.12, .30, q.z-.26);
  const mid = start.clone().lerp(end, .5);
  mid.y += 2.28;
  const bounce = edge.kind === 'wall' || edge.kind === 'boundary';
  if (bounce) {
    const [dx, dz] = actions[edge.action];
    const contact = vec(dx ? p.x+dx*.83 : start.x, 1.11, dz ? p.z+dz*.83 : start.z);
    const high = start.clone().lerp(contact, .43); high.y = 1.71;
    const low = end.clone().lerp(contact, .55); low.y = 1.17;
    return new JoinedArc(new THREE.QuadraticBezierCurve3(start,high,contact),
      new THREE.QuadraticBezierCurve3(contact,low,end),.5);
  }
  if (edge.kind === 'stay') return new THREE.CubicBezierCurve3(start,
    start.clone().add(vec(-1.35, 1.8, -.6)), end.clone().add(vec(.8, 1.55, -.9)), end);
  const main = new THREE.QuadraticBezierCurve3(start, mid, end);
  if (edge.kind !== 'wind') return main;

  // A common launch tangent keeps the two masses together before the gust.
  const split = .30;
  const ordinary = pathFor({ ...edge, kind:edge.parentKind,
    to:edge.parentKind === 'wall' ? edge.from : edge.from+1 }, states, actions);
  const fork = ordinary.getPoint(split);
  const tangent = ordinary.getPoint(split+.001).sub(ordinary.getPoint(split-.001)).multiplyScalar(500);
  const control = fork.clone().addScaledVector(tangent, (1-split)/2);
  return new JoinedArc(ordinary, new THREE.QuadraticBezierCurve3(fork,control,end), split, split);
}

export function createCoralBoard(host, states, actions, { onHoverState, onSelectState, onOrbitStart, safeTopRatio = 0, safeBottomRatio = 0 } = {}) {
  const stage = createCoralStage(host, {
    ariaLabel: '立体网格，可拖动旋转或使用视角按钮', onOrbitStart, safeTopRatio, safeBottomRatio,
  });
  stage.compass({ mode: 'board', labels: ['上', '右', '下', '左'] });
  const { scene, renderer, solid, line } = stage;
  const box = new THREE.BoxGeometry(), cylinder = new THREE.CylinderGeometry(.5, .5, 1, 32);
  const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true });
  const block = stage.material();
  const fill = stage.material('puck');
  const platform = solid(scene, box, block);
  platform.position.y = -.30; platform.scale.set(6.66, .27, 6.66);
  const ringGeometry = new THREE.RingGeometry(.47, .51, 60);
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, .14); arrowShape.lineTo(.09, -.06); arrowShape.lineTo(0, -.01); arrowShape.lineTo(-.09, -.06); arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  arrowGeo.rotateX(-Math.PI / 2);
  const stayGeo = new THREE.RingGeometry(.055, .09, 20);
  stayGeo.rotateX(-Math.PI / 2);
  const actionAngles = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
  const tiles = states.map((s, i) => {
    const group = new THREE.Group(); group.position.set(s.x, 0, s.z); scene.add(group);
    const material = stage.material(s.hazard ? 'hazard' : 'paper');
    const tile = solid(group, box, material, line.clone());
    const bar = stage.bar({ parent: group, geom: box, paint: stage.material('paper'), outline: line.clone(), x: .12, z: -.26 });
    tile.userData.state = bar.mesh.userData.state = i;
    const label = tileLabel(String(s.id), s.hazard, renderer.capabilities.getMaxAnisotropy());
    group.add(label);
    const ring = new THREE.Mesh(ringGeometry, basic(coral));
    ring.userData.theme = dark => ring.material.color.set(dark ? paperDark.hatch : coral);
    ring.material.depthWrite = false; ring.renderOrder = 4;
    ring.rotation.x = -Math.PI / 2; group.add(ring);
    const policyGroup = new THREE.Group();
    const policyColor = s.hazard ? paper : ink;
    const policyDark = s.hazard ? paper : '#EFE6D8';
    const makeGlyph = geo => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: policyColor, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 5;
      m.userData.theme = dark => m.material.color.set(dark ? policyDark : policyColor);
      m.visible = false;
      policyGroup.add(m);
      return m;
    };
    const policyArrows = [makeGlyph(arrowGeo), makeGlyph(arrowGeo)];
    const policyStay = makeGlyph(stayGeo);
    group.add(policyGroup);
    // The flag marks the goal independently of the policy's absorbing self-loop.
    const markers = [];
    if (i === states.length - 1) {
      const pole = solid(group, cylinder, basic(ink), tile.children[0].material);
      pole.position.set(.94, .81, -.88); pole.scale.set(.045, 1.10, .045);
      const flag = solid(group, box, basic(coral), tile.children[0].material);
      flag.position.set(.76, 1.19, -.88); flag.scale.set(.36, .31, .055);
      pole.userData.theme = dark => pole.material.color.set(dark ? '#C8B9A6' : ink);
      flag.userData.theme = dark => flag.material.color.set(dark ? paperDark.hatch : coral);
      markers.push(pole,flag);
    }
    return { tile, bar, label, ring, group, markers, policyGroup, policyArrows, policyStay };
  });
  stage.pick(tiles.flatMap(t => [t.tile, t.bar.mesh]), {
    onHover: obj => onHoverState?.(obj?.userData.state ?? -1),
    onSelect: obj => onSelectState?.(obj.userData.state),
  });
  const routes = new Map();
  function route(edge) {
    if (routes.has(edge.key)) return routes.get(edge.key);
    const curve = pathFor(edge, states, actions);
    const lengths = curve.getLengths();
    const totalLength = Math.max(1e-6, curve.getLength());
    const arc = stage.arc(curve);
    const carrier = stage.carrier(cylinder, { paint: fill });
    const frame = new THREE.LineSegments(platform.children[0].geometry, new THREE.LineBasicMaterial({
      color: '#FE684C', transparent: true, depthTest: false, depthWrite: false }));
    frame.renderOrder = 7;
    const [dx, dz] = actions[edge.action];
    const s = states[edge.from];
    frame.position.set(s.x + dx * 1.04, .77, s.z + dz * 1.04);
    frame.scale.set(dx ? .055 : 1.26, 1, dz ? .055 : 1.26);
    scene.add(frame);
    const item = { curve, lengths, totalLength, arc, carrier, frame };
    routes.set(edge.key, item); return item;
  }
  const position = vec(0,0,0), focusWorld = vec(0,0,0), otherWorld = vec(0,0,0);
  const focusNdc = vec(0,0,0), otherNdc = vec(0,0,0), camForward = vec(0,0,0);
  function draw(data, now, changed) {
    const camMoved = stage.stepCamera(now);
    if (!camMoved && !changed) return false;
    const index = data.tiles.findIndex(v => v.focus > .5);
    let hasFocus = false;
    if (index >= 0) {
      hasFocus = true;
      const fs = states[index], fv = data.tiles[index];
      focusWorld.set(fs.x + .12, .30 + fv.dip + 1.15 * fv.lift + .86 * fv.mass, fs.z - .26);
      focusNdc.copy(focusWorld).project(stage.camera);
      stage.camera.getWorldDirection(camForward);
    }
    tiles.forEach(({ group, tile, bar, label, ring, markers, policyGroup, policyArrows, policyStay }, i) => {
      const v = data.tiles[i], h = .46 + 1.15 * v.lift, top = h - .16;
      group.position.y = v.dip;
      tile.position.y = h / 2 - .16; tile.scale.set(2.04,h,2.04);
      tile.material.uniforms.alpha.value = v.alpha;
      tile.children[0].material.opacity = v.alpha;
      for (const marker of markers) marker.material.opacity = v.alpha;
      label.position.set(-.42, top + .012, .60); label.material.opacity = v.alpha;
      policyGroup.position.set(.58, top + .014, .58);
      policyArrows.forEach(a => { a.visible = false; });
      policyStay.visible = false;
      if (Array.isArray(v.policy)) {
        const dirs = v.policy.filter(p => p.action < 4 && p.prob > .01).slice(0, 2);
        dirs.forEach((p, idx) => {
          const m = policyArrows[idx];
          m.visible = true;
          m.rotation.y = actionAngles[p.action];
          const spread = dirs.length > 1 ? .13 : 0;
          const [dx, dz] = actions[p.action] ?? [0, 0];
          m.position.set(dx * spread, 0, dz * spread);
          m.scale.setScalar(.72 + .28 * p.prob);
          m.material.opacity = v.alpha * .78;
        });
        const stay = v.policy.find(p => p.action === 4 && p.prob > .01);
        if (stay && !dirs.length) {
          policyStay.visible = true;
          policyStay.material.opacity = v.alpha * .72;
        }
      }
      bar.update(v.mass, v.base, top);
      let barAlpha = v.alpha;
      if (hasFocus && i !== index && v.mass > 0.25) {
        otherWorld.set(states[i].x + .12, top + .86 * v.mass, states[i].z - .26);
        const closer = otherWorld.clone().sub(focusWorld).dot(camForward) < -0.15;
        if (closer) {
          otherNdc.copy(otherWorld).project(stage.camera);
          if (Math.hypot(otherNdc.x - focusNdc.x, otherNdc.y - focusNdc.y) < 0.26) {
            barAlpha = Math.min(barAlpha, 0.34);
          }
        }
      }
      bar.mesh.material.uniforms.alpha.value = barAlpha;
      bar.mesh.children[0].material.opacity = barAlpha;
      ring.position.set(.12,top+.022,-.26); ring.scale.setScalar(1.28 + v.ring * .69);
      ring.material.opacity = Math.max(v.focus, v.ring);
      ring.visible = ring.material.opacity > .001;
    });
    const live = new Set(data.routes.map(e => e.key));
    for (const [key, r] of routes) {
      if (!live.has(key)) for (const mesh of [r.arc.tube, r.arc.tip, r.carrier.mesh, r.carrier.shadow, r.frame]) mesh.visible = false;
    }
    const notes = [];
    const edgeNotes = [];
    for (const e of data.routes) {
      const { curve, lengths, totalLength, arc, carrier, frame } = route(e);
      const source = data.tiles[e.from], destination = data.tiles[e.to];
      const floorLift = tile => 1.15 * tile.lift + tile.dip;
      const sourceLift = floorLift(source) + 1.72 * source.mass;
      const destLift = floorLift(destination) + 1.72 * destination.mass;
      arc.update(e.draw, e.opacity, sourceLift, destLift);
      curve.getPoint(e.flight, position);
      // Preserve the shared time parameter of the wind branch at launch.
      const j = e.flight * (lengths.length - 1);
      const distance = mix(lengths[Math.floor(j)], lengths[Math.ceil(j)], j % 1) / totalLength;
      const size = Math.cbrt(Math.max(0, e.load));
      position.y += mix(sourceLift, destLift, distance) + .245 * size;
      carrier.update(position, size, .30 + mix(floorLift(source), floorLift(destination), distance));
      frame.visible = e.impact > .001; frame.material.opacity = e.impact;
      if (e.flight >= 0.22 && e.flight <= 0.78 && e.load >= 0.05 && e.opacity > 0.25 && edgeNotes.length < 3) {
        edgeNotes.push({ pos: [position.x, position.y + 0.34, position.z], text: e.load.toFixed(2), kind: 'edge', alpha: e.opacity });
      }
    }
    stage.render();
    const tile = states[data.end];
    if (index >= 0) {
      const s = states[index], v = data.tiles[index];
      const fmt = n => String(Number(n.toPrecision(6)));
      const diff = v.mass - v.base;
      const sign = diff > 1e-9 ? '+' : diff < -1e-9 ? '−' : '';
      const text = data.ghostActive
        ? 's' + s.id + ' · ' + fmt(v.mass) + '（对照 ' + fmt(v.base) + '，Δ ' + sign + fmt(Math.abs(diff)) + '）'
        : 's' + s.id + ' · 柱中概率 ' + String(Number(v.mass.toPrecision(15)));
      notes.push({ pos: [s.x+.12, .59+v.dip+1.15*v.lift+1.72*v.mass, s.z-.26], text });
    }
    notes.push({ pos: [tile.x+.12, .88 + 1.72*data.tiles[data.end].mass + 1.15*data.tiles[data.end].lift, tile.z-.26],
      text: data.note, alpha: data.noteAlpha });
    notes.push(...edgeNotes);
    stage.projectNotes(notes);
    return true;
  }
  return {
    draw, view: stage.view, focusOn: stage.focusOn, setCamera: stage.setCamera, getCamera: stage.getCamera, stage,
    get cameraMoving() { return stage.cameraMoving; },
    get active() { return stage.active; },
    theme(dark) {
      stage.theme(dark);
      for (const { tile, bar } of tiles) {
        tile.children[0].material.color.copy(line.color);
        bar.mesh.children[0].material.color.copy(line.color);
      }
    },
    dispose: stage.dispose,
  };
}

// Book specs are trusted authored HTML. Render only delimited text nodes so
// controls, event targets and the accessible MathML survive later updates.
export function enhanceScrollables(container, rootHost, signal) {
  let dialog = null;
  const update = el => {
    const maxScroll = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 2;
    const right = maxScroll - el.scrollLeft > 2;
    el.classList.toggle('has-overflow-left', left);
    el.classList.toggle('has-overflow-right', right);
    if (el._cbBar) el._cbBar.hidden = maxScroll <= 2;
  };
  const ro = new ResizeObserver(entries => { for (const entry of entries) update(entry.target); });
  signal?.addEventListener('abort', () => { ro.disconnect(); dialog?.remove(); }, { once: true });
  for (const el of container.querySelectorAll('.cb-table, .katex-display')) {
    if (el.dataset.scrollEnhanced) continue;
    el.dataset.scrollEnhanced = '1';
    if (el.classList.contains('cb-table')) {
      const bar = document.createElement('div');
      bar.className = 'cb-table-bar';
      bar.hidden = true;
      bar.innerHTML = '<span class="cb-scroll-hint">← 左右滑动查看全部列 →</span><button type="button" class="cb-table-expand">展开全表 ⤢</button>';
      el._cbBar = bar;
      el.after(bar);
      bar.querySelector('.cb-table-expand').addEventListener('click', () => {
        if (!dialog) {
          dialog = document.createElement('dialog');
          dialog.className = 'cb-table-dialog';
          dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); }, { signal });
          (rootHost ?? document.body).append(dialog);
        }
        const clone = el.querySelector('table')?.cloneNode(true);
        dialog.replaceChildren();
        const head = document.createElement('div');
        head.className = 'cb-table-dialog-head';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '关闭 ✕';
        closeBtn.onclick = () => dialog.close();
        head.append(closeBtn);
        dialog.append(head);
        if (clone) dialog.append(clone);
        dialog.showModal();
      }, { signal });
    }
    el.addEventListener('scroll', () => update(el), { passive: true, signal });
    ro.observe(el);
    update(el);
  }
}

async function typeset(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (/\\[([]/.test(walker.currentNode.data)) nodes.push(walker.currentNode);
  if (!nodes.length) return;
  const { default: katex } = await import('katex');
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    let last = 0;
    for (const m of node.data.matchAll(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g)) {
      fragment.append(node.data.slice(last,m.index));
      const displayMode = m[2] !== undefined, span = document.createElement('span');
      katex.render(m[1] ?? m[2], span, {
        displayMode, throwOnError: true, output: 'htmlAndMathml',
        trust: ctx => ctx.command === '\\htmlClass' || ctx.command === '\\htmlData',
        strict: 'ignore',
      });
      fragment.append(span); last = m.index + m[0].length;
    }
    fragment.append(node.data.slice(last)); node.replaceWith(fragment);
  }
}

function blendFrame(a, b, f) {
  if (!Array.isArray(a?.tiles) || !Array.isArray(b?.tiles) || !Array.isArray(a?.routes) || !Array.isArray(b?.routes)) {
    return b;
  }
  const blend = (x, y, keys) => {
    const out = { ...y };
    for (const k of keys) out[k] = mix(x[k], y[k], f);
    return out;
  };
  const previous = new Map(a.routes.map(e => [e.key,e]));
  const routeKeys = ['opacity','draw','flight','load','impact'];
  const hidden = e => ({...e, opacity:0, load:0, impact:0});
  const routes = b.routes.map(e => {
    const old = previous.get(e.key); previous.delete(e.key);
    return blend(old ?? hidden(e),e,routeKeys);
  });
  for (const e of previous.values()) routes.push(blend(e, hidden(e),routeKeys));
  return {...b, routes, tiles:b.tiles.map((v,i) => blend(a.tiles[i],v,Object.keys(v))),
    airborne:mix(a.airborne,b.airborne,f), deckMass:mix(a.deckMass,b.deckMass,f),
    noteAlpha:b.noteAlpha*f};
}

export function mountCoralBook(root, spec) {
  root.classList.add('cb');
  const defaultLegend = Array.isArray(spec.legend) ? spec.legend : [];
  const ghostLegend = spec.ghostLegend ?? '对照参考';
  const ghostLabel = spec.ghostLabel ?? '显示对照';
  const initialPhaseLabel = spec.initialPhaseLabel ?? '00 初始状态';
  const timeMode = spec.timeMode === 'section-loop' ? 'section-loop' : 'cumulative';
  const trackLabel = spec.trackLabel ?? (timeMode === 'section-loop' ? '本节循环' : '演化进度');
  const hasCatalog = Boolean((Array.isArray(spec.coverage) && spec.coverage.length) || (spec.glossary && Object.keys(spec.glossary).length));
  const chaptersHtml = Array.isArray(spec.chapters) && spec.chapters.length > 1
    ? `<select class="cb-chapters" aria-label="切换章节">${spec.chapters.map(c =>
        `<option value="${c.href}"${c.active ? ' selected' : ''}>${c.title}</option>`).join('')}</select>`
    : `<span class="cb-breadcrumb">${spec.breadcrumb}</span>`;
  root.innerHTML = `<header class="cb-top"><b class="cb-brand"><span class="cb-cube" aria-hidden="true">⬢</span> Dimensify</b>
    ${chaptersHtml}<nav aria-label="章节跳转"></nav>
    <button type="button" class="cb-resume-follow" hidden title="恢复随正文滚动同步">恢复跟随</button>
    <label class="cb-follow"><input type="checkbox" checked>跟随阅读</label>
    ${hasCatalog ? '<button type="button" class="cb-cov-btn" aria-expanded="false">考点目录</button>' : ''}
    <button class="cb-theme" aria-label="切换深色主题" aria-pressed="false">◐</button></header>
    <div class="cb-layout"><article class="cb-reader" tabindex="0" aria-label="章节正文"><div class="cb-pages">
      <header class="cb-cover"><div class="cb-kicker">${spec.breadcrumb}</div><h1></h1>
      <p>${spec.intro}</p><small>${spec.source}</small></header>
      ${spec.sections.map(s => `<section data-section="${s.id}"><div class="cb-kicker">§ ${s.number}</div>
        <h2>${s.title}</h2>${s.html}</section>`).join('')}</div></article>
    <aside class="cb-stage" aria-label="三维交互图版"><header class="cb-stagehead"><div>
    <div class="cb-kicker cb-figure"></div><h2></h2><div class="cb-bridge" hidden></div></div>
    <div class="cb-stagehead-actions"><strong class="cb-phase"></strong><button type="button" class="cb-stage-size" aria-label="切换图版高度">收起</button></div></header>
    <div class="cb-cuebar" hidden role="tablist" aria-label="本节图版分拍"></div>
    <div class="cb-conditions" hidden></div>
    <div class="cb-viewport"><div class="cb-cameras" aria-label="相机视角"></div>
    <div class="cb-guide"></div></div>
    <output class="cb-formula-live" hidden></output>
    <div class="cb-chart-panel" hidden></div>
    <div class="cb-legend"><span class="cb-legend-items"></span>
    <span class="cb-ghost-key" hidden><i class="cb-key ghost"></i>${ghostLegend}</span>
    <output class="cb-mass"></output></div>
    <div class="cb-transport"><div class="cb-trackhead"><strong>${trackLabel}</strong><output class="cb-time"></output></div>
    <div class="cb-trackwrap"><input class="cb-timebar" type="range" min="0" step=".001" aria-label="${trackLabel}"><span class="cb-diverge-dot" hidden title="首次与对照产生差异"></span></div><div class="cb-ticks"></div>
    <div class="cb-buttons"><button class="cb-play"></button><button class="cb-replay">↺ 重播</button>
    <select class="cb-speed" aria-label="播放速度"><option value=".5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option></select>
    ${spec.chart ? '<button type="button" class="cb-chart-toggle" aria-pressed="false">曲线</button>' : ''}
    <button type="button" class="cb-pin-base" aria-pressed="false" hidden title="把当前参数保存为对照参考">设为对照</button>
    <label class="cb-ghost"><input type="checkbox">${ghostLabel}<span class="cb-ghost-desc">（默认）</span></label></div></div></aside></div>
    <div class="cb-cov-drawer" hidden></div>
    <div class="cb-popover" role="tooltip" hidden></div>`;
  const $ = q => root.querySelector(q);
  $('.cb-cover h1').textContent = spec.title;
  let hoveredState = -1, selectedState = -1;
  let apiRef = null;
  let scrollPaused = false, pausedAtSection = -1, pausedAtCue = '';
  const resumeFollowBtn = $('.cb-resume-follow');
  function pauseScrollFollow() {
    if (follow?.checked && !scrollPaused) {
      scrollPaused = true;
      pausedAtSection = active;
      pausedAtCue = activeCueId;
      if (resumeFollowBtn) resumeFollowBtn.hidden = false;
    }
  }
  function resumeScrollFollow() {
    scrollPaused = false;
    pausedAtSection = -1;
    pausedAtCue = '';
    if (resumeFollowBtn) resumeFollowBtn.hidden = true;
    sectionAtReadingLine(true);
  }
  const reader = $('.cb-reader'), pane = $('.cb-viewport'), stage = spec.createStage(pane, {
    onHoverState(index) { hoveredState = index; syncSelection(); },
    onSelectState(index) { selectedState = index; syncSelection(); },
    onParamChange(patch) { apiRef?.setParams(patch); },
    onOrbitStart() { pauseScrollFollow(); },
  });
  const urlSearch = new URLSearchParams(window.location.search);
  try {
    const rawParams = urlSearch.get('params');
    const savedParams = !rawParams ? sessionStorage.getItem('dimensify:params') : rawParams;
    if (savedParams && stage.setParams) {
      const parsed = JSON.parse(savedParams);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) stage.setParams(parsed);
    }
  } catch {}
  const readerSections = [...reader.querySelectorAll('section[data-section]')];
  const cueEls = [...reader.querySelectorAll('[data-cue]')];
  const follow = $('.cb-follow input'), timeline = $('.cb-timebar'), ghostBox = $('.cb-ghost input');
  const playButton = $('.cb-play'), phaseEl = $('.cb-phase'), massEl = $('.cb-mass'), timeEl = $('.cb-time');
  const cuebarEl = $('.cb-cuebar'), trackTitleEl = $('.cb-trackhead strong');
  const conditionsEl = $('.cb-conditions'), formulaLiveEl = $('.cb-formula-live'), chartPanelEl = $('.cb-chart-panel');
  const chartToggleBtn = $('.cb-chart-toggle'), pinBaseBtn = $('.cb-pin-base'), divergeDotEl = $('.cb-diverge-dot');
  const popoverEl = $('.cb-popover'), bridgeEl = $('.cb-bridge'), legendItemsEl = $('.cb-legend-items'), legendEl = $('.cb-legend');
  const ghostDescEl = $('.cb-ghost-desc'), stageEl = $('.cb-stage'), stageSizeBtn = $('.cb-stage-size');
  const covBtn = $('.cb-cov-btn'), covDrawer = $('.cb-cov-drawer');
  let legendHasGhost = false;
  function renderLegend(items) {
    if (!legendItemsEl) return;
    const list = Array.isArray(items) ? items : defaultLegend;
    legendHasGhost = list.some(item => item.key === 'ghost');
    legendItemsEl.innerHTML = list.map(item => `<span><i class="cb-key ${item.key}"></i>${item.label}</span>`).join('');
    legendItemsEl.hidden = list.length === 0;
    const ghostKeyEl = $('.cb-ghost-key');
    if (ghostKeyEl) ghostKeyEl.hidden = !ghost || legendHasGhost;
    if (legendEl) legendEl.classList.toggle('is-empty', list.length === 0 && !ghost);
  }
  if (stage.pinBaseline && pinBaseBtn) pinBaseBtn.hidden = false;
  timeline.max = stage.duration;
  const stepDuration = stage.stepDuration ?? Math.min(1, stage.duration);
  const typesetDone = typeset(reader);
  const controller = new AbortController(), signal = controller.signal;
  const on = (target, type, fn) => target.addEventListener(type,fn,{signal});
  const button = (parent, text, fn) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    on(b,'click',fn); parent.append(b); return b;
  };
  let time = 0, action = null, playing = false, speed = 1, stopAt = stage.duration;
  let previous = null, lastTime = performance.now(), transition = null, seek = null, dirty = true;
  let active = -1, activeCueId = '', deferred = false, pointerDown = false, manualAction = false, frameId = 0;
  let binding, disposed = false, ghost = false, dark = false, activeView = '等轴';
  let chartOpen = Boolean(spec.chart && spec.chartDefaultOpen);
  if (chartToggleBtn) chartToggleBtn.setAttribute('aria-pressed', String(chartOpen));
  const cueMap = new Map();
  const sectionCues = spec.sections.map((s, sectionIdx) => {
    const list = Array.isArray(s.cues) ? s.cues : [];
    return list.map((c, cueIdx) => {
      const entry = { ...c, sectionIdx, sectionId: s.id, cueIdx };
      cueMap.set(c.id, entry);
      return entry;
    });
  });
  for (const el of cueEls) {
    const entry = cueMap.get(el.dataset.cue);
    if (!entry) continue;
    const h3 = el.querySelector('h3');
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'cb-cue-badge';
    badge.dataset.cueJump = entry.id;
    badge.textContent = `▶ ${entry.label}`;
    if (h3) h3.append(badge);
    else el.prepend(badge);
  }
  let lockedFocus = '', hoveredFocus = '';
  function syncFocus() {
    const id = hoveredFocus || lockedFocus;
    stage.setFocus?.(id);
    for (const el of reader.querySelectorAll('[data-focus]')) {
      el.classList.toggle('is-linked', Boolean(id) && el.dataset.focus === id);
    }
    dirty = true;
    schedule();
  }
  function sectionBounds(idx) {
    const cue = activeCueId ? cueMap.get(activeCueId) : null;
    if (cue && cue.sectionIdx === idx && Array.isArray(cue.timeRange) && cue.timeRange.length >= 2) {
      return [Number(cue.timeRange[0]), Number(cue.timeRange[1])];
    }
    const sec = spec.sections[idx];
    if (Array.isArray(sec?.timeRange) && sec.timeRange.length >= 2) {
      return [Number(sec.timeRange[0]), Number(sec.timeRange[1])];
    }
    const start = clamp(idx * stepDuration, 0, stage.duration);
    const end = clamp((idx + 1) * stepDuration, start, stage.duration);
    return [start, end];
  }
  renderLegend(defaultLegend);
  const chapterSelect = $('.cb-chapters');
  if (chapterSelect) on(chapterSelect, 'change', () => {
    try {
      if (stage.getParams) sessionStorage.setItem('dimensify:params', JSON.stringify(stage.getParams()));
    } catch {}
    if (chapterSelect.value) window.location.href = chapterSelect.value;
  });
  const nav = spec.sections.map((s,i) => button($('nav'),'§'+s.number,() => {
    manualAction = false;
    scrollPaused = false;
    if (resumeFollowBtn) resumeFollowBtn.hidden = true;
    const relativeTop = readerSections[i].getBoundingClientRect().top - reader.getBoundingClientRect().top;
    reader.scrollTo({top: reader.scrollTop + relativeTop - 16,behavior:'smooth'});
    setSection(i);
  }));
  if (resumeFollowBtn) on(resumeFollowBtn, 'click', resumeScrollFollow);
  if (stageSizeBtn && stageEl) {
    const sizeModes = ['default', 'compact', 'expanded'];
    const sizeLabels = { default: '收起', compact: '展开', expanded: '还原' };
    on(stageSizeBtn, 'click', () => {
      const cur = stageEl.dataset.stageSize || 'default';
      const next = sizeModes[(sizeModes.indexOf(cur) + 1) % sizeModes.length];
      stageEl.dataset.stageSize = next;
      stageSizeBtn.textContent = sizeLabels[next];
    });
  }
  function schedule() {
    if (disposed || frameId) return;
    lastTime = performance.now();
    frameId = requestAnimationFrame(tick);
  }
  const unsubWake = stage.board.stage?.onNeedFrame?.(schedule);
  let paneObserver = null;
  if (!unsubWake) {
    on(pane, 'pointerdown', schedule);
    on(pane, 'pointermove', e => { if (e.buttons) schedule(); });
    on(pane, 'wheel', schedule, { passive: true });
    paneObserver = new ResizeObserver(schedule);
    paneObserver.observe(pane);
  }
  on(document, 'visibilitychange', () => { if (!document.hidden) lastTime = performance.now(); });
  typesetDone.then(() => { if (!disposed) enhanceScrollables(reader, root, signal); });
  on(window, 'beforeprint', () => {
    if (previous) stage.board.draw(previous, performance.now(), true);
    const dataUrl = pane.querySelector('canvas')?.toDataURL('image/png');
    if (!dataUrl) return;
    let img = pane.querySelector('.cb-print-snapshot');
    if (!img) {
      img = document.createElement('img');
      img.className = 'cb-print-snapshot';
      img.alt = '立体图版快照';
      pane.prepend(img);
    }
    img.src = dataUrl;
  });
  on(window, 'afterprint', () => { pane.querySelector('.cb-print-snapshot')?.remove(); });
  function morph(duration = 450) {
    const ms = prefersReducedMotion() ? 0 : duration;
    if (previous && ms > 0) transition = { from:previous, start:performance.now(), duration: ms };
    dirty = true;
    schedule();
  }
  function setPlaying(value) {
    playing = value; lastTime = performance.now();
    playButton.textContent = playing ? 'Ⅱ 暂停' : '▶ 播放';
    playButton.setAttribute('aria-pressed',playing);
    if (playing) schedule();
  }
  function syncSelection() {
    const index = hoveredState >= 0 ? hoveredState : selectedState;
    stage.select?.(index);
    binding?.state?.(index);
    for (const el of reader.querySelectorAll('[data-sym-state]')) {
      el.classList.toggle('is-linked', Number(el.dataset.symState) === index);
    }
    dirty = true;
    schedule();
  }
  function updateDivergeDot() {
    if (!divergeDotEl) return;
    const step = ghost ? (spec.divergenceStep?.(stage.snapshot, stage.baselineSnapshot) ?? stage.divergenceStep?.()) : null;
    if (Number.isFinite(step) && step >= 0 && step <= stage.duration) {
      divergeDotEl.hidden = false;
      divergeDotEl.style.left = (100 * step / stage.duration) + '%';
      divergeDotEl.title = '首次与基线分叉：k = ' + step;
    } else {
      divergeDotEl.hidden = true;
    }
  }
  function renderConditions() {
    if (!conditionsEl) return;
    const secId = spec.sections[active]?.id;
    const hasCues = (sectionCues[active]?.length ?? 0) > 1;
    const matchesSection = item => {
      if (item.cue) return item.cue === activeCueId;
      if (Array.isArray(item.cues)) return item.cues.includes(activeCueId);
      if (hasCues && item.section) return false;
      if (!secId) return true;
      if (item.section) return item.section === secId;
      if (Array.isArray(item.sections)) return item.sections.includes(secId);
      return true;
    };
    const presets = (spec.presets ?? []).filter(matchesSection);
    const conds = (spec.activeConditions?.(stage.snapshot, stage.baselineSnapshot) ?? []).filter(matchesSection);
    const customBase = Boolean(stage.isCustomBaseline);
    if (!presets.length && !conds.length && !customBase) {
      conditionsEl.hidden = true;
      return;
    }
    conditionsEl.hidden = false;
    conditionsEl.replaceChildren();
    if (presets.length) {
      const group = document.createElement('div');
      group.className = 'cb-preset-group';
      for (const p of presets) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cb-preset-btn';
        b.textContent = p.label;
        b.setAttribute('aria-pressed', String(Boolean(p.active?.(stage.snapshot))));
        on(b, 'click', () => {
          pauseScrollFollow();
          api.setParams(p.patch);
          if (p.ghost !== undefined) setGhost(p.ghost);
          if (Number.isFinite(p.time)) travel(p.time, false);
        });
        group.append(b);
      }
      conditionsEl.append(group);
    }
    if (conds.length || customBase) {
      const chips = document.createElement('div');
      chips.className = 'cb-cond-chips';
      for (const c of conds) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cb-cond-chip';
        b.title = '点击还原此条件';
        renderFormattedText(b, c.label);
        b.append(document.createTextNode(' ×'));
        on(b, 'click', () => { if (c.reset) api.setParams(c.reset); });
        chips.append(b);
      }
      if (customBase) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cb-cond-chip is-base';
        b.textContent = '自选对照 ×';
        on(b, 'click', () => api.resetBaseline());
        chips.append(b);
      }
      if (conds.length > 1) {
        const r = document.createElement('button');
        r.type = 'button';
        r.className = 'cb-cond-reset';
        r.textContent = '↺ 全部复位';
        on(r, 'click', () => {
          const def = presets[0]?.patch;
          if (def) api.setParams(def);
          setGhost(false);
        });
        chips.append(r);
      }
      conditionsEl.append(chips);
    }
  }
  let chartMeta = null, lastChartKey = '', renderedChartTitle = '';
  const CHART_W = 360, CHART_H = 74, CHART_PAD_L = 34, CHART_PAD_R = 8, CHART_PAD_T = 10, CHART_PAD_B = 14;
  const CHART_PLOT_W = CHART_W - CHART_PAD_L - CHART_PAD_R;
  const fmtTick = v => String(Number(v.toPrecision(3)));
  function renderChart() {
    if (!chartPanelEl || !spec.chart) return;
    if (!chartOpen) {
      chartPanelEl.hidden = true;
      return;
    }
    const data = spec.chart(stage.snapshot, stage.baselineSnapshot, ghost);
    lastChartKey = `${active}:${activeCueId}:${previous?.step ?? ''}:${ghost}`;
    if (!data?.series?.length) {
      chartPanelEl.hidden = true;
      renderedChartTitle = '';
      return;
    }
    chartPanelEl.hidden = false;
    chartMeta = data;
    renderedChartTitle = data.title ?? '';
    const W = CHART_W, H = CHART_H, padL = CHART_PAD_L, padR = CHART_PAD_R, padT = CHART_PAD_T, padB = CHART_PAD_B;
    const plotW = CHART_PLOT_W, plotH = H - padT - padB;
    const n = Math.max(2, data.series[0].values.length);
    const yMin = Number.isFinite(data.yAxis?.min) ? data.yAxis.min : 0;
    const yMax = Number.isFinite(data.yAxis?.max) ? data.yAxis.max : 1;
    const yMid = (yMin + yMax) / 2;
    const ySpan = Math.max(1e-6, yMax - yMin);
    const xAt = i => padL + (i / (n - 1)) * plotW;
    const yAt = v => padT + (1 - clamp((v - yMin) / ySpan, 0, 1)) * plotH;
    const colors = ['var(--stripe)', 'var(--ink)', 'var(--muted)'];
    const paths = data.series.map((s, idx) => {
      const col = s.color ?? colors[idx % colors.length];
      const pts = s.values.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
      const basePts = ghost && s.baseValues
        ? `<polyline class="cb-chart-base" fill="none" stroke="${col === 'var(--stripe)' ? 'var(--ghost, #2E6480)' : col}" stroke-width="1.4" stroke-dasharray="3 3" points="${s.baseValues.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ')}" />`
        : '';
      return `${basePts}<polyline fill="none" stroke="${col}" stroke-width="2" points="${pts}" />`;
    }).join('');
    const legendHtml = data.series.map((s, idx) => {
      const col = s.color ?? colors[idx % colors.length];
      return `<span><i style="background:${col}"></i>${s.label}</span>`;
    }).join('');
    let headU = time / stage.duration;
    if (data.scrub && typeof data.scrub === 'object' && Number.isFinite(data.markerValue)) {
      const minV = Number(data.scrub.min ?? 0), maxV = Number(data.scrub.max ?? 1);
      headU = clamp((data.markerValue - minV) / Math.max(1e-6, maxV - minV), 0, 1);
    }
    const headX = xAt(headU * (n - 1));
    const ticks = Array.isArray(data.xAxis?.ticks) ? data.xAxis.ticks : [];
    const axisHtml = (data.xAxis?.label || ticks.length)
      ? `<div class="cb-chart-axis">${ticks.length ? `<div class="cb-chart-ticks" style="padding-left:${padL}px">${ticks.map(t => `<span>${t}</span>`).join('')}</div>` : ''}${data.xAxis?.label ? `<div class="cb-chart-xlabel">${data.xAxis.label}</div>` : ''}</div>`
      : '';
    const titleHtml = data.title ? `<span class="cb-chart-title">${data.title}</span>` : '';
    const noScrub = data.scrub === 'none';
    const yGuides = [yMax, yMid, yMin].map((val, idx) => {
      const gy = yAt(val).toFixed(1);
      const cls = idx === 2 ? '' : ' stroke-dasharray="2 3" opacity="0.45"';
      return `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="var(--rule)" stroke-width="1"${cls} />` +
        `<text class="cb-chart-ytick" x="${padL - 4}" y="${(Number(gy) + 3).toFixed(1)}" text-anchor="end">${fmtTick(val)}</text>`;
    }).join('');
    chartPanelEl.innerHTML = `<div class="cb-chart-legend">${titleHtml}${legendHtml}<span class="cb-chart-hover" aria-live="polite"></span></div>
      <svg class="cb-chart-svg${noScrub ? ' is-static' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${data.title ?? '演化曲线'}">
        ${yGuides}
        ${paths}
        ${noScrub ? '' : `<line class="cb-chart-head" x1="${headX.toFixed(1)}" y1="${padT - 2}" x2="${headX.toFixed(1)}" y2="${padT + plotH + 2}" stroke="var(--accent)" stroke-width="1.5" />`}
      </svg>${axisHtml}`;
  }
  function updateChartHead() {
    const head = chartPanelEl?.querySelector('.cb-chart-head');
    if (!head || !chartOpen) return;
    let u = time / stage.duration;
    if (chartMeta?.scrub && typeof chartMeta.scrub === 'object' && Number.isFinite(chartMeta.markerValue)) {
      const minV = Number(chartMeta.scrub.min ?? 0), maxV = Number(chartMeta.scrub.max ?? 1);
      u = clamp((chartMeta.markerValue - minV) / Math.max(1e-6, maxV - minV), 0, 1);
    }
    const x = (CHART_PAD_L + u * CHART_PLOT_W).toFixed(1);
    head.setAttribute('x1', x);
    head.setAttribute('x2', x);
  }
  function clearSelection() {
    hoveredState = selectedState = -1;
    syncSelection();
  }
  function demoAction(s,a,manual = true) {
    if (stage.allows && !stage.allows(s-1,a-1)) return;
    manualAction = manual; deferred = false; morph(190); seek = null; action = {from:s-1,action:a-1,u:0};
    clearSelection(); setPlaying(true);
  }
  function setTime(value) {
    if (!Number.isFinite(value)) return;
    transition = null;
    deferred = false; action = seek = null; stopAt = stage.duration;
    time = clamp(value,0,stage.duration); setPlaying(false); dirty = true;
    schedule();
  }
  function travel(value, auto, end = stage.duration) {
    morph(); action = null; clearSelection(); stopAt = end;
    if (prefersReducedMotion()) {
      time = clamp(value, 0, stage.duration);
      seek = null;
      setPlaying(auto);
      dirty = true;
      schedule();
      return;
    }
    setPlaying(false);
    seek = {from:time,to:value,start:performance.now(),auto};
    schedule();
  }
  function updateGhostDesc() {
    if (ghostDescEl) ghostDescEl.textContent = stage.isCustomBaseline ? '（自选）' : '（默认）';
  }
  function setGhost(value) {
    dirty = true; ghost = ghostBox.checked = Boolean(value);
    const ghostKeyEl = $('.cb-ghost-key');
    if (ghostKeyEl) ghostKeyEl.hidden = !ghost || legendHasGhost;
    updateGhostDesc();
    if (legendEl) legendEl.classList.toggle('is-empty', Boolean(legendItemsEl?.hidden) && !ghost);
    binding?.refresh?.(stage.snapshot, { ghost, baseline: stage.baselineSnapshot });
    updateDivergeDot();
    renderChart();
    schedule();
  }
  function setTheme(value) {
    dark = value === true || value === 'dark'; root.dataset.theme = dark ? 'dark' : 'light';
    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme) metaScheme.content = dark ? 'dark' : 'light';
    $('.cb-theme').setAttribute('aria-pressed',dark);
    $('.cb-theme').setAttribute('aria-label',dark ? '切换浅色主题' : '切换深色主题');
    stage.board.theme(dark); dirty = true;
    schedule();
  }
  function toggle() {
    seek = null;
    if (!playing && action?.u === 1) return demoAction(action.from+1,action.action+1);
    if (!playing && !action && time >= stopAt) {
      setTime(time >= stage.duration ? 0 : time);
    }
    setPlaying(!playing);
  }
  function guide() {
    deferred = false;
    if (!follow.checked || active < 0) return;
    const s = spec.sections[active];
    if (s.demo) demoAction(...s.demo, false);
    else travel(s.time ?? sectionBounds(active)[0], timeMode === 'section-loop' && Boolean(s.autoPlay));
  }
  function blocked() {
    return pointerDown || (manualAction && action && playing) || !!reader.querySelector('[data-cell]:hover');
  }
  function renderCuebar(index) {
    if (!cuebarEl) return;
    const list = sectionCues[index] ?? [];
    if (list.length <= 1) {
      cuebarEl.hidden = true;
      cuebarEl.replaceChildren();
      return;
    }
    cuebarEl.hidden = false;
    cuebarEl.replaceChildren();
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cb-cue-btn' + (c.parent ? ' is-sub' : '');
      b.dataset.cueBtn = c.id;
      b.setAttribute('role', 'tab');
      const isCur = c.id === activeCueId;
      b.setAttribute('aria-selected', String(isCur));
      if (isCur) b.setAttribute('aria-current', 'step');
      b.textContent = c.label;
      on(b, 'click', () => {
        scrollPaused = false;
        pausedAtSection = -1;
        pausedAtCue = '';
        if (resumeFollowBtn) resumeFollowBtn.hidden = true;
        const target = reader.querySelector(`[data-cue="${CSS.escape(c.id)}"]`);
        if (target) {
          const relTop = target.getBoundingClientRect().top - reader.getBoundingClientRect().top;
          reader.scrollTo({ top: reader.scrollTop + relTop - 16, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }
        setCue(c.id, { syncOnly: false, applyPatch: true });
      });
      cuebarEl.append(b);
    }
  }
  function setCue(cueId, { syncOnly = false, applyPatch = true, instantCamera = false } = {}) {
    const entry = cueId ? cueMap.get(cueId) : null;
    if (!entry) {
      activeCueId = '';
      for (const el of cueEls) {
        el.classList.remove('is-cue-active', 'is-cue-ancestor');
      }
      stage.setCue?.('');
      stage.board.stage?.setHomePose?.(null);
      if (trackTitleEl) trackTitleEl.textContent = trackLabel;
      renderConditions();
      renderChart();
      dirty = true;
      schedule();
      return;
    }
    if (active !== entry.sectionIdx) {
      setSection(entry.sectionIdx, true, { skipCue: true });
    }
    activeCueId = cueId;
    const activeEl = reader.querySelector(`[data-cue="${CSS.escape(cueId)}"]`);
    for (const el of cueEls) {
      const isAct = el === activeEl;
      const isAnc = Boolean(activeEl && !isAct && el.contains(activeEl));
      el.classList.toggle('is-cue-active', isAct);
      el.classList.toggle('is-cue-ancestor', isAnc);
    }
    if (cuebarEl) {
      for (const b of cuebarEl.querySelectorAll('[data-cue-btn]')) {
        const isAct = b.dataset.cueBtn === cueId;
        b.setAttribute('aria-selected', String(isAct));
        if (isAct) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      }
    }
    for (const jb of reader.querySelectorAll('[data-cue-jump]')) {
      jb.setAttribute('aria-pressed', String(jb.dataset.cueJump === cueId));
    }
    const sec = spec.sections[entry.sectionIdx];
    $('.cb-figure').textContent = '图 ' + sec.number;
    $('.cb-stagehead h2').textContent = entry.figure ?? sec.figure;
    $('.cb-guide').textContent = entry.guide ?? sec.guide;
    if (trackTitleEl) {
      trackTitleEl.textContent = (timeMode === 'section-loop' && entry.label)
        ? `${trackLabel} · ${entry.label}`
        : trackLabel;
    }
    if (stage.board.stage?.compass) {
      const comp = entry.compass !== undefined ? entry.compass : (sec.compass !== undefined ? sec.compass : spec.compass);
      if (comp !== undefined) {
        stage.board.stage.compass(comp === false ? false : { visible: true, ...comp });
      }
    }
    renderLegend(entry.legend ?? sec.legend ?? defaultLegend);
    stage.setCue?.(cueId);
    if (entry.camera) {
      stage.board.stage?.setHomePose?.(entry.camera);
      if (instantCamera) {
        stage.board.stage?.setCamera?.({ ...entry.camera, resetUser: true });
        syncCameraButtons('等轴');
      } else if (!syncOnly) {
        stage.board.stage?.flyTo?.(entry.camera, { force: applyPatch });
        syncCameraButtons('等轴');
      }
    } else {
      stage.board.stage?.setHomePose?.(null);
      if (instantCamera) {
        stage.board.stage?.setCamera?.({ resetUser: true });
        syncCameraButtons('等轴');
      } else if (!syncOnly && applyPatch) {
        stage.board.stage?.flyTo?.({}, { force: true });
        syncCameraButtons('等轴');
      }
    }
    if (!syncOnly && applyPatch) {
      if (entry.patch) {
        morph();
        stage.setParams?.(entry.patch);
        binding?.refresh?.(stage.snapshot, { ghost, baseline: stage.baselineSnapshot });
        updateDivergeDot();
      }
      if (typeof entry.ghost === 'boolean') setGhost(entry.ghost);
      else { renderConditions(); renderChart(); }
      if (Number.isFinite(entry.time)) {
        travel(entry.time, timeMode === 'section-loop' && Boolean(entry.autoPlay ?? sec.autoPlay));
      } else {
        dirty = true;
        schedule();
      }
    } else {
      renderConditions();
      renderChart();
      dirty = true;
      schedule();
    }
  }
  function setSection(index, syncOnly = false, { skipCue = false } = {}) {
    if (active === index) return;
    active = index;
    nav.forEach((b,i) => b.setAttribute('aria-current',i===index ? 'location' : 'false'));
    const section = spec.sections[index];
    $('.cb-figure').textContent = '图 ' + section.number;
    $('.cb-stagehead h2').textContent = section.figure; $('.cb-guide').textContent = section.guide;
    if (trackTitleEl) trackTitleEl.textContent = trackLabel;
    if (bridgeEl) {
      if (section.relation?.kind === 'derives') {
        const parts = [];
        if (section.relation.from) parts.push(`承接 §${section.relation.from}`);
        if (section.relation.carriesOver) parts.push(section.relation.carriesOver);
        if (section.relation.adds) parts.push(section.relation.adds);
        bridgeEl.textContent = parts.join(' · ');
        bridgeEl.hidden = parts.length === 0;
      } else {
        bridgeEl.hidden = true;
      }
    }
    if (stage.board.stage?.compass) {
      if (section.compass !== undefined) {
        stage.board.stage.compass(section.compass === false ? false : { visible: true, ...section.compass });
      } else if (spec.compass !== undefined) {
        stage.board.stage.compass(spec.compass === false ? false : { visible: true, ...spec.compass });
      }
    }
    renderCuebar(index);
    renderLegend(section.legend ?? defaultLegend);
    renderConditions();
    const firstCue = sectionCues[index]?.[0];
    if (!skipCue) {
      if (firstCue) setCue(firstCue.id, { syncOnly: true, applyPatch: false });
      else if (activeCueId) setCue('', { syncOnly: true, applyPatch: false });
    }
    if (!syncOnly) {
      if (blocked()) deferred = true; else guide();
    }
  }
  function sectionAtReadingLine(force = false) {
    const line = reader.getBoundingClientRect().top + Math.min(130, reader.clientHeight * .2);
    let i = readerSections.findLastIndex(s => s.getBoundingClientRect().top <= line);
    const atBottom = reader.scrollTop > 0 && reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 2;
    if (atBottom) i = readerSections.length - 1;
    i = Math.max(0, i);
    const secEl = readerSections[i];
    const secCueEls = cueEls.filter(el => secEl?.contains(el));
    let targetCueId = '';
    if (secCueEls.length) {
      if (atBottom) {
        targetCueId = secCueEls[secCueEls.length - 1].dataset.cue || '';
      } else {
        const ci = secCueEls.findLastIndex(el => el.getBoundingClientRect().top <= line);
        targetCueId = secCueEls[Math.max(0, ci)].dataset.cue || '';
      }
    }
    if (scrollPaused && !force) {
      if (follow.checked && !playing && (i !== pausedAtSection || (targetCueId && targetCueId !== pausedAtCue)) && (i !== active || (targetCueId && targetCueId !== activeCueId))) {
        scrollPaused = false;
        pausedAtSection = -1;
        pausedAtCue = '';
        if (resumeFollowBtn) resumeFollowBtn.hidden = true;
      } else {
        return;
      }
    }
    const secChanged = i !== active;
    if (secChanged) setSection(i, Boolean(targetCueId), { skipCue: Boolean(targetCueId) });
    if (targetCueId && targetCueId !== activeCueId) {
      setCue(targetCueId, { syncOnly: !follow.checked || blocked(), applyPatch: follow.checked && !blocked() });
    }
  }
  const observer = new IntersectionObserver(sectionAtReadingLine,{root:reader,rootMargin:'0px 0px -76% 0px'});
  readerSections.forEach(s => observer.observe(s));
  cueEls.forEach(c => observer.observe(c));
  on(reader,'scroll',sectionAtReadingLine);
  on(root,'pointerdown',() => { pointerDown = true; });
  on(window,'pointerup',() => { pointerDown = false; if (deferred) schedule(); });
  on(window,'pointercancel',() => { pointerDown = false; if (deferred) schedule(); });
  on(reader,'pointerout',() => { if (deferred) schedule(); });
  on(follow,'change', () => {
    if (follow.checked) { scrollPaused = false; if (resumeFollowBtn) resumeFollowBtn.hidden = true; }
    guide();
  });
  on($('.cb-theme'),'click',() => setTheme(!dark));
  const cameraButtons = new Map();
  function syncCameraButtons(name) {
    activeView = name === '复位' ? '等轴' : name;
    for (const [k, b] of cameraButtons) b.setAttribute('aria-pressed', k === activeView ? 'true' : 'false');
  }
  for (const name of ['等轴','正视','俯视','复位']) {
    const b = button($('.cb-cameras'),name,() => { stage.board.view(name); syncCameraButtons(name); schedule(); });
    cameraButtons.set(name, b);
  }
  syncCameraButtons('等轴');
  if (stage.board.stage?.allowPerspective) {
    const perspBtn = button($('.cb-cameras'), '透视', () => {
      const next = stage.board.stage.getProjection() === 'perspective' ? 'ortho' : 'perspective';
      stage.board.stage.setProjection(next);
      perspBtn.setAttribute('aria-pressed', String(next === 'perspective'));
      schedule();
    });
    perspBtn.setAttribute('aria-pressed', String(stage.board.stage.getProjection() === 'perspective'));
  }
  on(pane.querySelector('canvas'), 'pointerdown', () => syncCameraButtons(''));
  const tickCount = Math.max(1, (spec.tickLabels?.length - 1) || Math.min(12, Math.ceil(stage.duration)));
  const ticks = Array.from({ length: tickCount + 1 }, (_, k) => {
    const t = k * stage.duration / tickCount;
    const label = spec.tickLabels?.[k] ?? String(Number(t.toFixed(2)));
    const tick = button($('.cb-ticks'), label, () => travel(t, false));
    tick.style.left = (100 * k / tickCount) + '%';
    return tick;
  });
  let activeTick = -1;
  on(timeline,'input',() => { pauseScrollFollow(); setTime(Number(timeline.value)); });
  on(playButton,'click',toggle);
  on($('.cb-replay'),'click',() => {
    if (action) demoAction(action.from+1,action.action+1); else travel(0,true);
  });
  on($('.cb-speed'),'change',e => { speed = Number(e.target.value); });
  on(ghostBox,'change',() => setGhost(ghostBox.checked));
  if (chartToggleBtn) {
    on(chartToggleBtn, 'click', () => {
      chartOpen = !chartOpen;
      chartToggleBtn.setAttribute('aria-pressed', String(chartOpen));
      renderChart();
    });
  }
  if (chartPanelEl) {
    let chartScrub = false;
    const chartUFromEvent = e => {
      const svg = chartPanelEl.querySelector('svg');
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return null;
      const svgX = ((e.clientX - rect.left) / rect.width) * CHART_W;
      return clamp((svgX - CHART_PAD_L) / CHART_PLOT_W, 0, 1);
    };
    const updateChartHover = e => {
      const hoverEl = chartPanelEl.querySelector('.cb-chart-hover');
      const s0 = chartMeta?.series?.[0]?.values;
      if (!hoverEl || !s0?.length) return;
      const u = chartUFromEvent(e);
      if (u === null) { hoverEl.textContent = ''; return; }
      const idx = Math.round(u * (s0.length - 1));
      const val = s0[idx];
      if (Number.isFinite(val)) hoverEl.textContent = `${s0.length ? '' : ''}${Number(val.toPrecision(3))}`;
    };
    const seekFromChart = e => {
      if (chartMeta?.scrub === 'none') return;
      const u = chartUFromEvent(e);
      if (u === null) return;
      pauseScrollFollow();
      if (chartMeta?.scrub && typeof chartMeta.scrub === 'object' && chartMeta.scrub.param) {
        const minV = Number(chartMeta.scrub.min ?? 0), maxV = Number(chartMeta.scrub.max ?? 1);
        const step = Number(chartMeta.scrub.step ?? 0);
        let val = minV + u * (maxV - minV);
        if (step > 0) val = Math.round(val / step) * step;
        api.setParams({ [chartMeta.scrub.param]: clamp(val, minV, maxV) });
        return;
      }
      setTime(u * stage.duration);
    };
    on(chartPanelEl, 'pointerdown', e => {
      if (e.target.closest('svg')) { chartScrub = true; seekFromChart(e); }
    });
    on(chartPanelEl, 'pointermove', e => {
      if (e.target.closest('svg')) updateChartHover(e);
      else { const h = chartPanelEl.querySelector('.cb-chart-hover'); if (h) h.textContent = ''; }
    });
    on(chartPanelEl, 'pointerleave', () => {
      const h = chartPanelEl.querySelector('.cb-chart-hover');
      if (h) h.textContent = '';
    });
    on(window, 'pointermove', e => { if (chartScrub) seekFromChart(e); });
    on(window, 'pointerup', () => { chartScrub = false; });
  }
  if (covBtn && covDrawer) {
    const storageKey = `dimensify:progress:${window.location.pathname}`;
    const loadDone = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr : []);
      } catch { return new Set(); }
    };
    const doneSet = loadDone();
    const saveDone = () => {
      try { localStorage.setItem(storageKey, JSON.stringify([...doneSet])); } catch {}
    };
    const updateCovCount = () => {
      const total = Array.isArray(spec.coverage) ? spec.coverage.length : 0;
      covBtn.textContent = total ? `考点目录 ${doneSet.size}/${total}` : '术语目录';
    };
    const jumpToSectionId = secId => {
      const idx = spec.sections.findIndex(s => s.id === secId);
      if (idx >= 0 && readerSections[idx]) {
        scrollPaused = false;
        if (resumeFollowBtn) resumeFollowBtn.hidden = true;
        const relTop = readerSections[idx].getBoundingClientRect().top - reader.getBoundingClientRect().top;
        reader.scrollTo({ top: reader.scrollTop + relTop - 16, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        setSection(idx);
      }
      covDrawer.hidden = true;
      covBtn.setAttribute('aria-expanded', 'false');
    };
    const renderCovDrawer = (query = '') => {
      const q = query.trim().toLowerCase();
      const kindLabel = k => COV_KIND_LABELS[k] ?? k;
      const covItems = (spec.coverage ?? []).map((item, idx) => ({ ...item, idx, kindText: kindLabel(item.kind) }))
        .filter(it => !q || it.label.toLowerCase().includes(q) || it.kind.toLowerCase().includes(q) || it.kindText.toLowerCase().includes(q));
      const glossItems = Object.entries(spec.glossary ?? {})
        .filter(([, entry]) => !q || entry.title.toLowerCase().includes(q) || entry.body.toLowerCase().includes(q));
      covDrawer.innerHTML = `<div class="cb-cov-head"><strong>考点与术语目录</strong>
        <button type="button" class="cb-cov-close" aria-label="关闭目录">✕</button></div>
        <input type="search" class="cb-cov-search" placeholder="搜索公式、定义、术语…" value="${query.replaceAll('"', '&quot;')}">
        <div class="cb-cov-body">
          ${covItems.length ? `<div class="cb-cov-group"><div class="cb-cov-label">本章考点（勾选记录学习进度）</div>
            ${covItems.map(it => `<div class="cb-cov-row">
              <label><input type="checkbox" data-cov-idx="${it.idx}" ${doneSet.has(it.idx) ? 'checked' : ''}></label>
              <button type="button" class="cb-cov-jump" data-cov-sec="${it.section}"><em>${it.kindText}</em><span>${it.label}</span></button>
            </div>`).join('')}</div>` : ''}
          ${glossItems.length ? `<div class="cb-cov-group"><div class="cb-cov-label">核心术语</div>
            ${glossItems.map(([, entry]) => `<button type="button" class="cb-cov-gloss" data-cov-sec="${entry.section ?? ''}">
              <strong>${entry.title}</strong><span>${entry.body}</span></button>`).join('')}</div>` : ''}
          ${!covItems.length && !glossItems.length ? '<p class="cb-cov-empty">无匹配条目</p>' : ''}
        </div>`;
      covDrawer.querySelector('.cb-cov-close').onclick = () => { covDrawer.hidden = true; covBtn.setAttribute('aria-expanded', 'false'); };
      const searchEl = covDrawer.querySelector('.cb-cov-search');
      searchEl.oninput = e => {
        const pos = e.target.selectionStart;
        renderCovDrawer(e.target.value);
        const nextSearch = covDrawer.querySelector('.cb-cov-search');
        nextSearch?.focus();
        nextSearch?.setSelectionRange(pos, pos);
      };
      for (const cb of covDrawer.querySelectorAll('[data-cov-idx]')) {
        cb.onchange = () => {
          const i = Number(cb.dataset.covIdx);
          if (cb.checked) doneSet.add(i); else doneSet.delete(i);
          saveDone(); updateCovCount();
        };
      }
      for (const btn of covDrawer.querySelectorAll('[data-cov-sec]')) {
        btn.onclick = () => { if (btn.dataset.covSec) jumpToSectionId(btn.dataset.covSec); };
      }
    };
    updateCovCount();
    on(covBtn, 'click', e => {
      e.stopPropagation();
      const willOpen = covDrawer.hidden;
      covDrawer.hidden = !willOpen;
      covBtn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) { renderCovDrawer(); covDrawer.querySelector('.cb-cov-search')?.focus(); }
    });
    on(document, 'click', e => {
      if (!covDrawer.hidden && !e.target.closest('.cb-cov-drawer, .cb-cov-btn')) {
        covDrawer.hidden = true;
        covBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (pinBaseBtn) {
    on(pinBaseBtn, 'click', () => {
      pauseScrollFollow();
      if (stage.isCustomBaseline) api.resetBaseline();
      else api.pinBaseline();
    });
  }
  function hidePopover() {
    if (popoverEl) popoverEl.hidden = true;
  }
  function showPopover(trigger) {
    const key = trigger?.dataset.term;
    const entry = key && spec.glossary?.[key];
    if (!entry || !popoverEl) return;
    popoverEl.innerHTML = `<strong>${entry.title}</strong><p>${entry.body}</p>` +
      (entry.section ? `<button type="button" class="cb-pop-jump">定位到 §${entry.sectionNumber ?? entry.section} ↗</button>` : '');
    const jumpBtn = popoverEl.querySelector('.cb-pop-jump');
    if (jumpBtn) {
      jumpBtn.onclick = () => {
        const targetSec = reader.querySelector(`section[data-section="${entry.section}"]`);
        if (targetSec) {
          const relTop = targetSec.getBoundingClientRect().top - reader.getBoundingClientRect().top;
          reader.scrollTo({ top: reader.scrollTop + relTop - 16, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }
        hidePopover();
      };
    }
    popoverEl.hidden = false;
    const r = trigger.getBoundingClientRect();
    const pr = popoverEl.getBoundingClientRect();
    const left = clamp(r.left, 10, Math.max(10, window.innerWidth - pr.width - 10));
    const top = r.bottom + 8 + pr.height <= window.innerHeight - 10
      ? r.bottom + 8
      : Math.max(10, r.top - pr.height - 8);
    popoverEl.style.left = left + 'px';
    popoverEl.style.top = top + 'px';
  }
  on(reader, 'input', () => pauseScrollFollow());
  on(reader, 'pointerover', e => {
    const foc = e.target.closest('[data-focus]');
    if (foc && !foc.contains(e.relatedTarget) && e.pointerType === 'mouse') {
      hoveredFocus = foc.dataset.focus || '';
      syncFocus();
    }
    const sym = e.target.closest('[data-sym-state]');
    if (sym && !sym.contains(e.relatedTarget) && e.pointerType === 'mouse') {
      hoveredState = Number(sym.dataset.symState);
      syncSelection();
    }
  });
  on(reader, 'pointerout', e => {
    const foc = e.target.closest('[data-focus]');
    if (foc && !foc.contains(e.relatedTarget) && e.pointerType === 'mouse') {
      if (hoveredFocus === (foc.dataset.focus || '')) {
        hoveredFocus = '';
        syncFocus();
      }
    }
    const sym = e.target.closest('[data-sym-state]');
    if (sym && !sym.contains(e.relatedTarget) && e.pointerType === 'mouse') {
      if (hoveredState === Number(sym.dataset.symState)) {
        hoveredState = -1;
        syncSelection();
      }
    }
  });
  on(reader, 'click', e => {
    const jumpCue = e.target.closest('[data-cue-jump]');
    if (jumpCue) {
      scrollPaused = false;
      pausedAtSection = -1;
      pausedAtCue = '';
      if (resumeFollowBtn) resumeFollowBtn.hidden = true;
      setCue(jumpCue.dataset.cueJump, { syncOnly: false, applyPatch: true });
      return;
    }
    const foc = e.target.closest('[data-focus]');
    if (foc) {
      const partId = foc.dataset.focus || '';
      const parentCue = foc.closest('[data-cue]')?.dataset.cue;
      if (parentCue && parentCue !== activeCueId) {
        setCue(parentCue, { syncOnly: false, applyPatch: true });
      }
      lockedFocus = lockedFocus === partId ? '' : partId;
      syncFocus();
      const part = lockedFocus ? stage.getFocusPart?.(lockedFocus) : null;
      if (part?.pos) stage.board.focusOn?.(part.pos, { blend: 0.45, force: true });
      return;
    }
    const term = e.target.closest('[data-term]');
    if (term) {
      e.stopPropagation();
      if (!popoverEl.hidden && popoverEl.dataset.for === term.dataset.term) hidePopover();
      else { popoverEl.dataset.for = term.dataset.term; showPopover(term); }
      return;
    }
    const symState = e.target.closest('[data-sym-state]');
    if (symState) {
      const idx = Number(symState.dataset.symState);
      selectedState = selectedState === idx ? -1 : idx;
      syncSelection();
      return;
    }
    const symCell = e.target.closest('[data-sym-cell]');
    if (symCell) {
      const [i, j] = symCell.dataset.symCell.split(/[-,]/).map(Number);
      demoAction(i + 1, j + 1);
      return;
    }
    const symParam = e.target.closest('[data-sym-param]');
    if (symParam) {
      const ctrl = reader.querySelector(`[data-param="${symParam.dataset.symParam}"]`);
      if (ctrl) {
        ctrl.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        ctrl.focus({ preventScroll: true });
        ctrl.classList.remove('cb-pulse');
        void ctrl.offsetWidth;
        ctrl.classList.add('cb-pulse');
      }
    }
  });
  on(document, 'click', e => {
    if (popoverEl && !popoverEl.hidden && !e.target.closest('.cb-popover,[data-term]')) hidePopover();
  });
  on(window, 'keydown', e => {
    if (e.key === 'Escape' && popoverEl && !popoverEl.hidden) hidePopover();
  });
  on(window,'keydown',e => {
    if (e.target.closest('input,button,select,textarea,[contenteditable=true]')) return;
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); toggle(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); travel(Math.min(stage.duration, (Math.floor(time / stepDuration + 1e-6) + 1) * stepDuration), false); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); travel(Math.max(0, (Math.ceil(time / stepDuration - 1e-6) - 1) * stepDuration), false); }
    else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (action) demoAction(action.from + 1, action.action + 1); else travel(0, true); }
    else if ((e.key === 'g' || e.key === 'G') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setGhost(!ghost); }
  });
  const api = {
    demoAction, setTime, setGhost, setTheme,
    setCue: (cueId, opts) => setCue(cueId, opts),
    play: () => setPlaying(true), pause: () => setPlaying(false),
    view: name => { stage.board.view(name); syncCameraButtons(name); schedule(); },
    focusTile: i => stage.focusTile?.(i),
    get time() { return time; }, get frame() { return previous; }, get snapshot() { return stage.snapshot; },
    get playing() { return playing; }, get duration() { return stage.duration; },
    get ghost() { return ghost; },
    get action() { return action ? { ...action } : null; },
    pinBaseline() {
      if (!stage.pinBaseline) return;
      stage.pinBaseline();
      if (pinBaseBtn) { pinBaseBtn.setAttribute('aria-pressed', 'true'); pinBaseBtn.textContent = '恢复默认对照'; }
      setGhost(true);
      renderConditions();
    },
    resetBaseline() {
      if (!stage.resetBaseline) return;
      stage.resetBaseline();
      if (pinBaseBtn) { pinBaseBtn.setAttribute('aria-pressed', 'false'); pinBaseBtn.textContent = '设为对照'; }
      updateGhostDesc();
      binding?.refresh?.(stage.snapshot, { ghost, baseline: stage.baselineSnapshot });
      updateDivergeDot();
      renderChart();
      renderConditions();
      dirty = true;
      schedule();
    },
    select(i) { hoveredState = -1; selectedState = i; syncSelection(); },
    previewAt(value) {
      if (!action && !seek && time === value && !playing) return;
      travel(clamp(value,0,stage.duration),false);
    },
    goToStep(k) {
      const last = Math.ceil(stage.duration / stepDuration) - 1;
      const start = clamp(k, 0, last) * stepDuration;
      deferred = false;
      pauseScrollFollow();
      travel(start, true, Math.min(start + stepDuration, stage.duration));
    },
    setParams(patch) {
      morph(); stage.setParams?.(patch);
      binding?.refresh?.(stage.snapshot, { ghost, baseline: stage.baselineSnapshot });
      updateDivergeDot();
      renderChart();
      renderConditions();
      if (action && stage.allows && !stage.allows(action.from,action.action)) travel(time,false);
    },
    dispose() {
      disposed = true; cancelAnimationFrame(frameId); frameId = 0; unsubWake?.(); paneObserver?.disconnect(); observer.disconnect(); controller.abort();
      if (window.__dimensifyTest?.api === api) {
        delete window.__dimensifyTest;
        delete window.__dimensify;
        window.__ready = false;
      }
      stage.dispose(); root.replaceChildren(); root.classList.remove('cb'); delete root.dataset.theme;
    },
  };
  apiRef = api;
  binding = spec.bind?.(reader,api);
  binding?.refresh?.(stage.snapshot, { ghost, baseline: stage.baselineSnapshot });
  renderConditions();
  updateDivergeDot();
  const actionDuration = stage.actionDuration ?? 1.8;
  function tick(now) {
    if (disposed) return;
    frameId = 0;
    const dt = Math.min(0.1, Math.max(0, now - lastTime) / 1000); lastTime = now;
    if (deferred && !blocked()) guide();
    if (seek) {
      const f = clamp((now-seek.start)/450,0,1);
      time = mix(seek.from,seek.to,ease(f)); dirty = true;
      if (f===1) { setPlaying(seek.auto); seek = null; }
    } else if (playing) {
      if (action) {
        action.u = Math.min(1,action.u+dt*speed/actionDuration);
        if (action.u===1) setPlaying(false);
      } else if (timeMode === 'section-loop') {
        const [sStart, sEnd] = sectionBounds(Math.max(0, active));
        const span = Math.max(1e-3, sEnd - sStart);
        const rel = time < sStart || time >= sEnd ? 0 : (time - sStart);
        time = sStart + ((rel + dt * speed) % span);
      } else {
        time = Math.min(stopAt,time+dt*speed);
        if (time >= stopAt) setPlaying(false);
      }
      dirty = true;
    }
    const changed = dirty || Boolean(transition);
    if (changed) {
      let next = stage.evaluate(time,action,ghost);
      if (transition) {
        const f = clamp((now-transition.start)/transition.duration,0,1);
        if (f===1) transition = null;
        else next = stage.blend ? stage.blend(transition.from,next,ease(f)) : blendFrame(transition.from,next,ease(f));
      }
      previous = next; dirty = false;
      const kStep = Math.round(time / stepDuration);
      const resting = timeMode === 'cumulative' && !action && (time === stage.duration || Math.abs(time / stepDuration - kStep) < .002);
      if (timeMode === 'section-loop') {
        const cueLabel = activeCueId ? cueMap.get(activeCueId)?.phaseLabel : null;
        const secLabel = cueLabel ?? spec.sections[active]?.phaseLabel ?? next.phaseName ?? '动态演化';
        phaseEl.textContent = Number.isFinite(next.phase)
          ? String(next.phase + 1).padStart(2, '0') + '　' + (next.phaseName ?? secLabel)
          : secLabel;
      } else {
        phaseEl.textContent = resting ? (kStep === 0 ? initialPhaseLabel : '稳态 · k = ' + kStep) : String((next.phase ?? 0)+1).padStart(2,'0')+'　'+(next.phaseName ?? '');
      }
      phaseEl.style.setProperty('--beat',(resting ? 0 : (next.u ?? 0)*100)+'%');
      if (!seek) {
        const timeSecIdx = spec.sectionForTime
          ? spec.sectionForTime(time)
          : spec.sections.findIndex(s => Array.isArray(s.timeRange) && time >= s.timeRange[0] && time <= s.timeRange[1]);
        if (timeSecIdx >= 0 && timeSecIdx !== active) setSection(timeSecIdx, true);
      }
      const readoutText = spec.readout
        ? spec.readout(next)
        : (typeof next.readout === 'string'
            ? next.readout
            : (Number.isFinite(next.deckMass) && Number.isFinite(next.airborne)
                ? '柱中 '+next.deckMass.toFixed(2)+' ＋ 转移中 '+next.airborne.toFixed(2)
                : ''));
      renderFormattedText(massEl, readoutText);
      const clock = 't = '+time.toFixed(2)+' / '+stage.duration.toFixed(1);
      timeEl.textContent = action ? '回放 '+(action.u*actionDuration).toFixed(2)+' / '+actionDuration.toFixed(2)+' s　·　'+clock : clock;
      timeline.setAttribute('aria-valuetext', clock);
      timeline.value = time; timeline.style.setProperty('--fill',(100*time/stage.duration)+'%');
      const k = Math.min(tickCount, Math.floor(time * tickCount / stage.duration + 1e-6));
      if (k !== activeTick) {
        ticks[activeTick]?.removeAttribute('aria-current');
        ticks[k]?.setAttribute('aria-current', 'step');
        activeTick = k;
      }
      const eq = spec.liveEquation ? spec.liveEquation(next, ghost) : (next.equation ?? '');
      if (formulaLiveEl) {
        formulaLiveEl.hidden = !eq;
        if (eq) {
          const parts = eq.split(' ｜ ');
          const mainSpan = document.createElement('span');
          mainSpan.className = 'cb-eq-main';
          renderFormattedText(mainSpan, parts[0]);
          if (parts.length > 1) {
            const deltaSpan = document.createElement('span');
            deltaSpan.className = 'cb-eq-delta';
            renderFormattedText(deltaSpan, '｜ ' + parts.slice(1).join(' ｜ '));
            formulaLiveEl.replaceChildren(mainSpan, deltaSpan);
          } else {
            formulaLiveEl.replaceChildren(mainSpan);
          }
        }
      }
      const algoPhase = resting ? -1 : (next.phase ?? -1);
      for (const el of reader.querySelectorAll('[data-algo-phase]')) {
        el.classList.toggle('is-active', Number(el.dataset.algoPhase) === algoPhase);
      }
      updateChartHead();
      binding?.time?.(time);
    }
    const drew = Boolean(stage.board.draw(previous,now,changed));
    const chartKey = `${active}:${activeCueId}:${previous?.step ?? ''}:${ghost}`;
    if (chartOpen && chartKey !== lastChartKey) {
      renderChart();
    }
    if (playing || seek || transition || dirty || stage.board.cameraMoving || stage.board.active || drew) {
      schedule();
    }
  }
  const urlTheme = new URLSearchParams(window.location.search).get('theme');
  setTheme(urlTheme === 'dark'); setPlaying(false); setSection(0);
  if (chartOpen) renderChart();
  tick(performance.now());
  if (typeof window !== 'undefined') {
    window.__ready = false;
    window.__dimensifyTest = window.__dimensify = {
      profile: 'coral-book-4d',
      ready: false,
      api,
      seek: setTime,
      getState: () => ({
        time, duration: stage.duration, stepDuration, playing, ghost, dark, view: activeView, timeMode,
        sectionCount: spec.sections.length,
        sections: spec.sections.map((s, idx) => ({ id: s.id, number: s.number, time: s.time ?? sectionBounds(idx)[0] })),
        cue: activeCueId,
        cues: [...cueMap.values()].map(c => ({ id: c.id, section: c.sectionId, label: c.label })),
        cameraMoving: Boolean(stage.board.cameraMoving), phase: previous?.phase, phaseName: previous?.phaseName, section: spec.sections[active]?.id,
        action: action ? { ...action } : null, seeking: !!seek, follow: follow.checked,
      }),
      goToSection: idx => {
        const i = clamp(Number(idx) || 0, 0, Math.max(0, spec.sections.length - 1));
        scrollPaused = false;
        pausedAtSection = -1;
        pausedAtCue = '';
        if (resumeFollowBtn) resumeFollowBtn.hidden = true;
        if (readerSections[i]) {
          const relTop = readerSections[i].getBoundingClientRect().top - reader.getBoundingClientRect().top;
          reader.scrollTo({ top: reader.scrollTop + relTop - 16, behavior: 'auto' });
        }
        const firstCue = sectionCues[i]?.[0];
        setSection(i, true, { skipCue: Boolean(firstCue) });
        if (firstCue) setCue(firstCue.id, { syncOnly: false, applyPatch: true, instantCamera: true });
        const targetTime = firstCue?.time ?? spec.sections[i]?.time ?? sectionBounds(i)[0];
        setTime(targetTime);
        tick(performance.now());
        return window.__dimensifyTest.getState();
      },
      goToCue: cueId => {
        const entry = cueMap.get(cueId);
        if (!entry) return window.__dimensifyTest.getState();
        scrollPaused = false;
        pausedAtSection = -1;
        pausedAtCue = '';
        if (resumeFollowBtn) resumeFollowBtn.hidden = true;
        const target = reader.querySelector(`[data-cue="${CSS.escape(cueId)}"]`);
        if (target) {
          const relTop = target.getBoundingClientRect().top - reader.getBoundingClientRect().top;
          reader.scrollTo({ top: reader.scrollTop + relTop - 16, behavior: 'auto' });
        }
        setCue(cueId, { syncOnly: false, applyPatch: true, instantCamera: true });
        const targetTime = entry.time ?? spec.sections[entry.sectionIdx]?.time ?? sectionBounds(entry.sectionIdx)[0];
        setTime(targetTime);
        tick(performance.now());
        return window.__dimensifyTest.getState();
      },
      checkFocusParity: cueId => {
        const container = cueId ? reader.querySelector(`[data-cue="${CSS.escape(cueId)}"]`) : reader;
        if (!container) return { ok: true, missing: [], hidden: [] };
        const missing = [], hidden = [];
        for (const el of container.querySelectorAll('[data-focus]')) {
          const pid = el.dataset.focus;
          if (!pid) continue;
          const part = stage.getFocusPart?.(pid);
          if (!part) missing.push(pid);
          else if (part.visible === false) hidden.push(pid);
        }
        return { ok: missing.length === 0 && hidden.length === 0, missing, hidden };
      },
      getHandleRects: () => stage.board.stage?.getHandleScreenRects?.() ?? [],
      checkChartSync: () => {
        if (!spec.chart || !chartOpen) return true;
        const expected = spec.chart(stage.snapshot, stage.baselineSnapshot, ghost)?.title ?? '';
        return renderedChartTitle === expected;
      },
      setTime: v => api.setTime(v),
      getTime: () => api.time,
      setGhost: v => api.setGhost(v),
      setTheme: v => api.setTheme(v),
      view: v => api.view(v),
      get3DMetrics: () => stage.board.stage?.measure3D?.() ?? null,
    };
    typesetDone.then(() => {
      if (window.__dimensify?.api === api) {
        window.__dimensify.ready = true;
        window.__ready = true;
      }
    });
  }
  return api;
}
