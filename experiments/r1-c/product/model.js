export const storyboard = await (await fetch(new URL('./process-spec.json', import.meta.url))).json();
export const defaults = { tailHours: 35, continueMinutes: 40 };
export const age = 20;
export const systemTail = hours => Math.exp(-hours * (1 / 40 + 1 / 60));

export function stageTail(minutes, remaining) {
  const elapsed = minutes / 10;
  let term = 1, sum = 1;
  for (let count = 1; count < remaining; count++) {
    term *= elapsed / count;
    sum += term;
  }
  return Math.exp(-elapsed) * sum;
}

const countMean = age / 10;
const unfinished = [1, countMean, countMean ** 2 / 2];
export const weights = unfinished.map(term => term / unfinished.reduce((sum, next) => sum + next));
