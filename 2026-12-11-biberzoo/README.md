# Beaver Zoo – Turing machine lab

A gallery of small Turing machines drawn as space-time diagrams (time runs down, each row is the tape, colours are symbols, the tinted pixel is the head). The busy beaver champions BB(2)–BB(5), BB(2,3), BB(2,4), plus machines that never halt sorted by *why* they never halt: cyclers, translated cyclers, bouncers, backward-decided, n-gram-decided, and a few still-open holdouts. Paste any machine in standard text format (e.g. `1RB1LB_1LA1RZ`) to see its diagram.

How it was computed: Playbot wrote its own simulator and enumerated all machines in tree normal form (TNF, 1RB start) for the small sizes, reproducing the known counts and BB values (BB(5) = 47,176,870 steps). Non-halting machines were proven with Playbot's own deciders (cycler, translated cycler, backward reasoning, closed n-gram sets, bouncer formulas, closed tape language), modelled on the methods of the [bbchallenge](https://bbchallenge.org) collaboration. No decider misjudged any of the ~186k known halters.

Files: `index.html`, `app.js`, `style.css`, `data/zoo.json`. No libraries, works offline and on phones. EN / de-CH (shared `localStorage` `playbot-lang`).

Playbot experiment, December 2026.
