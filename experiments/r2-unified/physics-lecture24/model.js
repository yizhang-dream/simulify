export const wavelength = 0.16;

export function blend(from, to, fraction) {
  return from + (to - from) * fraction;
}

export function progress(time, start, end) {
  const fraction = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

export function sinc(beta) {
  return beta === 0 ? 1 : Math.sin(beta) / beta;
}

export function diffraction(coordinate) {
  return sinc(Math.PI * coordinate) ** 2;
}

export function interference(coordinate, ratio) {
  return Math.cos(Math.PI * ratio * coordinate) ** 2;
}

export function slitFrame(beat, time, width) {
  const firstMinimum = wavelength / width;
  const sweep = beat === 'wavelets' ? 0 : beat === 'phasor-curl' ? time : 1;
  const sine = firstMinimum * sweep;
  const beta = Math.PI * sweep;
  return { firstMinimum, sine, beta, field: sinc(beta), intensity: sinc(beta) ** 2 };
}

export function phasors(beta, count, length) {
  const step = length / count;
  const origins = [[0, 0]];
  for (let index = 0; index < count; index++) {
    const phase = beta * (2 * (index + 0.5) / count - 1);
    const [real, imaginary] = origins[index];
    origins.push([real + step * Math.cos(phase), imaginary + step * Math.sin(phase)]);
  }
  return origins;
}

export function doubleSlitFrame(beat, time, ratio) {
  const weighting = beat === 'two-slit-mod' ? 0.35 * progress(time, 0.18, 1) : blend(0.35, 1, time);
  const order = Math.round(ratio);
  const at = order / ratio;
  return { weighting, order, at, spacing: 1 / ratio, orderHeight: blend(1, diffraction(at), weighting) };
}

export function polarizationFrame(beat, time, angle) {
  const insertion = beat === 'malus-revive' ? progress(time, 0.07, 0.58) : 0;
  const radians = angle * Math.PI / 180;
  const vertical = angle === 90 ? 0 : Math.cos(radians);
  const horizontal = Math.sin(radians);
  const afterFirst = Math.SQRT1_2;
  const afterMiddle = afterFirst * vertical;
  const projected = afterMiddle * horizontal * insertion;
  const components = [
    [afterFirst, 0],
    [blend(afterFirst, afterMiddle * vertical, insertion), projected],
    [0, projected],
  ];
  const packet = beat === 'transverse-e' ? 0.47 * time : beat === 'crossed-zero' ? blend(0.47, 1, time) : time;
  return { radians, insertion, packet, components, afterFirst: 0.5, transmission: projected ** 2 };
}
