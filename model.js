export const sampleRate = 12000;
export const windowSeconds = 3;
const weights = [1, 0.85, 0.9, 0.9, 0.55];

export function measure(signal) {
  if (!signal.length) throw Error("Audio is empty.");
  let energy = 0,
    high = 0,
    middle = 0,
    previous = 0,
    lowPass = 0,
    peak = 0;
  const blocks = [];
  let blockEnergy = 0;
  for (let i = 0; i < signal.length; i++) {
    const s = Number.isFinite(signal[i]) ? signal[i] : 0;
    energy += s * s;
    high += (s - previous) ** 2;
    lowPass += 0.12 * (s - lowPass);
    middle += (s - lowPass) ** 2;
    previous = s;
    peak = Math.max(peak, Math.abs(s));
    blockEnergy += s * s;
    if ((i + 1) % 600 === 0 || i + 1 === signal.length) {
      blocks.push(Math.sqrt(blockEnergy / ((i % 600) + 1)));
      blockEnergy = 0;
    }
  }
  const rms = Math.sqrt(energy / signal.length);
  const mean = blocks.reduce((sum, x) => sum + x, 0) / blocks.length;
  const spread = Math.sqrt(blocks.reduce((sum, x) => sum + (x - mean) ** 2, 0) / blocks.length);
  return [
    Math.max(-72, 20 * Math.log10(rms + 1e-8)),
    Math.log1p(high / (energy + 1e-12)),
    middle / (energy + 1e-12),
    spread / (mean + 1e-6),
    Math.min(12, peak / (rms + 1e-6)),
  ];
}

function squared(a, b) {
  return a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0);
}

export function cluster(rows, count) {
  if (!rows.length || !Number.isInteger(count) || count < 1 || count > 8)
    throw Error("Choose 1–8 excerpts and supply audio.");
  const means = weights.map(
    (_, i) => rows.reduce((sum, row) => sum + row.features[i], 0) / rows.length,
  );
  const floors = [3, 0.04, 0.07, 0.08, 0.25];
  const scales = means.map((m, i) =>
    Math.max(
      floors[i],
      Math.sqrt(rows.reduce((sum, row) => sum + (row.features[i] - m) ** 2, 0) / rows.length),
    ),
  );
  const points = rows.map((row) =>
    row.features.map((x, i) => ((x - means[i]) * weights[i]) / scales[i]),
  );
  const ds = points.map((a) => points.map((b) => squared(a, b)));
  const minimum = (xs) => xs.indexOf(Math.min(...xs));
  const centers = [minimum(ds.map((dsRow) => dsRow.reduce((a, b) => a + b, 0)))];
  while (centers.length < Math.min(count, rows.length)) {
    const nearest = ds.map((dsRow) => Math.min(...centers.map((i) => dsRow[i])));
    const furthest = nearest.indexOf(Math.max(...nearest));
    if (nearest[furthest] < 0.015) break;
    centers.push(furthest);
  }
  const assign = () => ds.map((dsRow) => minimum(centers.map((i) => dsRow[i])));
  let labels = assign();
  for (let iteration = 0; iteration < 20; iteration++) {
    let changed = false;
    centers.forEach((old, group) => {
      const members = labels.map((label, i) => (label === group ? i : -1)).filter((i) => i >= 0);
      const loss = (i) => members.reduce((sum, j) => sum + ds[i][j], 0);
      const best = members[minimum(members.map(loss))];
      if (best !== undefined && loss(best) < loss(old) - 1e-8) {
        centers[group] = best;
        changed = true;
      }
    });
    if (!changed) break;
    labels = assign();
  }
  const ordered = centers.map((center, id) => ({ center, id })).sort((a, b) => a.center - b.center);
  return {
    groups: ordered.map(({ center, id }) => ({
      center,
      members: labels.flatMap((x, i) => (x === id ? [i] : [])),
    })),
    labels: labels.map((x) => ordered.findIndex((g) => g.id === x)),
  };
}

export function analyze(signal, count = 3) {
  if (!signal.length || signal.length > sampleRate * 480)
    throw Error("Use an audio clip up to eight minutes.");
  const hop = sampleRate * windowSeconds,
    rows = [];
  for (let start = 0; start < signal.length; start += hop) {
    const end = Math.min(signal.length, start + hop);
    rows.push({
      start: start / sampleRate,
      end: end / sampleRate,
      features: measure(signal.subarray(start, end)),
    });
  }
  return { rows, ...cluster(rows, count) };
}

export function example() {
  const sound = new Float32Array(sampleRate * 30);
  let seed = 3917;
  for (let i = 0; i < sound.length; i++) {
    const t = i / sampleRate,
      kind = [0, 0, 1, 1, 2, 2, 0, 1, 2, 0][Math.floor(t / 3)];
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    const envelope = Math.min(1, (t % 3) * 20, (3 - (t % 3)) * 20);
    if (kind === 0)
      sound[i] =
        0.15 *
        envelope *
        (Math.sin(2 * Math.PI * 130 * t) + 0.18 * Math.sin(2 * Math.PI * 260 * t));
    if (kind === 1)
      sound[i] = 0.4 * envelope * Math.exp(-12 * (t % 0.5)) * Math.sin(2 * Math.PI * 660 * t);
    if (kind === 2) sound[i] = 0.18 * envelope * noise * (0.78 + 0.22 * Math.sin(2 * Math.PI * t));
  }
  return sound;
}
