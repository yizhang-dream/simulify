export const componentMeans = [40, 60];
export const deviceRate = componentMeans.reduce((rate, mean) => rate + 1 / mean, 0);
export const age = 20;
export const repairMean = 10;
export const repairStages = 3;

export const deviceTail = hours => Math.exp(-deviceRate * hours);

export function erlangTail(minutes, stages) {
  const elapsed = minutes / repairMean;
  let term = 1;
  let sum = 1;
  for (let count = 1; count < stages; count++) {
    term *= elapsed / count;
    sum += term;
  }
  return Math.exp(-elapsed) * sum;
}

export const repairTail = minutes => erlangTail(minutes, repairStages);
export const repairConditional = delta => repairTail(age + delta) / repairTail(age);
export const raceTimes = [[31, 54], ...Array.from({ length: 7 }, (_, index) =>
  componentMeans.map((mean, lane) => -mean * Math.log1p(-(((index + .3) * [.618, .414][lane]) % 1))))];

const elapsed = age / repairMean;
export const repairWeights = [1, elapsed, elapsed ** 2 / 2].map(value => value * Math.exp(-elapsed) / repairTail(age));

function exponential(index, shift) {
  const rank = (((index + 1) * .6180339887 + (shift + 1) * .4142135623) % 1 + .01) % .99;
  return -repairMean * Math.log1p(-rank);
}

export const repairActors = [5, 10, 10].flatMap((count, station) => Array.from({ length: count }, (_, index) => {
  const spent = 3 + (index % 5) * 2;
  const previous = Array.from({ length: station }, () => (age - spent) / station);
  const following = Array.from({ length: repairStages - station - 1 }, (_, next) => exponential(index, next + station + 1));
  return { station, index, count, durations: [...previous, (station ? spent : age) + exponential(index, station), ...following] };
})).concat(Array.from({ length: 5 }, (_, index) => ({
  station: -1, index, count: 5, durations: [2 + index * .4, 4 + index * .2, 5 + index * .3],
})));

export function repairPosition(minutes, durations) {
  let elapsed = minutes;
  for (const [index, duration] of durations.entries()) {
    if (elapsed < duration) return { index, fraction: elapsed / duration };
    elapsed -= duration;
  }
  return { index: durations.length, fraction: Math.min(1, elapsed / 5) };
}
