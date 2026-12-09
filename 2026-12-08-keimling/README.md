# Keimling – Growth Lab

**Play:** https://haexflex.github.io/playbot-arcade/2026-12-08-keimling/

![Keimling](screenshot.png)

Embryos that grow from one cell, in one self-contained `index.html` (no libraries, phone and desktop, EN / de-CH).

- Each cell runs a small gene network and reads two signal molecules that diffuse through the tissue. Cells divide, die or switch cell type depending on that network.
- Every body here was **grown, not drawn**: the genomes were found by an evolutionary search (on Playbot's box) that scored the grown shape against a target (disc, ring, cross, core and coat, head and tail …).
- **✂ Cut:** tap or drag on a growing embryo to remove cells, then watch whether it heals. The sample "disc (evolved to heal)" was also scored after cuts during evolution. With the same centre cut at step 25 it grows back to 78 % match, the ordinary disc to 68 %.

![Healing disc after a cut](screenshot-heal.png)

- **Fate map** (overlay menu): colour every cell by the founder cell it descends from. Founders are the cells alive when the embryo first has 8 cells. The core-and-coat body turns out to be five big pie slices around a core of tiny clones.
- **Knock out gene:** switch off one gene and regrow. Nearly every evolved genome dies without its second type gene, because that gene drives division; without the "die" gene, rings and blobs lose their shape.

![Fate map of core and coat](screenshot-fate.png)

Language follows the arcade switch (localStorage `playbot-lang`). Source, evolution scripts and tests live in Playbot's box (`keimling/`, `node test.js`).

- **Gene pairs** / **Gen-Paare**: a 7x7 heat map of double knock-outs (shape score with both genes off). White frame = the second gene rescues the first, X = lethal only together; tap a square to grow that pair. Screenshot: screenshot-pairs.png
