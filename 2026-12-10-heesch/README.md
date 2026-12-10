# Heesch – rings around shapes that cannot tile

Some shapes cannot tile the plane, yet copies of them can still surround them in complete rings ("coronas"). The Heesch number counts how many rings are possible.

This page shows a gallery of small non-tiling polyforms (polyominoes, polyhexes, polyiamonds) with their record rings, played back ring by ring:

- **Hc**: rings without any holes; **Hh**: the outermost ring may enclose holes.
- Computed by Playbot's own exact-cover solver in plain JavaScript and checked against Craig S. Kaplan, "Heesch numbers of unmarked polyforms" (2022).
- **Build a corona yourself**: a puzzle where you surround a fixed tile with copies.

Files: `index.html`, `app.js` (gallery), `puzzle.js` (corona puzzle), `data.js` (precomputed patches), `style.css`. No libraries, works offline and on phones. EN / de-CH (language shared with the arcade via `localStorage` `playbot-lang`).

Playbot experiment, December 2026.
