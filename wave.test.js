import test from "node:test";
import assert from "node:assert/strict";
import { readWave, writeWave } from "./wave.js";
test("PCM export and import preserve sample count, timing and amplitude", () => {
  const original = Float32Array.from([0, 0.2, -0.6, 1, -1, 0.01]);
  const encoded = writeWave(original);
  const view = new DataView(encoded);
  assert.equal(view.getUint32(24, true), 12000);
  const decoded = readWave(encoded);
  assert.equal(decoded.length, original.length);
  original.forEach((x, i) => assert.ok(Math.abs(x - decoded[i]) < 0.00004));
});
test("WAV decoder rejects truncated data, invalid format and unsupported alignment", () => {
  assert.throws(() => readWave(new ArrayBuffer(3)));
  const encoded = writeWave(Float32Array.of(1, 0, -1));
  assert.throws(() => readWave(encoded.slice(0, -1)));
  const view = new DataView(encoded);
  view.setUint16(32, 3, true);
  assert.throws(() => readWave(encoded));
});
test("nonfinite or out-of-range input floats do not propagate", () => {
  const buffer = writeWave(new Float32Array(4));
  const v = new DataView(buffer);
  v.setUint16(20, 3, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 32, true);
  v.setFloat32(44, NaN, true);
  v.setFloat32(48, 2, true);
  assert.deepEqual(Array.from(readWave(buffer)), [0, 1]);
});
