import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const three = new URL('../kit/vendor/three/three.module.js', import.meta.url).href;
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three : specifier, context); } });
const { createCoralMaterial, ease, invEase } = await import('../kit/coral-book-4d.js');
for (const y of [0, 0.1, 1 / 6, 0.5, 5 / 6, 1]) {
  assert.ok(Math.abs(ease(invEase(y)) - y) < 1e-12, `invEase(${y})`);
}
for (const preset of ['paper', 'puck', 'hazard', 'accent', 'muted']) {
  const mat = createCoralMaterial(preset);
  const cap = () => mat.uniforms.cap.value.getHexString();
  const light = cap();
  mat.userData.theme(true);
  assert.notEqual(cap(), light);
  if (preset === 'paper') assert.equal(cap(), '3a3631');
  mat.userData.theme(false);
  assert.equal(cap(), light);
  mat.dispose();
}
const { DEFAULTS, PRESETS, solve: model } = await import('../examples/rl-ch1-book/model.js');
const { solve, evaluateStep } = await import('../examples/rl-ch1-book/stage.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + ' != ' + b);
for (const patch of Object.values(PRESETS)) {
  const params = { ...DEFAULTS, ...patch };
  const snap = model(params);
  for (const row of [...snap.kernel, ...snap.distributions]) {
    near(row.reduce((a, b) => a + b, 0), 1);
    assert.ok(row.every(v => v >= 0));
  }
  for (const t of [0, .22, .46, .65, .73, 1, 2.46, 3.98, 4.25, 5.999, 6]) {
    const frame = solve(params, t);
    near(frame.deckMass + frame.airborne, 1);
    assert.deepEqual(frame.tiles.map(tile => tile.base), solve(DEFAULTS, t).tiles.map(tile => tile.mass));
  }
}
assert.equal(model().distributions[4][8], 1);
assert.equal(model({ ...DEFAULTS, ...PRESETS.trap }).distributions[6][8], 0);
assert.equal(model({ ...DEFAULTS, ...PRESETS.wall }).environment[4][1][0].to, 4);
const wind = model({ ...DEFAULTS, ...PRESETS.wind });
near(wind.distributions[1][1], .65);
near(wind.distributions[1][4], .35);
for (const u of [.16, .46, .73, .94]) {
  const f = evaluateStep(wind, model(), 0, { from: 0, action: 1, u }, -1, true);
  near(f.deckMass + f.airborne, 1);
  near(f.routes.reduce((sum, r) => sum + r.load, 0), f.airborne);
  assert.ok(typeof f.equation === 'string' && f.equation.length > 0);
}
const trapFrame = evaluateStep(model({ ...DEFAULTS, ...PRESETS.trap }), model(), 3.9, null, 8, true);
assert.ok(trapFrame.equation.includes('Δ'), `expected Ghost delta in equation, got: ${trapFrame.equation}`);
assert.equal(trapFrame.tiles[4].policy[0].action, 0);
const baseStep1 = evaluateStep(model(), model(), 0.9, null, -1, false);
assert.ok(baseStep1.note.includes('s2=0.50') && baseStep1.note.includes('s4=0.50'), `expected tied maxima in note: ${baseStep1.note}`);
assert.equal(baseStep1.tiles[4].policy[0].action, 2);
const frontmatter = file => fs.readFileSync(path.join(ROOT, file), 'utf8').split(/^---\s*$/m)[1];
assert.equal(frontmatter('SKILL.md'), frontmatter('skills/dimensify/SKILL.md'));
for (const name of ['README.md', 'README.zh-CN.md', 'INSTALL.md', 'SKILL.md', 'skills/dimensify/SKILL.md',
    ...fs.readdirSync(path.join(ROOT, 'references')).map(name => 'references/' + name)]) {
  const file = path.join(ROOT, name);
  for (const [, url] of fs.readFileSync(file, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:https?:|#)/.test(url)) continue;
    assert.ok(fs.existsSync(path.resolve(path.dirname(file), url.split('#')[0])), name + ' -> ' + url);
  }
}
console.log('[OK] Theme palettes, grid-world transitions, four beats, Ghost and mass conservation');

const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const benchRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dimensify-bench-'));
try {
  const runPython = args => spawnSync(python, ['-B', ...args], { cwd: ROOT, encoding: 'utf8' });
  const coralBookTarget = path.join(benchRoot, 'coral book');
  execFileSync(python, ['-B', 'scripts/new_bench.py', coralBookTarget, '--title', '立体精读 <测试 & 4D>', '--with-vendor'], {
    cwd: ROOT, env: { ...process.env, npm_config_offline: 'true' },
  });
  const bookHtml = fs.readFileSync(path.join(coralBookTarget, 'index.html'), 'utf8');
  assert.ok(bookHtml.includes('立体精读 &lt;测试 &amp; 4D&gt;'));
  assert.ok(bookHtml.includes('./kit/coral-book-4d.css') && bookHtml.includes('./kit/katex/katex.min.css'));
  assert.ok(fs.existsSync(path.join(coralBookTarget, 'vendor', 'three', 'three.module.js')));
  assert.ok(fs.existsSync(path.join(coralBookTarget, 'vendor', 'three', 'three.core.js')));
  assert.ok(fs.existsSync(path.join(coralBookTarget, 'kit', 'vendor', 'OrbitControls.js')));
  for (const file of ['book.js', 'stage.js']) {
    const source = fs.readFileSync(path.join(coralBookTarget, file), 'utf8');
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: source });
  }
  const stageFile = path.join(coralBookTarget, 'stage.js');
  const stageSource = fs.readFileSync(stageFile, 'utf8');
  const { evaluateStep } = await import(pathToFileURL(stageFile));
  for (const rate of [0.1, 0.7, 1]) {
    for (const t of [0, 0.46, 0.73, 1, 1.46, 1.73, 2]) {
      const frame = evaluateStep(t, { rate }, true);
      assert.ok(Math.abs(frame.deckMass + frame.airborne - 1) < 1e-12);
      assert.deepEqual(frame.base, evaluateStep(t, { rate: 0.7 }).mass);
    }
    assert.deepEqual(evaluateStep(1.46, { rate }).loads, [(1 - rate) * rate, rate * rate]);
  }
  function expectGate(code, source, file = stageFile, target = coralBookTarget) {
    const original = fs.readFileSync(file, 'utf8');
    try {
      fs.writeFileSync(file, source);
      const result = runPython(['scripts/finalize.py', target, '--json']);
      assert.equal(result.status, 1, result.stderr);
      const failed = JSON.parse(result.stdout).gates.find(g => g.status === 'fail');
      assert.ok(failed.issues.some(i => i.code === code), JSON.stringify(failed));
    } finally {
      fs.writeFileSync(file, original);
    }
  }
  for (const forbidden of ['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshPhongMaterial',
                            'MeshLambertMaterial', 'RoomEnvironment', 'scene.environment = null']) {
    expectGate('lint/coral-style', stageSource + '\n' + forbidden);
  }
  const indexFile = path.join(coralBookTarget, 'index.html');
  for (const html of [bookHtml.replace('coral-book-4d.css', 'other.css'),
                      bookHtml.replace('coral-book-4d.js', 'other.js'),
                      bookHtml.replace('= mountCoralBook(', '= other('),
                      bookHtml.replace('<body>', '<body data-theme="dark-studio">'),
                      ...['primer-tokens.css', 'theme-studio.css'].map(css =>
                        bookHtml.replace('</head>', '<link rel="stylesheet" href="' + css + '"></head>'))]) {
    expectGate('lint/coral-style', html, indexFile);
  }
  expectGate('lint/coral-style', stageSource.replaceAll('createCoralStage(', 'other('));
  expectGate('phys/non-finite', stageSource.replace('step, u, phase,', 'probe: NaN, step, u, phase,'));
  expectGate('phys/nondeterministic', stageSource.replace('step, u, phase,', 'probe: Math.random(), step, u, phase,'));
  console.log('[OK] CoralBook style lock, finite deterministic motion, transfer mass and Ghost regression checks');
  assert.notEqual(runPython(['scripts/new_bench.py', coralBookTarget, '--with-vendor']).status, 0);
  assert.equal(fs.readFileSync(stageFile, 'utf8'), stageSource);

  const { book } = await import('../examples/rl-ch1-book/book.js');
  const { filmBook, markovStepTime } = await import('../examples/rl-ch1-filmbook/book.js');
  assert.equal(book.coverage.length, filmBook.coverage.length);
  assert.ok(book.coverage.length >= 9);
  assert.equal(filmBook.beats.length, 7);
  let cursor = 0;
  const scheduledBeats = filmBook.beats.map((b, index) => {
    assert.ok(Number.isFinite(b.duration) && b.duration > 0);
    const start = cursor;
    cursor += b.duration;
    return { ...b, index, start, end: cursor };
  });
  function assertFinite(value, label) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), label);
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) assertFinite(v, `${label}.${k}`);
    }
  }
  for (const b of scheduledBeats) {
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const out = b.direct(p, { beat: b, time: b.start + p * b.duration, totalDuration: cursor });
      assertFinite(out, `${b.id}@${p}`);
    }
  }
  assert.equal(scheduledBeats[0].direct(0.2).selected, 0);
  assert.equal(scheduledBeats[0].direct(0.5).selected, 8);
  assert.equal(scheduledBeats[0].direct(0.8).selected, 5);
  const chainBeat = scheduledBeats.find(b => b.id === 'markov-chain');
  for (let step = 0; step <= 6; step++) {
    const t = markovStepTime(step, chainBeat);
    assert.ok(t >= chainBeat.start && t < chainBeat.end, `step ${step} inside beat`);
    const localP = (t - chainBeat.start) / chainBeat.duration;
    const mt = chainBeat.direct(localP).modelTime;
    assert.ok(Math.abs(mt - step) < (step === 6 ? 1e-3 : 1e-9), `step ${step} -> modelTime ${mt}`);
  }

  const filmBookTarget = path.join(benchRoot, 'film book');
  fs.cpSync(path.join(ROOT, 'examples', 'rl-ch1-filmbook'), filmBookTarget, { recursive: true });
  const filmHtmlPath = path.join(filmBookTarget, 'index.html');
  const filmHtml = fs.readFileSync(filmHtmlPath, 'utf8')
    .replaceAll('../../kit/katex/', pathToFileURL(path.join(ROOT, 'kit', 'katex')).href + '/')
    .replaceAll('../../kit/', pathToFileURL(path.join(ROOT, 'kit')).href + '/')
    .replace('mountFilmBook(', 'mountFilmBook(');
  fs.writeFileSync(filmHtmlPath, filmHtml);
  const filmStagePath = path.join(filmBookTarget, 'stage.js');
  const filmStageSrc = fs.readFileSync(filmStagePath, 'utf8');
  expectGate('lint/coral-style', filmStageSrc + '\nMeshStandardMaterial', filmStagePath, filmBookTarget);
  expectGate('lint/coral-style', filmHtml.replace('film-book.css', 'other.css'), filmHtmlPath, filmBookTarget);

  const filmScaffold = path.join(benchRoot, 'film-scaffold');
  execFileSync(python, ['-B', 'scripts/new_bench.py', filmScaffold, '--mode', 'filmbook', '--title', '影片脚手架测试', '--with-vendor'], {
    cwd: ROOT, env: { ...process.env, npm_config_offline: 'true' },
  });
  for (const rel of ['index.html', 'book.js', 'stage.js', 'kit/film-book.js', 'kit/film-book.css', 'kit/coral-book-4d.js', 'vendor/three/three.module.js']) {
    assert.ok(fs.existsSync(path.join(filmScaffold, rel)), `missing ${rel}`);
  }
  for (const file of ['book.js', 'stage.js']) {
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(path.join(filmScaffold, file), 'utf8') });
  }
  const scaffoldStagePath = path.join(filmScaffold, 'stage.js');
  const scaffoldStageMod = await import(pathToFileURL(scaffoldStagePath));
  assert.ok(Math.abs(scaffoldStageMod.evaluateStep(1.46, { rate: 0.7 }, true).deckMass + scaffoldStageMod.evaluateStep(1.46, { rate: 0.7 }, true).airborne - 1) < 1e-12);
  expectGate('lint/coral-style', fs.readFileSync(scaffoldStagePath, 'utf8') + '\nMeshStandardMaterial', scaffoldStagePath, filmScaffold);

  const finalizeDir = path.join(coralBookTarget, '.finalize');
  fs.mkdirSync(finalizeDir, { recursive: true });
  for (let i = 0; i < 5; i++) fs.mkdirSync(path.join(finalizeDir, `run-old-${i}`), { recursive: true });
  expectGate('lint/coral-style', stageSource + '\nMeshStandardMaterial', stageFile, coralBookTarget);
  const remainingRuns = fs.readdirSync(finalizeDir).filter(n => n.startsWith('run-'));
  assert.ok(remainingRuns.length <= 3, `expected <= 3 run dirs, got ${remainingRuns.length}`);

  const pedOut = execFileSync(python, ['-B', '-c', `
import json, pathlib, sys
sys.path.insert(0, 'scripts')
import finalize
for target in ('examples/rl-ch1-book', 'examples/rl-ch1-filmbook', 'examples/physics-wave-optics'):
    demo = pathlib.Path(target).resolve()
    entry = demo / 'index.html'
    cfg = finalize.Entry(entry.read_text(encoding='utf-8-sig'))
    coral = finalize.coral_sources(demo, entry, cfg)
    ped = finalize.inspect_pedagogy(coral, demo)
    assert ped['sections'] >= 4 and ped['interactiveAnchors'] >= 8, (target, ped)
    assert ped['coverageItems'] >= 8 and isinstance(ped['missingGlyphs'], str), (target, ped)
print('OK')
`], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(pedOut.trim(), 'OK');

  const optics = await import('../examples/physics-wave-optics/model.js');
  assert.ok(Math.abs(optics.arThicknessNm(1.38) - 99.6377) < 0.1);
  near(optics.newtonDarkRingRadiusMm(1, 2.0, 550), Math.sqrt(2.0 * 550e-9) * 1000);
  assert.equal(optics.singleSlitIntensity(0, 1.40), 1);
  assert.ok(optics.singleSlitIntensity(optics.LAMBDA_DIFF_UM / 1.40, 1.40) < 1e-12);
  near(optics.solve({ slitWidthUm: 0.70 }, 1.5).centralWidth, 2 * optics.solve({ slitWidthUm: 1.40 }, 1.5).centralWidth);
  assert.deepEqual(optics.missingOrders(4, 9), [4, 8]);
  const q3 = optics.doubleSlitSummary(0.70, 4.0);
  assert.equal(q3.mMax, 5);
  assert.equal(q3.visibleCount, 9);
  assert.deepEqual(q3.missing, [4]);
  near(optics.q3LastVisibleIntensity(), 8 / (25 * Math.PI * Math.PI));
  near(optics.malusThreePolarizers(45).afterP3, 0.125);
  near(optics.malusThreePolarizers(0).afterP3, 0);
  near(optics.malusThreePolarizers(90).afterP3, 0);
  near(optics.malusThreePolarizers(30).afterP3, 3 / 32);
  near(optics.wavelengthInMediumNm(550, 1.5), 550 / 1.5);
  const ob38 = optics.obliqueFilmOpticalPath(0.40, 1.0, 1.50, 38);
  assert.ok(ob38.geomOpdUm < ob38.wrongOpdUm && ob38.adUm > 0);
  assert.equal(optics.threeLayerReflection(0).netHalfWave, 0.5);
  assert.equal(optics.threeLayerReflection(1).netHalfWave, 0);
  assert.equal(optics.threeLayerReflection(2).netHalfWave, 0.5);
  assert.ok(optics.newtonDarkRingRadiusMm(1, 2.0, 550, 1.33, 0) < optics.newtonDarkRingRadiusMm(1, 2.0, 550, 1.0, 0));
  assert.ok(optics.newtonDarkRingRadiusMm(1, 2.0, 550, 1.0, 0.1) < optics.newtonDarkRingRadiusMm(1, 2.0, 550, 1.0, 0));
  assert.ok(optics.malusNCascade(10).ratioToI1 > 0.79);

  // Jargon-free, explicit legend/relation, and RL t=0 equation regression checks
  const jargonRe = /鬼影|钉为基线|活影片|四拍因果|先猜后演/;
  for (const rel of [
    'kit/coral-book-4d.js', 'kit/film-book.js',
    'examples/physics-wave-optics/book.js', 'examples/physics-wave-optics/content.js', 'examples/physics-wave-optics/stage.js',
    'examples/rl-ch1-book/book.js', 'examples/rl-ch1-book/content.js', 'examples/rl-ch1-book/stage.js',
    'examples/rl-ch1-filmbook/book.js',
  ]) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!jargonRe.test(txt), `unexpected AI jargon in ${rel}`);
  }
  const opticsContent = fs.readFileSync(path.join(ROOT, 'examples/physics-wave-optics/content.js'), 'utf8');
  const opticsCjkCount = (opticsContent.match(/[\u4e00-\u9fff]/g) || []).length;
  assert.ok(opticsCjkCount >= 6000, `expected deep textbook density (>=6000 CJK chars), got ${opticsCjkCount}`);
  const { book: opticsBook } = await import('../examples/physics-wave-optics/book.js');
  assert.equal(opticsBook.timeMode, 'section-loop');
  assert.ok(typeof opticsBook.sectionForTime === 'function');
  assert.equal(opticsBook.sectionForTime(3.2), 3);
  assert.ok(opticsBook.sections.every(s => s.compass && Array.isArray(s.legend) && s.legend.length > 0 && s.relation?.kind));
  assert.ok(opticsBook.sections.every(s => Array.isArray(s.cues) && s.cues.length >= 4));
  const declaredCues = new Set(opticsBook.sections.flatMap(s => s.cues.map(c => c.id)));
  const domCues = [...opticsContent.matchAll(/data-cue="([^"]+)"/g)].map(m => m[1]);
  assert.equal(domCues.length, declaredCues.size);
  for (const id of domCues) assert.ok(declaredCues.has(id), `undeclared cue ${id}`);
  assert.ok(opticsBook.presets.every(p => typeof p.section === 'string' && p.section.length > 0));
  assert.ok(Array.isArray(book.legend) && book.legend.length > 0);
  assert.ok(book.sections.every(s => s.relation?.kind));
  const rlInit = solve(DEFAULTS, 0);
  assert.ok(!rlInit.equation.includes('→ 0.00'), `t=0 equation should not say -> 0.00: ${rlInit.equation}`);

  const loopTarget = path.join(benchRoot, 'section-loop-bench');
  execFileSync(python, ['-B', 'scripts/new_bench.py', loopTarget, '--title', '单节循环测试', '--time-mode', 'section-loop', '--with-vendor'], {
    cwd: ROOT, env: { ...process.env, npm_config_offline: 'true' },
  });
  for (const file of ['book.js', 'stage.js']) {
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(path.join(loopTarget, file), 'utf8') });
  }
  const loopStage = await import(pathToFileURL(path.join(loopTarget, 'stage.js')));
  const loopBookMod = await import(pathToFileURL(path.join(loopTarget, 'book.js')));
  assert.equal(loopBookMod.book.timeMode, 'section-loop');
  assert.equal(loopBookMod.book.sections.length, 2);
  const loopF0 = loopStage.evaluateStep(0.35, { freqHz: 2.0, phaseDeg: 0 }, true);
  assert.ok(Math.abs(loopF0.lambdaCm - 6.0) < 1e-12);
  assert.ok(loopF0.equation.includes('Δ'));
  const loopLintPhys = runPython(['scripts/finalize.py', loopTarget, '--json']);
  assert.equal(loopLintPhys.status, 0, loopLintPhys.stdout + loopLintPhys.stderr);
  const loopReport = JSON.parse(loopLintPhys.stdout);
  assert.ok(loopReport.ok, JSON.stringify(loopReport));

  const pedCleanOut = execFileSync(python, ['-B', '-c', `
import pathlib, sys
sys.path.insert(0, 'scripts')
import finalize
demo = pathlib.Path('examples/physics-wave-optics').resolve()
entry = demo / 'index.html'
cfg = finalize.Entry(entry.read_text(encoding='utf-8-sig'))
coral = finalize.coral_sources(demo, entry, cfg)
ped = finalize.inspect_pedagogy(coral, demo)
assert ped['warnings'] == [], ped['warnings']
print('OK')
`], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(pedCleanOut.trim(), 'OK');

  const pedWarnTarget = path.join(benchRoot, 'ped-warn-bench');
  fs.cpSync(loopTarget, pedWarnTarget, { recursive: true });
  const pedWarnBook = path.join(pedWarnTarget, 'book.js');
  const warnSrc = fs.readFileSync(pedWarnBook, 'utf8')
    .replace("sections: [", "coverage: [{ kind: 'definition', label: '等厚/等倾条纹', section: 'wave' }],\n  sections: [")
    .replace("<th>物理量（单位）</th>", "");
  fs.writeFileSync(pedWarnBook, warnSrc + "\nconst _rawWarnProbe = { note: 'd_min = 1' };\n");
  const pedWarnOut = execFileSync(python, ['-B', '-c', `
import pathlib, sys
sys.path.insert(0, 'scripts')
import finalize
demo = pathlib.Path(${JSON.stringify(pedWarnTarget)}).resolve()
entry = demo / 'index.html'
cfg = finalize.Entry(entry.read_text(encoding='utf-8-sig'))
coral = finalize.coral_sources(demo, entry, cfg)
ped = finalize.inspect_pedagogy(coral, demo)
assert ped['rawIdentifiers'], ped
assert ped['coverageGaps'], ped
assert any('物理量' in w for w in ped['warnings']), ped['warnings']
print('OK')
`], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(pedWarnOut.trim(), 'OK');
  console.log('[OK] FilmBook beat choreography, physics-wave-optics Lecture 24 model, section-loop scaffold, pedagogy lint and finalize pruning');
} finally {
  fs.rmSync(benchRoot, { recursive: true, force: true });
}
