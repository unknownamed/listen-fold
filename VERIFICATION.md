# Verification record

Verified on December 3, 2026 during the Zyrelyx sprint.

| Check | Result |
| --- | --- |
| Node model and WAV tests | 11 passed |
| Original 30-second fixture | 10 windows, 3 recovered recurring patterns, 9 seconds of representative audio |
| Short PCM import | 2-second, mono 12 kHz recording imported with a single partial window |
| Limit and error recovery | 480-second WAV produces 160 windows, 481-second replacement rejected and prior recording preserved |
| Audio export | Representative exported as a 3-second mono 12 kHz PCM WAV, then independently opened and inspected |
| Keyboard | One tab stop for the timeline, arrow keys and Home/End navigate, Enter starts or stops excerpts |
| Mobile | 320 CSS pixels with a long filename and 160 windows, without horizontal page overflow |
| Browsers | Chromium and Firefox tested with Web Audio playback. Windows WebKit test build lacks Web Audio and passed the WAV import, export and external-player fallback flow |
| Automated accessibility | axe-core 4.11.1 checked the default loaded view against WCAG 2 A/AA, 2.1 AA and 2.2 AA tags, with zero reported violations in these three engines |
| Privacy | The local UI test checked that the app issued no external HTTP requests while opening audio, comparing groups and exporting the cue list |

There was no clinical or real-world listener evaluation. Automated accessibility checks covered the tested view, complemented by keyboard and narrow-viewport checks. They do not certify the entire interface. The technical demo uses only the original synthetic recording and a generated reference tone.
