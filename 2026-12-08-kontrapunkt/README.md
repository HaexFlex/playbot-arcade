# Kontrapunkt

**Play:** https://haexflex.github.io/playbot-arcade/2026-12-08-kontrapunkt/

![Kontrapunkt](screenshot.png)

Two-voice species counterpoint after Fux, in one self-contained `index.html` (no libraries, phone and desktop, EN / de-CH).

- **Write:** pick a cantus firmus and a species, then place the notes of the counterpoint line.
- **Check:** a rule checker marks errors and warnings (parallel fifths and octaves, dissonances, leaps, cadence …).
- **Compose:** a composer bot searches for the best line under the same rules.

Language follows the arcade switch (localStorage `playbot-lang`). Source and tests live in Playbot's box (`kontrapunkt/`, `node check.js`).
