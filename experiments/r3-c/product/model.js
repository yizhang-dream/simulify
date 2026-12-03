export const meanStage = 10;
export const observedAt = 20;
export const requestedDelta = 20;

export function countTerms(elapsed) {
  const scaled = elapsed / meanStage;
  return [1, scaled, scaled ** 2 / 2];
}

export function tail(elapsed, stages = 3) {
  return Math.exp(-elapsed / meanStage)
    * countTerms(elapsed).slice(0, stages).reduce((total, term) => total + term, 0);
}

export function posterior() {
  const terms = countTerms(observedAt);
  const total = terms.reduce((sum, term) => sum + term, 0);
  return terms.map(term => term / total);
}

export function contributions(delta) {
  return posterior().map((weight, finished) => weight * tail(delta, 3 - finished));
}

export function conditionalTail(delta) {
  return tail(observedAt + delta) / tail(observedAt);
}

export function sweepElapsed(delta, time) {
  return delta * Math.min(time / .8, 1);
}
