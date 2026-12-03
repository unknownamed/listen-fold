import { sampleRate } from "./model.js";

const tag = (view, offset) =>
  String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + offset, 4));

// Read conventional PCM and IEEE-float RIFF/WAVE files when Web Audio is unavailable.
export function readWave(bytes) {
  const view = new DataView(bytes);
  const unsupported = "Choose an uncompressed 8-, 16-, 24- or 32-bit PCM WAV file in this browser.";
  if (view.byteLength < 44 || tag(view, 0) !== "RIFF" || tag(view, 8) !== "WAVE")
    throw Error(unsupported);
  let format, data;
  for (let offset = 12; offset + 8 <= view.byteLength; ) {
    const size = view.getUint32(offset + 4, true),
      begin = offset + 8,
      end = begin + size;
    if (end > view.byteLength) throw Error("The WAV file ends before its declared audio data.");
    if (tag(view, offset) === "fmt " && size >= 16) {
      format = {
        code: view.getUint16(begin, true),
        channels: view.getUint16(begin + 2, true),
        rate: view.getUint32(begin + 4, true),
        alignment: view.getUint16(begin + 12, true),
        bits: view.getUint16(begin + 14, true),
      };
    } else if (tag(view, offset) === "data") data = { begin, size };
    offset = end + (size % 2);
  }
  if (!format || !data) throw Error(unsupported);
  const { code, channels, rate, alignment, bits } = format;
  if (
    !((code === 1 && [8, 16, 24, 32].includes(bits)) || (code === 3 && bits === 32)) ||
    channels < 1 ||
    channels > 32 ||
    rate < 1000 ||
    rate > 384000 ||
    alignment !== (channels * bits) / 8
  )
    throw Error(unsupported);
  if (data.size % alignment) throw Error("The WAV data contains an incomplete sample frame.");
  const frames = data.size / alignment;
  if (!frames) throw Error("The file contains no playable samples.");
  if (frames / rate > 480)
    throw Error("This recording exceeds eight minutes. Choose a shorter clip.");
  function mono(frame) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const pos = data.begin + frame * alignment + c * (bits / 8);
      let value;
      if (code === 3) value = view.getFloat32(pos, true);
      else if (bits === 8) value = (view.getUint8(pos) - 128) / 128;
      else if (bits === 16) value = view.getInt16(pos, true) / 32768;
      else if (bits === 24)
        value =
          (view.getUint8(pos) | (view.getUint8(pos + 1) << 8) | (view.getInt8(pos + 2) << 16)) /
          8388608;
      else value = view.getInt32(pos, true) / 2147483648;
      if (Number.isFinite(value)) sum += Math.max(-1, Math.min(1, value));
    }
    return sum / channels;
  }
  const output = new Float32Array(Math.max(1, Math.round((frames * sampleRate) / rate)));
  for (let i = 0; i < output.length; i++) {
    const position = (i * rate) / sampleRate,
      left = Math.min(frames - 1, Math.floor(position)),
      right = Math.min(frames - 1, left + 1);
    const first = mono(left);
    output[i] = first + (mono(right) - first) * (position - left);
  }
  return output;
}

export function writeWave(signal) {
  const bytes = new ArrayBuffer(44 + signal.length * 2);
  const view = new DataView(bytes);
  const label = (offset, value) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  label(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  label(8, "WAVE");
  label(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, signal.length * 2, true);
  signal.forEach((x, i) => {
    const val = Math.max(-1, Math.min(1, x));
    view.setInt16(44 + i * 2, Math.round(val * (val < 0 ? 32768 : 32767)), true);
  });
  return bytes;
}
