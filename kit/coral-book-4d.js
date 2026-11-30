import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
export const ease = x => x * x * (3 - 2 * x);
export const ramp = (x, a, b) => ease(clamp((x - a) / (b - a), 0, 1));
const ink = '#1C1B19', coral = '#E05A47', paper = '#FAF6EE';
export const CORAL_PALETTE = Object.freeze({
  ink, coral, paper, hazardCap: '#693D36', hazardSide: '#5A3530', puckCap: '#ED836E',
});
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

export function createCoralMaterial(options = {}, dpr = { value: 1 }) {
  const { cap = paper, side = paper, hatch = coral, alpha = 1 } = options;
  const mat = printFill(cap, side, hatch, dpr);
  mat.uniforms.alpha.value = alpha;
  return mat;
}

export function createTextPlate(text, options = {}) {
  const { color = ink, sub = '', width = 1.02, height = .50, anisotropy = 4 } = options;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = color;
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
  return mesh;
}

export function createCoralStage(host, options = {}) {
  const {
    spanMin = 6.85, spanAspect = 10.25, home: homeArr = [0, .38, 0],
    offset: offsetArr = [6.6, 7.8, 10.4], gridSize = 13.5, gridDivisions = 20,
    gridY = -.445, ariaLabel = '立体交互舞台，可拖动旋转或使用视角按钮',
    onOrbitStart = null,
  } = options;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', ariaLabel);
  host.prepend(canvas);
  const note = document.createElement('span');
  note.className = 'cb-note';
  note.style.opacity = '0';
  host.append(note);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .05, 100);
  const home = vec(...homeArr), homeOffset = vec(...offsetArr);
  camera.position.copy(home).add(homeOffset);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.copy(home); orbit.enableDamping = true; orbit.enablePan = false;
  orbit.minZoom = .62; orbit.maxZoom = 2.8; orbit.maxPolarAngle = Math.PI * .485;
  orbit.update();
  let moved = true, cameraMove = null;
  orbit.addEventListener('change', () => { moved = true; });
  orbit.addEventListener('start', () => { cameraMove = null; onOrbitStart?.(); });
  const dpr = { value: 1 };
  const edgeCache = new WeakMap();
  const line = new THREE.LineBasicMaterial({ color: ink, transparent: true });
  const ghostFill = new THREE.MeshBasicMaterial({ color: coral, opacity: .22, transparent: true, depthWrite: false });
  const ghostEdge = new THREE.LineBasicMaterial({ color: coral, transparent: true, opacity: .65 });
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
  const sphere = new THREE.Spherical(), anchor = vec(0, 0, 0);

  function solid(parent, geom, material, outline = line) {
    let e = edgeCache.get(geom);
    if (!e) { e = new THREE.EdgesGeometry(geom, 24); edgeCache.set(geom, e); }
    const mesh = new THREE.Mesh(geom, material);
    mesh.add(new THREE.LineSegments(e, outline));
    parent.add(mesh);
    return mesh;
  }
  function dropShadow(parent = scene) {
    const mesh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 6;
    parent.add(mesh);
    return mesh;
  }
  function view(name) {
    const current = sphere.setFromVector3(camera.position.clone().sub(home)).clone();
    const dest = new THREE.Spherical().setFromVector3(homeOffset);
    if (name === '正视') { dest.phi = Math.PI * .468; dest.theta = 0; }
    if (name === '俯视') { dest.phi = .005; dest.theta = 0; }
    const delta = dest.theta - current.theta;
    cameraMove = {
      start: performance.now(), current, phi: dest.phi,
      theta: Math.atan2(Math.sin(delta), Math.cos(delta)), zoom: camera.zoom, reset: name === '复位',
    };
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const aspect = w / h, span = Math.max(spanMin, spanAspect / aspect);
    camera.top = span / 2; camera.bottom = -span / 2;
    camera.right = span * aspect / 2; camera.left = -camera.right; camera.updateProjectionMatrix();
    dpr.value = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(dpr.value);
    renderer.setSize(w, h, false); moved = true;
  }
  const observer = new ResizeObserver(resize); observer.observe(host); resize();

  function stepCamera(now) {
    if (cameraMove) {
      const m = cameraMove, u = clamp((now - m.start) / 450, 0, 1), f = ease(u);
      sphere.set(m.current.radius, mix(m.current.phi, m.phi, f), m.current.theta + f * m.theta);
      camera.position.setFromSpherical(sphere).add(home);
      if (m.reset) { camera.zoom = mix(m.zoom, 1, f); camera.updateProjectionMatrix(); }
      if (u === 1) cameraMove = null;
      moved = true;
    }
    orbit.update();
    const shouldDraw = moved;
    moved = false;
    return shouldDraw;
  }
  function projectNote(pos, text, alpha) {
    if (!pos || !text || alpha <= 0.001) { note.style.opacity = '0'; return; }
    const paneWidth = host.clientWidth, paneHeight = host.clientHeight;
    anchor.set(pos[0], pos[1], pos[2]).project(camera);
    note.textContent = text;
    note.style.opacity = String(alpha);
    note.style.transform = 'translate(-50%,calc(-100% + ' + (1 - alpha) * 7 + 'px)) scale(' + (.92 + .08 * alpha) + ')';
    const x = clamp((anchor.x + 1) * paneWidth / 2, note.offsetWidth / 2 + 5, paneWidth - note.offsetWidth / 2 - 5);
    note.style.left = x + 'px';
    note.style.top = clamp((1 - anchor.y) * paneHeight / 2, 32, paneHeight - 6) + 'px';
  }
  function render() { renderer.render(scene, camera); }
  function theme(dark) {
    grid.material.opacity = dark ? .33 : .19;
    line.color.set(dark ? '#B9AA98' : ink);
    moved = true;
  }
  function dispose() {
    observer.disconnect(); orbit.dispose();
    const assets = new Set([line, ghostFill, ghostEdge, shadowMap, shadowGeo]);
    scene.traverse(o => {
      if (o.geometry) assets.add(o.geometry);
      if (o.material) {
        assets.add(o.material);
        if (o.material.map) assets.add(o.material.map);
      }
    });
    assets.forEach(a => a.dispose());
    renderer.dispose(); canvas.remove(); note.remove();
  }
  return {
    scene, camera, renderer, canvas, orbit, dpr, line, ghostFill, ghostEdge, grid,
    material: opts => createCoralMaterial(opts, dpr),
    solid, dropShadow, view, stepCamera, projectNote, render, theme, dispose,
    markDirty() { moved = true; },
  };
}

function printFill(cap, side, hatch, dpr) {
  return new THREE.ShaderMaterial({
    transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    uniforms: { cap: { value: new THREE.Color(cap) }, side: { value: new THREE.Color(side) },
      ink: { value: new THREE.Color(ink) }, hatch: { value: new THREE.Color(hatch) },
      alpha: { value: 1 }, dpr },
    vertexShader: `varying vec3 nEye;
      void main(){ nEye = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 nEye; uniform vec3 cap, side, ink, hatch; uniform float dpr, alpha;
      void main(){ vec3 n = normalize(nEye);
        float d = abs(fract((gl_FragCoord.x-gl_FragCoord.y)*0.7071/(6.*dpr)+0.5)-0.5)*6.;
        float line = 1.-smoothstep(.32,.32+.95/dpr,d);
        vec3 c = (n * mat3(viewMatrix)).y > .63 ? cap : n.x < -.05 ? ink : mix(side,hatch,line);
        gl_FragColor = vec4(c,alpha);
        #include <colorspace_fragment>
      }`,
  });
}

function tileLabel(text, hazard, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 94;
  const g = canvas.getContext('2d');
  g.fillStyle = hazard ? paper : ink;
  g.font = 'bold italic 86px Georgia'; g.fillText('s', 25, 65);
  g.font = 'bold 56px Georgia'; g.fillText(text, 68, 83);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.02, .50),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 5;
  return mesh;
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
  const start = vec(p.x-.23, .54, p.z+.30), end = vec(q.x-.23, .54, q.z+.30);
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
  if (edge.kind === 'stay') mid.x += .32;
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

export function createCoralBoard(host, states, actions) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '立体网格，可拖动旋转或使用视角按钮'); host.prepend(canvas);
  const note = document.createElement('span');
  note.className = 'cb-note'; host.append(note);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .05, 100);
  const home = vec(0, .38, 0), homeOffset = vec(6.6, 7.8, 10.4);
  camera.position.copy(home).add(homeOffset);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.copy(home); orbit.enableDamping = true; orbit.enablePan = false;
  orbit.minZoom = .62; orbit.maxZoom = 2.8; orbit.maxPolarAngle = Math.PI * .485;
  orbit.update();
  let moved = true, cameraMove = null;
  orbit.addEventListener('change', () => { moved = true; });
  orbit.addEventListener('start', () => { cameraMove = null; });
  const dpr = { value: 1 };
  const box = new THREE.BoxGeometry(), cylinder = new THREE.CylinderGeometry(.5, .5, 1, 32);
  const edges = new Map([box, cylinder].map(g => [g, new THREE.EdgesGeometry(g, 24)]));
  const line = new THREE.LineBasicMaterial({ color: ink, transparent: true });
  const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true });
  function solid(parent, geom, material, outline = line) {
    const mesh = new THREE.Mesh(geom, material);
    mesh.add(new THREE.LineSegments(edges.get(geom), outline)); parent.add(mesh); return mesh;
  }
  const block = printFill(paper, paper, coral, dpr);
  const fill = printFill('#ED836E', paper, coral, dpr);
  const ghostFill = basic(coral, .22); ghostFill.depthWrite = false;
  const ghostEdge = new THREE.LineBasicMaterial({ color: coral, transparent: true, opacity: .65 });
  const platform = solid(scene, box, block);
  platform.position.y = -.30; platform.scale.set(6.66, .27, 6.66);
  const grid = new THREE.GridHelper(13.5, 20, '#978e80', '#a69a89');
  grid.position.y = -.445; grid.material.transparent = true; grid.material.opacity = .19;
  scene.add(grid);
  const ringGeometry = new THREE.RingGeometry(.47, .51, 60);
  const tiles = states.map((s, i) => {
    const group = new THREE.Group(); group.position.set(s.x, 0, s.z); scene.add(group);
    const material = printFill(s.hazard ? '#693D36' : paper, s.hazard ? '#5A3530' : paper, coral, dpr);
    const tile = solid(group, box, material, line.clone());
    const pillar = solid(group, box, block);
    const ghost = solid(group, box, ghostFill, ghostEdge);
    const label = tileLabel(String(s.id), s.hazard, renderer.capabilities.getMaxAnisotropy());
    group.add(label);
    const ring = new THREE.Mesh(ringGeometry, basic(coral));
    ring.rotation.x = -Math.PI / 2; group.add(ring);
    // The flag marks the goal independently of the policy's absorbing self-loop.
    const markers = [];
    if (i === states.length - 1) {
      const pole = solid(group, cylinder, basic(ink), tile.children[0].material);
      pole.position.set(.63, .81, .31); pole.scale.set(.045, 1.10, .045);
      const flag = solid(group, box, basic(coral), tile.children[0].material);
      flag.position.set(.42, 1.19, .31); flag.scale.set(.44, .31, .055);
      markers.push(pole,flag);
    }
    return { tile, pillar, ghost, label, ring, group, markers };
  });
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 64;
  const ctx = shadowCanvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(0,0,0,.98)'); gradient.addColorStop(.55,'rgba(0,0,0,.73)');
  gradient.addColorStop(1,'rgba(0,0,0,0)'); ctx.fillStyle = gradient; ctx.fillRect(0,0,64,64);
  const shadowMap = new THREE.CanvasTexture(shadowCanvas);
  const shadowGeo = new THREE.PlaneGeometry(), tipGeo = new THREE.ConeGeometry(.084,.23,9);
  const routes = new Map(), segments = 80;
  function route(edge) {
    if (routes.has(edge.key)) return routes.get(edge.key);
    const curve = pathFor(edge, states, actions);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, .035, 8, false), basic(coral));
    const tip = new THREE.Mesh(tipGeo, tube.material);
    const puck = solid(scene, cylinder, fill);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 6;
    const frame = new THREE.LineSegments(edges.get(box), new THREE.LineBasicMaterial({
      color: '#FE684C', transparent: true, depthTest: false, depthWrite: false }));
    frame.renderOrder = 7;
    const [dx, dz] = actions[edge.action];
    const s = states[edge.from];
    frame.position.set(s.x + dx * 1.04, .77, s.z + dz * 1.04);
    frame.scale.set(dx ? .055 : 1.26, 1, dz ? .055 : 1.26);
    scene.add(tube, tip, shadow, frame);
    const item = { curve, tube, tip, puck, shadow, frame };
    routes.set(edge.key, item); return item;
  }
  const sphere = new THREE.Spherical(), axis = vec(0,1,0), anchor = vec(0,0,0);
  function view(name) {
    const current = sphere.setFromVector3(camera.position.clone().sub(home)).clone();
    const dest = new THREE.Spherical().setFromVector3(homeOffset);
    if (name === '正视') { dest.phi = Math.PI * .468; dest.theta = 0; }
    if (name === '俯视') { dest.phi = .005; dest.theta = 0; }
    const delta = dest.theta - current.theta;
    cameraMove = { start: performance.now(), current, phi: dest.phi,
      theta: Math.atan2(Math.sin(delta), Math.cos(delta)), zoom: camera.zoom, reset: name === '复位' };
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const aspect = w / h, span = Math.max(6.85, 10.25 / aspect);
    camera.top = span / 2; camera.bottom = -span / 2;
    camera.right = span * aspect / 2; camera.left = -camera.right; camera.updateProjectionMatrix();
    dpr.value = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(dpr.value);
    renderer.setSize(w,h,false); moved = true;
  }
  const observer = new ResizeObserver(resize); observer.observe(host); resize();

  function draw(data, now, changed) {
    if (cameraMove) {
      const m = cameraMove, u = clamp((now - m.start) / 450, 0, 1), f = ease(u);
      sphere.set(m.current.radius, mix(m.current.phi, m.phi, f), m.current.theta + f * m.theta);
      camera.position.setFromSpherical(sphere).add(home);
      if (m.reset) { camera.zoom = mix(m.zoom,1,f); camera.updateProjectionMatrix(); }
      if (u === 1) cameraMove = null;
      moved = true;
    }
    orbit.update();
    if (!changed && !moved) return;
    moved = false;
    tiles.forEach(({ group, tile, pillar, label, ring, ghost, markers }, i) => {
      const v = data.tiles[i], h = .46 + 1.15 * v.lift, top = h - .16;
      group.position.y = v.dip;
      tile.position.y = h / 2 - .16; tile.scale.set(2.04,h,2.04);
      tile.material.uniforms.alpha.value = v.alpha;
      tile.children[0].material.opacity = v.alpha;
      for (const marker of markers) marker.material.opacity = v.alpha;
      label.position.set(-.42, top + .012, .60); label.material.opacity = v.alpha;
      pillar.visible = v.mass > .0001;
      pillar.scale.set(.84, Math.max(.001,1.72*v.mass), .84);
      pillar.position.set(.12, top + pillar.scale.y/2, -.26);
      ghost.visible = v.base > .001;
      ghost.scale.set(1.04, Math.max(.001,1.72*v.base), 1.04);
      ghost.position.set(.20,top+ghost.scale.y/2,-.38);
      ring.position.set(0,top+.022,0); ring.scale.setScalar(1.1 + v.ring * .69);
      ring.material.opacity = Math.max(v.focus, v.ring);
    });
    const live = new Set(data.routes.map(e => e.key));
    for (const [key, r] of routes) {
      if (!live.has(key)) for (const mesh of [r.tube,r.tip,r.puck,r.shadow,r.frame]) mesh.visible = false;
    }
    for (const e of data.routes) {
      const { curve,tube,tip,puck,shadow,frame } = route(e);
      const rings = Math.floor(segments * e.draw);
      tube.geometry.setDrawRange(0, rings * 8 * 6);
      tube.material.opacity = e.opacity;
      tube.visible = tip.visible = rings > 0 && e.opacity > .001;
      curve.getPointAt(e.draw,tip.position);
      tip.quaternion.setFromUnitVectors(axis,curve.getTangentAt(Math.min(.9999, e.draw)));
      const source = data.tiles[e.from], destination = data.tiles[e.to];
      const ground = .30 + mix(1.15*source.lift+source.dip, 1.15*destination.lift+destination.dip, e.flight);
      tube.position.y = ground - .30;
      tip.position.y += ground - .30;
      curve.getPoint(e.flight,puck.position); puck.position.y += ground - .30;
      const size = Math.cbrt(Math.max(0, e.load));
      puck.visible = shadow.visible = size > .015;
      puck.scale.set(.76*size,.49*size,.76*size);
      puck.position.y += (.245*size - .24) * (1-Math.sin(Math.PI*e.flight));
      const height = puck.position.y - ground;
      shadow.position.set(puck.position.x,ground+.024,puck.position.z);
      shadow.scale.setScalar((1.23 - .34*height)*size);
      shadow.material.opacity = clamp(.9-.37*height, .18, .9);
      frame.visible = e.impact > .001; frame.material.opacity = e.impact;
    }
    renderer.render(scene,camera);
    const tile = states[data.end], paneWidth = host.clientWidth, paneHeight = host.clientHeight;
    anchor.set(tile.x, .88 + 1.72*data.tiles[data.end].mass + 1.15*data.tiles[data.end].lift,tile.z).project(camera);
    note.textContent = data.note; note.style.opacity = data.noteAlpha;
    note.style.transform = 'translate(-50%,calc(-100% + '+(1-data.noteAlpha)*7+'px)) scale('+(.92+.08*data.noteAlpha)+')';
    const x = clamp((anchor.x+1)*paneWidth/2, note.offsetWidth/2+5,paneWidth-note.offsetWidth/2-5);
    note.style.left = x+'px'; note.style.top = clamp((1-anchor.y)*paneHeight/2,32,paneHeight-6)+'px';
  }
  return { draw, view, theme(dark) {
    grid.material.opacity = dark ? .33 : .19; line.color.set(dark ? '#B9AA98' : ink);
    moved = true;
  }, dispose() {
    observer.disconnect(); orbit.dispose();
    const assets = new Set([box,cylinder,...edges.values(),block,fill,line,ghostEdge,ghostFill,ringGeometry,shadowMap,shadowGeo,tipGeo]);
    scene.traverse(o => { if (o.geometry) assets.add(o.geometry); if (o.material) {
      assets.add(o.material); if (o.material.map) assets.add(o.material.map);
    } });
    assets.forEach(a => a.dispose()); renderer.dispose(); canvas.remove(); note.remove();
  } };
}

// Book specs are trusted authored HTML. Render only delimited text nodes so
// controls, event targets and the accessible MathML survive later updates.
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
      katex.render(m[1] ?? m[2],span,{displayMode,throwOnError:true,output:'htmlAndMathml'});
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
  const legendItems = spec.legend ?? [
    { key: 'pillar', label: '概率柱' },
    { key: 'transit', label: '在途质量' },
    { key: 'hazard', label: '禁区' },
  ];
  const ghostLegend = spec.ghostLegend ?? '基线';
  const ghostLabel = spec.ghostLabel ?? '4D 鬼影对比';
  const chaptersHtml = Array.isArray(spec.chapters) && spec.chapters.length > 1
    ? `<select class="cb-chapters" aria-label="切换章节">${spec.chapters.map(c =>
        `<option value="${c.href}"${c.active ? ' selected' : ''}>${c.title}</option>`).join('')}</select>`
    : `<span class="cb-breadcrumb">${spec.breadcrumb}</span>`;
  root.innerHTML = `<header class="cb-top"><b class="cb-brand"><span class="cb-cube" aria-hidden="true">⬢</span> Dimensify <em>· 立体精读</em></b>
    ${chaptersHtml}<nav aria-label="章节跳转"></nav>
    <label class="cb-follow"><input type="checkbox" checked>随阅读联动</label>
    <button class="cb-theme" aria-label="切换深色主题" aria-pressed="false">◐</button></header>
    <div class="cb-layout"><article class="cb-reader" tabindex="0" aria-label="章节正文"><div class="cb-pages">
      <header class="cb-cover"><div class="cb-kicker">${spec.breadcrumb}</div><h1>${spec.title}</h1>
      <p>${spec.intro}</p><small>${spec.source}</small></header>
      ${spec.sections.map(s => `<section data-section="${s.id}"><div class="cb-kicker">§ ${s.number}</div>
        <h2>${s.title}</h2>${s.html}</section>`).join('')}</div></article>
    <aside class="cb-stage" aria-label="交互立体图版"><header class="cb-stagehead"><div>
    <div class="cb-kicker cb-figure"></div><h2></h2></div><strong class="cb-phase"></strong></header>
    <div class="cb-viewport"><div class="cb-cameras" aria-label="相机视角"></div>
    <div class="cb-guide"></div></div>
    <div class="cb-legend">${legendItems.map(item => `<span><i class="cb-key ${item.key}"></i>${item.label}</span>`).join('')}
    <span class="cb-ghost-key" hidden><i class="cb-key ghost"></i>${ghostLegend}</span>
    <output class="cb-mass"></output></div>
    <div class="cb-transport"><div class="cb-trackhead"><strong>连续时间轴</strong><output class="cb-time"></output></div>
    <input class="cb-timebar" type="range" min="0" step=".001" aria-label="连续时间"><div class="cb-ticks"></div>
    <div class="cb-buttons"><button class="cb-play"></button><button class="cb-replay">↺ 重播</button>
    <select class="cb-speed" aria-label="播放速度"><option value=".5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option></select>
    <label class="cb-ghost"><input type="checkbox">${ghostLabel}</label></div></div></aside></div>`;
  const $ = q => root.querySelector(q);
  const reader = $('.cb-reader'), pane = $('.cb-viewport'), stage = spec.createStage(pane);
  const readerSections = [...reader.querySelectorAll('section[data-section]')];
  const follow = $('.cb-follow input'), timeline = $('.cb-timebar'), ghostBox = $('.cb-ghost input');
  const playButton = $('.cb-play'), phaseEl = $('.cb-phase'), massEl = $('.cb-mass'), timeEl = $('.cb-time');
  timeline.max = stage.duration;
  const typesetDone = typeset(reader);
  const controller = new AbortController(), signal = controller.signal;
  const on = (target, type, fn) => target.addEventListener(type,fn,{signal});
  const button = (parent, text, fn) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    on(b,'click',fn); parent.append(b); return b;
  };
  let time = 0, action = null, playing = false, speed = 1, stopAt = stage.duration;
  let previous = null, lastTime = performance.now(), transition = null, seek = null, dirty = true;
  let active = -1, deferred = false, pointerDown = false, manualAction = false, frameId = 0;
  let binding, disposed = false, ghost = false, dark = false, activeView = '等轴';
  const chapterSelect = $('.cb-chapters');
  if (chapterSelect) on(chapterSelect, 'change', () => { if (chapterSelect.value) window.location.href = chapterSelect.value; });
  const nav = spec.sections.map((s,i) => button($('nav'),'§'+s.number,() => {
    manualAction = false;
    const relativeTop = readerSections[i].getBoundingClientRect().top - reader.getBoundingClientRect().top;
    reader.scrollTo({top: reader.scrollTop + relativeTop - 16,behavior:'smooth'});
  }));
  function morph(duration = 450) {
    if (previous) transition = { from:previous, start:performance.now(), duration };
    dirty = true;
  }
  function setPlaying(value) {
    playing = value; lastTime = performance.now();
    playButton.textContent = playing ? 'Ⅱ 暂停' : '▶ 播放';
    playButton.setAttribute('aria-pressed',playing);
  }
  function demoAction(s,a,manual = true) {
    if (stage.allows && !stage.allows(s-1,a-1)) return;
    manualAction = manual; deferred = false; morph(190); seek = null; action = {from:s-1,action:a-1,u:0};
    stage.select?.(-1); setPlaying(true);
  }
  function setTime(value) {
    if (!Number.isFinite(value)) return;
    if (action) morph(200);
    deferred = false; action = seek = null; stopAt = stage.duration;
    time = clamp(value,0,stage.duration); setPlaying(false); dirty = true;
  }
  function travel(value, auto, end = stage.duration) {
    morph(); action = null; stage.select?.(-1); setPlaying(false); stopAt = end;
    seek = {from:time,to:value,start:performance.now(),auto};
  }
  function setGhost(value) {
    morph(); ghost = ghostBox.checked = Boolean(value); $('.cb-ghost-key').hidden = !ghost;
  }
  function setTheme(value) {
    dark = value === true || value === 'dark'; root.dataset.theme = dark ? 'dark' : 'light';
    $('.cb-theme').setAttribute('aria-pressed',dark);
    $('.cb-theme').setAttribute('aria-label',dark ? '切换浅色主题' : '切换深色主题');
    stage.board.theme(dark); dirty = true;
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
    if (s.demo) demoAction(...s.demo,false); else travel(s.time ?? 0,false);
  }
  function blocked() {
    return pointerDown || (manualAction && action && playing) || !!reader.querySelector('[data-cell]:hover');
  }
  function setSection(index) {
    if (active === index) return;
    active = index;
    nav.forEach((b,i) => b.setAttribute('aria-current',i===index ? 'location' : 'false'));
    const section = spec.sections[index];
    $('.cb-figure').textContent = '图 ' + section.number + '　/　交互图版';
    $('.cb-stagehead h2').textContent = section.figure; $('.cb-guide').textContent = section.guide;
    if (blocked()) deferred = true; else guide();
  }
  function sectionAtReadingLine() {
    const line = reader.getBoundingClientRect().top + Math.min(130, reader.clientHeight * .2);
    let i = readerSections.findLastIndex(s => s.getBoundingClientRect().top <= line);
    if (reader.scrollTop > 0 && reader.scrollTop + reader.clientHeight >= reader.scrollHeight-2) i = readerSections.length-1;
    setSection(Math.max(0,i));
  }
  const observer = new IntersectionObserver(sectionAtReadingLine,{root:reader,rootMargin:'0px 0px -76% 0px'});
  readerSections.forEach(s => observer.observe(s));
  on(reader,'scroll',sectionAtReadingLine);
  on(root,'pointerdown',() => { pointerDown = true; });
  on(window,'pointerup',() => { pointerDown = false; });
  on(window,'pointercancel',() => { pointerDown = false; });
  on(follow,'change',guide);
  on($('.cb-theme'),'click',() => setTheme(!dark));
  const cameraButtons = new Map();
  function syncCameraButtons(name) {
    activeView = name === '复位' ? '等轴' : name;
    for (const [k, b] of cameraButtons) b.setAttribute('aria-pressed', k === activeView ? 'true' : 'false');
  }
  for (const name of ['等轴','正视','俯视','复位']) {
    const b = button($('.cb-cameras'),name,() => { stage.board.view(name); syncCameraButtons(name); });
    cameraButtons.set(name, b);
  }
  syncCameraButtons('等轴');
  on(pane, 'pointerdown', () => syncCameraButtons(''));
  const tickCount = Math.max(1, Math.round(stage.duration));
  const ticks = Array.from({ length: tickCount + 1 }, (_, k) => {
    const label = spec.tickLabels?.[k] ?? String(k);
    return button($('.cb-ticks'), label, () => travel(k, false));
  });
  let activeTick = -1;
  on(timeline,'input',() => setTime(Number(timeline.value)));
  on(playButton,'click',toggle);
  on($('.cb-replay'),'click',() => {
    if (action) demoAction(action.from+1,action.action+1); else travel(0,true);
  });
  on($('.cb-speed'),'change',e => { speed = Number(e.target.value); });
  on(ghostBox,'change',() => setGhost(ghostBox.checked));
  on(window,'keydown',e => {
    if (e.target.closest('input,button,select,textarea,[contenteditable=true]')) return;
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); toggle(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); travel(Math.min(stage.duration, Math.floor(time) + 1), false); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); travel(Math.max(0, Math.ceil(time) - 1), false); }
    else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (action) demoAction(action.from + 1, action.action + 1); else travel(0, true); }
    else if ((e.key === 'g' || e.key === 'G') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setGhost(!ghost); }
  });
  const api = {
    demoAction, setTime, setGhost, setTheme,
    play: () => setPlaying(true), pause: () => setPlaying(false),
    view: name => { stage.board.view(name); syncCameraButtons(name); },
    get time() { return time; }, get frame() { return previous; }, get snapshot() { return stage.snapshot; },
    get playing() { return playing; }, get duration() { return stage.duration; },
    select(i) { morph(200); stage.select?.(i); },
    previewAt(value) {
      if (!action && !seek && time === value && !playing) return;
      travel(clamp(value,0,stage.duration),false);
    },
    goToStep(k) {
      const start = Math.min(stage.duration-1,k); deferred = false; travel(start,true,start+1);
    },
    setParams(patch) {
      morph(); stage.setParams?.(patch); binding?.refresh?.(stage.snapshot);
      if (action && stage.allows && !stage.allows(action.from,action.action)) travel(time,false);
    },
    dispose() {
      disposed = true; cancelAnimationFrame(frameId); observer.disconnect(); controller.abort();
      stage.dispose(); root.replaceChildren(); root.classList.remove('cb');
    },
  };
  binding = spec.bind?.(reader,api); binding?.refresh?.(stage.snapshot);
  const actionDuration = stage.actionDuration ?? 1.8;
  function tick(now) {
    if (disposed) return;
    const dt = Math.max(0,now-lastTime)/1000; lastTime = now;
    if (deferred && !blocked()) guide();
    if (seek) {
      const f = clamp((now-seek.start)/450,0,1);
      time = mix(seek.from,seek.to,ease(f)); dirty = true;
      if (f===1) { setPlaying(seek.auto); seek = null; }
    } else if (playing) {
      if (action) {
        action.u = Math.min(1,action.u+dt*speed/actionDuration);
        if (action.u===1) setPlaying(false);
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
      phaseEl.textContent = String((next.phase ?? 0)+1).padStart(2,'0')+'　'+(next.phaseName ?? '');
      phaseEl.style.setProperty('--beat',((next.u ?? 0)*100)+'%');
      massEl.textContent = spec.readout
        ? spec.readout(next)
        : (typeof next.readout === 'string'
            ? next.readout
            : (Number.isFinite(next.deckMass) && Number.isFinite(next.airborne)
                ? '柱中 '+next.deckMass.toFixed(2)+' ＋ 在途 '+next.airborne.toFixed(2)
                : ''));
      const clock = 't = '+time.toFixed(2)+' / '+stage.duration.toFixed(1);
      timeEl.textContent = action ? '回放 '+(action.u*actionDuration).toFixed(2)+' / '+actionDuration.toFixed(2)+' s　·　'+clock : clock;
      timeline.value = time; timeline.style.setProperty('--fill',(100*time/stage.duration)+'%');
      const k = Math.min(tickCount, Math.floor(time + 1e-6));
      if (k !== activeTick) {
        ticks[activeTick]?.removeAttribute('aria-current');
        ticks[k]?.setAttribute('aria-current', 'step');
        activeTick = k;
      }
      binding?.time?.(time);
    }
    stage.board.draw(previous,now,changed); frameId = requestAnimationFrame(tick);
  }
  setTheme(false); setPlaying(false); setSection(0); tick(performance.now());
  if (typeof window !== 'undefined') {
    window.__dimensify = {
      profile: 'coral-book-4d',
      ready: false,
      api,
      setTime: v => api.setTime(v),
      getTime: () => api.time,
      setGhost: v => api.setGhost(v),
      setTheme: v => api.setTheme(v),
      view: v => api.view(v),
    };
    typesetDone.finally(() => {
      if (window.__dimensify?.api === api) {
        window.__dimensify.ready = true;
        window.__ready = true;
      }
    });
  }
  return api;
}
