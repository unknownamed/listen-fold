import test from "node:test";
import assert from "node:assert/strict";
import { analyze, measure, example, sampleRate, cluster } from "./model.js";
test("silent samples stay finite and collapse into one listening group", () => {
  const r = analyze(new Float32Array(sampleRate * 10), 4);
  assert.equal(r.groups.length, 1);
  assert.equal(r.rows.length, 4);
  assert.ok(r.rows.every((x) => x.features.every(Number.isFinite)));
});
test("original synthetic fixture recovers three acoustic patterns across time", () => {
  const r = analyze(example());
  assert.deepEqual(r.labels, [0, 0, 1, 1, 2, 2, 0, 1, 2, 0]);
});
test("each center belongs to its group and coverage includes every window exactly once", () => {
  const r = analyze(example(), 4);
  assert.ok(r.groups.every((g) => g.members.includes(g.center)));
  assert.deepEqual(
    r.groups.flatMap((g) => g.members).sort((a, b) => a - b),
    r.rows.map((_, i) => i),
  );
});
test("deterministic centers and memberships", () => {
  assert.deepEqual(analyze(example()), analyze(example()));
});
test("partial final windows preserve the actual duration", () => {
  const r = analyze(new Float32Array(sampleRate * 4.5));
  assert.equal(r.rows[1].end, 4.5);
});
test("short input can return fewer representatives than requested", () => {
  assert.equal(analyze(Float32Array.of(0.1), 8).groups.length, 1);
});
test("count, empty and duration limits work", () => {
  assert.throws(() => analyze(new Float32Array()));
  assert.throws(() => analyze(new Float32Array(sampleRate * 481)));
  assert.throws(() => cluster([], 1));
  assert.throws(() => analyze(example(), 0));
});
test("nonfinite samples do not poison features", () => {
  assert.ok(measure(Float32Array.of(NaN, Infinity, -Infinity, 0.2)).every(Number.isFinite));
});
