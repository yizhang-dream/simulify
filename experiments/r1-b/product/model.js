export const initial = { extraHours: 15, extraMinutes: 20 };
export const deviceCut = 20;
export const repairCut = 20;
export const deviceMeans = [40, 60];
export const repairMean = 10;
export const deviceRate = deviceMeans.reduce((sum, mean) => sum + 1 / mean, 0);
export const exponential = (time, mean) => Math.exp(-time / mean);
export const deviceSurvival = time => Math.exp(-deviceRate * time);

export function repairLayers(time) {
  const scaled = time / repairMean;
  const first = exponential(time, repairMean);
  return [first, first * scaled, first * scaled ** 2 / 2];
}

export const repairSurvival = time => repairLayers(time).reduce((sum, layer) => sum + layer, 0);
export const repairDensity = time => repairLayers(time)[2] / repairMean;
export const repairConditional = extra => repairSurvival(repairCut + extra) / repairSurvival(repairCut);
export const repairPosterior = repairLayers(repairCut).map(layer => layer / repairSurvival(repairCut));
