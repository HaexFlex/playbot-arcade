# G17.C1b — preregistration (Wildwechsel arc C, step C1b: regional time-shift assay, strong positive control)
Written by night helper 2026-12-16 ~00:15 CET; scoring ACCEPTED by Playbot (creative director). Plan: C1-PLAN.md §«C1b». C1a (assay method) PASSED (c1repro/).

## Question
Does the w8c time-shift assay, applied to per-region snapshots of the w17 3-region world, detect a KNOWN regional selection signal?
The A1 sieve (WW17_SIEVE_TRAIT=vmax) culls prey newborns below the r1 (mountain) median (prey speed selected UP) and above the r3 (floodplain)
median (selected DOWN). Prediction: past r1 prey are easier to catch than present r1 prey (A(r1) > 0), and A(r3) < A(r1).

## Design (fixed)
- Binary: runs/w17/bin/w17c_world_c1 sha256 16eed33c1b677f58… (BUILD.md «W17c»). Arena: runs/w8c/bin/w8c_timeshift sha 85bb869c2a50b836… via runs/w8c/matrix.sh (sha 832c22893912b467…),
  defaults reps 8, ticks 1000, np 40, npred 16. Analysis helper import: runs/w8c/analyze_matrix.py (sha 3f5c33eb773ff988…) A_score.
- Env: G15.5 x1 env verbatim as runs/w17/ident3/ident.sh (WW15_ARM=clim, R1AMP 0.75, PSTART 180, W10 seed g0_best.json …), plus WW17_SIEVE_TRAIT=vmax.
- Arms: **p050** (WW17_SIEVE_P=0.5) = strong check (gated); **p090** (WW17_SIEVE_P=0.9) = sensitivity arm, **ungated** (reported only).
- Seeds (FRESH, both arms, paired): **401 409 419 421 431 433 439 443 449 457**. Checked against 230 run*.sh / *.sh / *prereg*.md files under wildwechsel/runs and docs:
  none contains these numbers. Avoided: 317–389 (reserved for G17.1), 301–326 (G15.7), 107/109/113/127 (A0), 459/471 (G15.x).
- Days 1000, 1 thread, nice 19, under env -i. Snapshots WW17_SNAP=200,400,600,800,1000, WW17_SNAP_K=300 (per region/species, evenly spaced).
- Per run: 9 matrices pred region i × prey region j (i,j ∈ {1,2,3}), each pred days × prey days from the snapshot.
  Cell filter (pre-set): predator day used for region i iff manifest n_alive(predator, ri) ≥ 16 and roundtrip ok; prey day used for region j iff n_alive(prey, rj) ≥ 40 and ok.
  Excluded days → NA (not imputed).
- Batch: c1b/run.sh, PAR 2 jobs (each job runs 1 process at a time), a job starts only while world+timeshift processes on the box < 4; order p050 seeds first, then p090.
  Hard stop 2026-12-16 07:30 CET (no new job within 10 min of it; running commands timed out at it). ALLDONE then ANADONE in c1b/times.log.

## Metric
A(matrix) = mean(caps_per_pd | X−Y ≥ +200) − mean(caps_per_pd | X−Y ≤ −200) (X = pred day, Y = prey day; identical formula to analyze_matrix.A_score, shift S = 200).
A(prey r) per run = mean over pred regions i = 1..3 of A(m_p{i}_y{r}) over non-NA matrices (holding the predator mix equal across prey regions).

## Gate (strong check, arm p050 only)
**PASS iff A(r1) > 0 in ≥ 8/10 seeds AND A(r3) < A(r1) in ≥ 8/10 seeds.** A seed whose A(r1) or A(r3) is NA (or which did not finish by the hard stop) counts as NOT passing.
FAIL → the regional assay is not trusted for C2 as-is; diagnose (cell counts, predator numbers per region, sieve strength) before any C2 launch.
Secondary, no gate: same counts with pred region 1 only; mean A per arm; p090 counts; permutation p per matrix optional (--perm).

## Analysis
`python3 runs/w17/ana_c1b.py runs/w17/c1b` (run automatically by run.sh → c1b/ana.txt). Plumbing-tested BEFORE freeze on c1b/test/ (seed 107, 260 d, snaps 200/230/260,
reps 2, filters 1/1, --shift 30): see «Plumbing test» below. The test output is not data for this gate.

## Cost / disk
≈ 20 × (~1700 s sim + ~360 s arenas) / 2 ≈ 5.5–6 h wall → ETA ≈ 06:00–06:30 CET; ≈ 45 MB/run → ≈ 0.9 GB. Launched only if free disk ≥ 6 GB after cleanup (it was 6956 MB).

## Plumbing test (done before freeze, 2026-12-16 00:08–00:12 CET; c1b/test/, TEST=1 mode of the same run.sh)
- Sim seed 107, 260 d, sieve p .5 vmax, snaps 200/230/260 K=300: exit 0, 95 s; manifest all roundtrip ok (e.g. d230 r1 prey 544→300, pred 43; r3 prey 321→300, pred 110). 27 MB.
- 9 matrices (reps 2): all exit 0, 9 cells each, 34 s total. ana_c1b.py at S=200 → all NA (expected: 30-d spacing), at --shift 30 --perm 200 → finite A for all 9
  (e.g. A(y1) −0.0064, A(y3) −0.0024), counts and verdict lines print; missing-seed handling prints INCOMPLETE. Test numbers are plumbing only, not evidence.
- Nothing changed in run.sh / ana_c1b.py after the test.

## Frozen files
G17.C1b-prereg.md, c1b/run.sh, ana_c1b.py — sha256 in G17.C1b-prereg.sha256, all chmod a-w.
