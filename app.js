import { analyze, example, sampleRate } from "./model.js";
import { readWave, writeWave } from "./wave.js";

const el = (id) => document.getElementById(id);
const palette = ["#c6e797", "#e9af82", "#8cbcc6", "#d4a7d2", "#f1da81", "#a8a4dd"];
const originalName = "Studio textures · original example";
let samples = example();
let name = originalName;
let result;
let player;
let source;
let currentWindow = null;
let selectedWindow = 0;
let readRevision = 0;
let playbackRevision = 0;

function time(value) {
  const centiseconds = Math.round(value * 100);
  const minutes = Math.floor(centiseconds / 6000);
  const seconds = String(Math.floor((centiseconds % 6000) / 100)).padStart(2, "0");
  const fraction = centiseconds % 100;
  return minutes + ":" + seconds + (fraction ? "." + String(fraction).padStart(2, "0") : "");
}

const range = (row) => time(row.start) + " – " + time(row.end);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function notice(message, error = false) {
  el("notice").textContent = message;
  el("notice").classList.toggle("error", error);
}

function paintPlayback() {
  el("stop").disabled = currentWindow === null;
  for (const button of document.querySelectorAll("[data-play]")) {
    const active = Number(button.dataset.play) === currentWindow;
    button.setAttribute("aria-pressed", String(active));
    if (button.classList.contains("excerpt"))
      button.textContent = active ? "Stop excerpt" : "Play excerpt";
  }
}

function stop() {
  playbackRevision++;
  if (source) {
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }
  currentWindow = null;
  paintPlayback();
}

async function audition(index) {
  if (!globalThis.AudioContext && !globalThis.webkitAudioContext) {
    notice(
      "This browser does not offer direct audio playback. Use Save WAV to listen in an audio player.",
      true,
    );
    return;
  }
  if (index === currentWindow) {
    stop();
    notice("Playback stopped.");
    return;
  }
  stop();
  const revision = playbackRevision;
  const row = result?.rows[index];
  if (!row) return;
  try {
    const AudioPlayer = globalThis.AudioContext || globalThis.webkitAudioContext;
    player ||= new AudioPlayer();
    await player.resume();
    if (revision !== playbackRevision) return;
    const slice = samples.subarray(
      Math.round(row.start * sampleRate),
      Math.round(row.end * sampleRate),
    );
    const buffer = player.createBuffer(1, slice.length, sampleRate);
    buffer.copyToChannel(slice, 0);
    const node = player.createBufferSource();
    node.buffer = buffer;
    node.connect(player.destination);
    node.onended = () => {
      node.disconnect();
      if (source !== node) return;
      source = null;
      currentWindow = null;
      paintPlayback();
      notice("Playback finished.");
    };
    source = node;
    currentWindow = index;
    node.start();
    paintPlayback();
    notice("Playing " + range(row) + " of " + name + ".");
  } catch {
    stop();
    notice("This browser could not play the excerpt. Check your audio output and try again.", true);
  }
}

function wave(row) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 34 60");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  let path = "";
  for (let step = 0; step < 16; step++) {
    const start = Math.floor((row.start + ((row.end - row.start) * step) / 16) * sampleRate);
    const end = Math.min(
      samples.length,
      Math.ceil((row.start + ((row.end - row.start) * (step + 1)) / 16) * sampleRate),
    );
    let energy = 0;
    for (let i = start; i < end; i++) energy += samples[i] ** 2;
    const height = Math.max(0.7, Math.min(27, 90 * Math.sqrt(energy / Math.max(end - start, 1))));
    path += "M" + (step * 2 + 1) + " " + (30 - height) + "v" + height * 2 + " ";
  }
  const line = document.createElementNS(ns, "path");
  line.setAttribute("d", path);
  line.setAttribute("stroke", "#28352c");
  line.setAttribute("stroke-width", "1.1");
  svg.append(line);
  return svg;
}

function selectWindow(index, focus = false) {
  const buttons = el("timeline").querySelectorAll("button");
  if (!buttons.length) return;
  selectedWindow = Math.max(0, Math.min(buttons.length - 1, index));
  buttons.forEach((button, i) => {
    button.tabIndex = i === selectedWindow ? 0 : -1;
  });
  if (focus) buttons[selectedWindow].focus();
  el("window-label").textContent =
    "Window " +
    (selectedWindow + 1) +
    " of " +
    buttons.length +
    " · " +
    range(result.rows[selectedWindow]) +
    " · Group " +
    (result.labels[selectedWindow] + 1);
}

function render() {
  stop();
  const hasAudio = Boolean(samples);
  el("analysis").hidden = !hasAudio;
  el("empty").hidden = hasAudio;
  el("clear").disabled = !hasAudio;
  el("count").disabled = !hasAudio;
  if (!hasAudio) {
    result = undefined;
    return;
  }
  result = analyze(samples, Number(el("count").value));
  el("source").textContent = name;
  el("duration").textContent = time(samples.length / sampleRate);
  const timeline = el("timeline"),
    groups = el("groups");
  timeline.replaceChildren();
  groups.replaceChildren();
  result.rows.forEach((row, i) => {
    const button = element("button");
    button.style.setProperty("--c", palette[result.labels[i]]);
    button.style.flexGrow = String(row.end - row.start);
    button.dataset.play = String(i);
    button.title = "Window " + (i + 1) + ", " + range(row) + ", group " + (result.labels[i] + 1);
    button.setAttribute("aria-label", "Play " + button.title.toLowerCase());
    button.append(wave(row));
    button.onclick = () => {
      selectWindow(i);
      audition(i);
    };
    button.onfocus = () => selectWindow(i);
    timeline.append(button);
  });
  let auditionDuration = 0;
  result.groups.forEach((group, i) => {
    const row = result.rows[group.center];
    const duration = group.members.reduce(
      (sum, j) => sum + result.rows[j].end - result.rows[j].start,
      0,
    );
    const card = element("article", undefined, "group");
    card.style.setProperty("--c", palette[i]);
    const info = element("div"),
      measure = element("div", undefined, "measure");
    info.append(
      element("strong", "Group " + (i + 1)),
      element(
        "small",
        group.members.length +
          (group.members.length === 1 ? " window" : " windows") +
          " · " +
          Math.round(duration * 10) / 10 +
          " s total",
      ),
    );
    measure.append(
      element("strong", range(row)),
      element(
        "small",
        Math.round(row.features[0]) +
          " dBFS average level · " +
          Math.round(row.features[4] * 10) / 10 +
          "× peak / RMS",
      ),
    );
    const play = element("button", "Play excerpt", "excerpt");
    play.dataset.play = String(group.center);
    play.setAttribute("aria-label", "Play or stop group " + (i + 1) + ", " + range(row));
    play.onclick = () => audition(group.center);
    const save = element("button", "Save WAV", "save-wave");
    save.setAttribute("aria-label", "Save group " + (i + 1) + " excerpt as a WAV file");
    save.onclick = () => {
      const excerpt = samples.subarray(
        Math.round(row.start * sampleRate),
        Math.round(row.end * sampleRate),
      );
      download(
        new Blob([writeWave(excerpt)], { type: "audio/wav" }),
        "listen-fold-group-" + (i + 1) + ".wav",
      );
      notice("Exported the audio for group " + (i + 1) + ".");
    };
    const actions = element("div", undefined, "excerpt-actions");
    actions.append(play, save);
    card.append(element("i"), info, measure, actions);
    groups.append(card);
    auditionDuration += row.end - row.start;
  });
  el("coverage").textContent =
    result.rows.length +
    (result.rows.length === 1 ? " window" : " windows") +
    " across the recording · " +
    auditionDuration.toFixed(1) +
    " s to audition the representatives";
  selectWindow(selectedWindow);
  paintPlayback();
}

el("timeline").onkeydown = (event) => {
  const target = {
    ArrowLeft: selectedWindow - 1,
    ArrowRight: selectedWindow + 1,
    Home: 0,
    End: result.rows.length - 1,
  }[event.key];
  if (target !== undefined) {
    event.preventDefault();
    selectWindow(target, true);
  }
};

function finishRead() {
  el("controls").removeAttribute("aria-busy");
}

el("example").onclick = () => {
  readRevision++;
  finishRead();
  samples = example();
  name = originalName;
  selectedWindow = 0;
  el("file").value = "";
  render();
  notice("Loaded an original synthesized recording.");
};

el("clear").onclick = () => {
  readRevision++;
  finishRead();
  samples = null;
  name = "";
  selectedWindow = 0;
  el("file").value = "";
  render();
  el("file").focus();
  notice("Recording cleared from this page.");
};

el("stop").onclick = () => {
  stop();
  notice("Playback stopped.");
};
el("count").onchange = () => {
  render();
  notice("Updated the listening budget.");
};
window.addEventListener("pagehide", () => {
  stop();
  if (player && player.state !== "closed") player.close();
  player = null;
});

el("file").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const revision = ++readRevision;
  stop();
  try {
    if (file.size === 0) throw new Error("This file is empty. Choose an audio recording.");
    if (file.size > 12 * 1024 * 1024)
      throw new Error("This file exceeds 12 MiB. Choose a smaller recording.");
    el("controls").setAttribute("aria-busy", "true");
    notice("Decoding audio on this device…");
    const bytes = await file.arrayBuffer();
    if (revision !== readRevision) return;
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    let mono;
    if (Offline) {
      let decoded;
      try {
        decoded = await new Offline(1, 1, sampleRate).decodeAudioData(bytes);
      } catch {
        throw Error(
          "The audio could not be decoded. Try a WAV or MP3 file supported by this browser.",
        );
      }
      if (revision !== readRevision) return;
      if (decoded.duration > 480)
        throw Error("This recording exceeds eight minutes. Choose a shorter clip.");
      if (!decoded.length) throw Error("The file contains no playable samples.");
      mono = new Float32Array(decoded.length);
      for (let c = 0; c < decoded.numberOfChannels; c++) {
        const channel = decoded.getChannelData(c);
        for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / decoded.numberOfChannels;
      }
    } else {
      mono = readWave(bytes);
    }
    samples = mono;
    name = file.name;
    selectedWindow = 0;
    render();
    notice("Loaded " + name + " on this device.");
  } catch (error) {
    if (revision === readRevision)
      notice(error.message + (samples ? " Your current recording is still available." : ""), true);
  } finally {
    if (revision === readRevision) finishRead();
  }
};

el("export").onclick = () => {
  if (!result) return;
  const cue = {
    schema: "listen-fold/v1",
    source: name,
    duration_seconds: samples.length / sampleRate,
    sample_rate: sampleRate,
    feature_columns: [
      "rms_dbfs",
      "log_difference_energy",
      "highpass_energy_ratio",
      "envelope_variation",
      "crest_factor",
    ],
    windows: result.rows.map((row, i) => ({ ...row, group: result.labels[i] + 1 })),
    representatives: result.groups.map((group, i) => ({
      group: i + 1,
      window: group.center,
      start: result.rows[group.center].start,
      end: result.rows[group.center].end,
    })),
  };
  download(
    new Blob([JSON.stringify(cue, null, 2)], { type: "application/json" }),
    "listen-fold-cues.json",
  );
  notice("Exported the cue list for " + name + ".");
};
function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = element("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
render();
