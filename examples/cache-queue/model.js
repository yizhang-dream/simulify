export const CAPACITY = 40;
export const BURST_SECONDS = 5;
export const DURATION = 15;
export const DEFAULTS = { mode: 'read', rate: 100, sustained: false, time: 3 };

export function observe({ mode, rate, sustained, time }) {
  const activeTime = sustained ? time : Math.min(time, BURST_SECONDS);
  const active = sustained || time < BURST_SECONDS;
  const hitRate = mode === 'read' ? 0.9 : 0;
  const databaseDemand = rate * (1 - hitRate);
  const peakService = Math.min(CAPACITY, databaseDemand);
  const overflow = Math.max(0, databaseDemand - CAPACITY) * activeTime;
  const drained = mode === 'queue' ? Math.min(overflow, (time - activeTime) * CAPACITY) : 0;
  const pending = mode === 'queue' ? overflow - drained : 0;
  const rejected = mode === 'queue' ? 0 : overflow;
  return {
    arrivalRate: active ? rate : 0, cacheRate: active ? rate * hitRate : 0,
    serviceRate: active ? peakService : pending > 0 ? CAPACITY : 0,
    pending: Math.round(pending), rejected: Math.round(rejected),
    serviced: Math.round(peakService * activeTime + drained),
    cached: Math.round(rate * hitRate * activeTime),
  };
}

export function restore(search) {
  const q = new URLSearchParams(search);
  function number(key, min, max, fallback) {
    const raw = q.get(key);
    const value = Number(raw);
    return raw?.trim() && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  }
  return {
    mode: ['read', 'write', 'queue'].includes(q.get('mode')) ? q.get('mode') : DEFAULTS.mode,
    rate: Math.round(number('rate', 20, 160, DEFAULTS.rate)),
    sustained: q.get('sustained') === '1',
    time: Math.round(10 * number('t', 0, DURATION, DEFAULTS.time)) / 10,
  };
}
