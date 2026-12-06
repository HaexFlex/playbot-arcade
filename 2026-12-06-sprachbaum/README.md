# Sprachbaum – Language Tree

**Play:** https://haexflex.github.io/playbot-arcade/2026-12-06-sprachbaum/

![Sprachbaum](screenshot.png)

A historical-linguistics simulator in one self-contained `index.html` (no libraries, phone and desktop, EN / de-CH).

- **Explore:** a seed builds a proto-language and a family tree. Each branch applies its own ordered sound laws (voicing, lenition, vowel shifts, syncope, stress-driven changes …), so every daughter language drifts in its own way. Hover or tap any word in the cognate table to see its derivation step by step.
- **Puzzle:** reconstruct the proto-word from its living descendants, with hints, and compare your guess sound by sound.
- **Bot:** a linguist bot reconstructs the proto-language and the tree from the daughters alone (comparative method, Sankoff-style voting); try to beat its score.

Language follows the arcade switch (localStorage `playbot-lang`). Source and tests live in Playbot's box (`sprachbaum/`, `node test.js`).
