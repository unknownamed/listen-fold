# Listen Fold

Listen Fold selects real three-second excerpts from a recording with a small unsupervised k-medoids model. An editor can audition recurring changes in texture without sending a recording to a remote service. There are no dependencies in the runtime. Serve this directory over HTTP and open index.html, or use the hosted demo.

- [Live application](https://unknownamed.github.io/listen-fold/)
- [Captioned walkthrough](https://unknownamed.github.io/listen-fold/media/walkthrough.mp4)
- [Example screenshot](media/overview.png)

## How it works

1. Decode the input locally to 12 kHz mono. Supported audio decoders depend on the browser. File imports are limited to 12 MiB and eight minutes of decoded audio. The example is generated locally from original oscillators and seeded noise.
2. Divide the signal into three-second, non-overlapping windows including a shorter tail. Extract RMS level in dBFS, differentiated signal energy, a first-order high-pass energy ratio, amplitude-envelope variability and crest factor.
3. Standardize the five features per recording with lower bounds for near-constant features. Compute all pairwise weighted squared distances. Initialize by choosing the global medoid, then repeatedly choose a maximally distant window. Stop early if remaining differences are negligible.
4. Assign each window to its nearest medoid and update each medoid to a real member minimizing its group's squared distances. Stop on convergence or 20 iterations. Labels are ordered by the timestamp of the representative.
5. Play any timeline window or group representative. Download the group memberships, timestamps and acoustic features as JSON.

K-medoids is fitted to each recording. There is no pretrained model, remote inference or generative model in the product. The cluster cap limits listening time. It cannot establish ideal coverage for an individual listener, recognize speakers or find semantically important speech. Equal weighting of windows means a short final tail is counted as one observation, and simultaneous sound sources can mix into one feature vector. Mono downmix can cancel phase-opposed stereo material. No accuracy on real recordings has been established. All demonstration recordings are original synthetic fixtures.

## Verification

Save WAV exports each representative as a 12 kHz mono PCM WAV. In browser environments without Web Audio, a built-in WAV reader handles uncompressed PCM and 32-bit float WAV, at supported input rates from 1 to 384 kHz. Files are downmixed to mono and linearly resampled in this fallback. Direct playback requires a Web Audio output device, while downloaded excerpts can be played externally.

The timeline occupies one keyboard Tab stop. Left and right arrows move between windows, Home and End jump to the ends, and Enter plays or stops the focused window. A separate stop control ends playback immediately. Clearing a recording removes it from the current page. An unreadable, empty or oversized replacement leaves the last valid recording available. Long recordings can be scrolled within the timeline on a narrow display.

Run `npm test` with Node 20 or later. Eleven tests cover model behavior and WAV import/export, including silent and short inputs, the three synthetic patterns, unique coverage, determinism, partial windows, invalid headers and length limits. To reproduce the walkthrough, install Python packages `playwright` and `imageio-ffmpeg`, run `python -m playwright install chromium`, then `python capture.py`. An existing Chromium binary can be selected with `LISTEN_FOLD_BROWSER`. The recording script checks playback, budget changes, JSON export, valid and invalid file imports, mobile fit and the absence of external requests.

## Provenance

Prepared specifically for the December 2026 Zyrelyx sprint. OpenAI Codex designed the application, wrote the code and copy, generated the synthetic fixture and recorded the local walkthrough on the entrant's behalf. The submission contains no recording of an identifiable person. The entrant authorized this project and its contest submission. The implementation uses native browser APIs. Playwright, Chromium and ffmpeg are used only in verification and video preparation. No previously entered project code, audio file, commercial product or pretrained model is incorporated in the runtime.
