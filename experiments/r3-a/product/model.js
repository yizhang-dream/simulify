export const meanMinutes = 10;
export const observationMinutes = 20;
export const defaultExtraMinutes = 20;

export function poissonMasses(minutes) {
  const u = minutes / meanMinutes;
  const zero = Math.exp(-u);
  return [zero, zero * u, zero * u * u / 2];
}

export const sum = values => values.reduce((total, value) => total + value, 0);
export const survival = minutes => sum(poissonMasses(minutes));
export const observedMasses = poissonMasses(observationMinutes);
export const evidence = sum(observedMasses);
export const posterior = observedMasses.map(mass => mass / evidence);

export function residual(extraMinutes) {
  const [zero, one, two] = poissonMasses(extraMinutes);
  const tails = [zero + one + two, zero + one, zero];
  const weighted = tails.map((tail, index) => posterior[index] * tail);
  return { tails, weighted, total: sum(weighted), reference: zero };
}
