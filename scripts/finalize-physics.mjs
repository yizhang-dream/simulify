import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { isDeepStrictEqual } from 'node:util';

const { model, imports, ranges } = JSON.parse(readFileSync(0, 'utf8'));
const prefixes = Object.keys(imports).filter((key) => key.endsWith('/')).sort((a, b) => b.length - a.length);
registerHooks({
  resolve(specifier, context, nextResolve) {
    const prefix = prefixes.find((key) => specifier.startsWith(key));
    const target = imports[specifier] ?? (prefix && imports[prefix] + specifier.slice(prefix.length));
    return nextResolve(target || specifier, context);
  },
});

function nonFinite(value, path = 'snapshot', seen = new Set()) {
  if (typeof value === 'number' && !Number.isFinite(value)) return path + '=' + value;
  if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    const entries = value instanceof Map ? Array.from(value, (pair, i) => [i, pair])
      : Object.entries(value instanceof Set ? [...value] : value);
    for (const [key, item] of entries) {
      const result = nonFinite(item, path + '.' + key, seen);
      if (result) return result;
    }
  }
  return null;
}

function parameterSamples(defaults, module) {
  const samples = [['defaults', defaults]];
  const bounds = { ...ranges, ...module.PARAM_RANGES, ...module.PARAM_BOUNDS };
  const low = {}, high = {};
  for (const [key, bound] of Object.entries(bounds)) {
    if (!(key in defaults)) continue;
    const [min, max] = Array.isArray(bound) ? bound : [bound.min, bound.max];
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) continue;
    low[key] = min;
    high[key] = max;
    for (const value of [min, min / 2 + max / 2, max]) {
      samples.push([key + '=' + value, { ...defaults, [key]: value }]);
    }
  }
  if (Object.keys(low).length > 1) {
    samples.push(['all minima', { ...defaults, ...low }], ['all maxima', { ...defaults, ...high }]);
  }
  for (const [key, value] of Object.entries(defaults)) {
    if (typeof value === 'boolean') samples.push([key + '=' + !value, { ...defaults, [key]: !value }]);
  }
  for (const [name, patch] of Object.entries(module.PRESETS ?? {})) {
    samples.push([name, { ...defaults, ...patch }]);
  }
  return samples;
}

async function check() {
  let module;
  try {
    module = await import(model);
  } catch (error) {
    if (error instanceof ReferenceError && /^(document|window|HTMLElement) is not defined$/.test(error.message)) {
      return { deferred: 'browser globals used during import' };
    }
    throw error;
  }
  const duration = module.DURATION ?? 1;
  const contract = (got) => ({
    code: 'phys/contract', expected: 'finite DURATION and callable solver', got,
  });
  if (!Number.isFinite(duration) || duration <= 0) return contract('DURATION ' + duration);
  let solve = module.solve;
  if (!solve && typeof module.evaluateStep === 'function') {
    solve = (params, time) => module.evaluateStep(time, params, true);
  }
  let defaults = module.DEFAULTS;
  if (typeof solve !== 'function' && typeof module.createModel === 'function') {
    const instance = module.createModel({ t: 0, duration, subscribe: () => () => {} });
    if (typeof instance?.evaluate !== 'function' || typeof instance?.getParams !== 'function') {
      return contract('createModel lacks evaluate(t, params) or getParams()');
    }
    solve = (params, time) => instance.evaluate(time, params);
    defaults = instance.getParams();
  }
  if (typeof solve !== 'function' && typeof module.observe === 'function') {
    solve = (params, time) => module.observe({ ...params, time });
  }
  if (typeof solve !== 'function') return contract('no callable solver');
  defaults ??= {};
  for (const [label, params] of parameterSamples(defaults, module)) {
    for (const t of new Set([0, .16, .46, .73, .94].map(u => u * Math.min(1, duration))
      .concat([duration / 2, duration]))) {
      const where = label + ', t=' + t;
      try {
        const pair = [];
        for (let run = 0; run < 2; run++) {
          const input = structuredClone(params);
          const snapshot = await solve(input, t);
          if (snapshot === undefined || snapshot === null) return contract(where + ': empty snapshot');
          const invalid = nonFinite(snapshot);
          if (invalid) {
            return { code: 'phys/non-finite', expected: 'finite numeric values', got: where + ': ' + invalid };
          }
          pair.push(structuredClone(snapshot));
          if (!isDeepStrictEqual(input, params)) {
            return { code: 'phys/nondeterministic', expected: 'unchanged params', got: where + ': params mutated' };
          }
        }
        if (!isDeepStrictEqual(...pair)) {
          return { code: 'phys/nondeterministic', expected: 'identical snapshots', got: where + ': snapshots differ' };
        }
      } catch (error) {
        return { code: 'phys/solve-error', expected: 'successful sample', got: where + ': ' + error.message };
      }
    }
  }
  return null;
}

try {
  console.log(JSON.stringify(await check()));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
