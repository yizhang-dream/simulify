export const observedMinutes = 20;
export const defaultWait = 20;
export const maxWait = 45;
export const meanStageMinutes = 10;

export function stageMasses(minutes) {
  const scaledTime = minutes / meanStageMinutes;
  const exponent = Math.exp(-scaledTime);
  return [exponent, scaledTime * exponent, scaledTime ** 2 * exponent / 2];
}

const sum = values => values.reduce((total, value) => total + value, 0);
export const observedMasses = Object.freeze(stageMasses(observedMinutes));
export const denominator = sum(observedMasses);
export const posterior = Object.freeze(observedMasses.map(mass => mass / denominator));
export const numerator = sum(stageMasses(observedMinutes + defaultWait));

export function continuedRepair(minutes) {
  const [zero, one, two] = stageMasses(minutes);
  const survival = [zero + one + two, zero + one, zero];
  const contributions = survival.map((value, index) => value * posterior[index]);
  return { minutes, survival, contributions, total: sum(contributions), exponential: zero };
}

export const fixed = value => value.toFixed(4);
