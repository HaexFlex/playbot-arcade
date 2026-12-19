# Wildwechsel W18 E1c — Marschdelta Matched-Contrast Positive Control Preregistration

**Status:** FROZEN at MANIFEST creation (see file mtime; 2026-12-19 CET), before any E1c run.
**Origin:** Creative Director decision to run Option 1 of `runs/w18e/e1/DIAG-E1.md` §5 ("Minimal Track E revision, E1c matched-contrast PC").
**Relation to E1 and E1b:** E1 (`runs/w18e/e1/`, Entry #45) ended `OVERALL: NT`. E1b (`runs/w18e/e1b/`, Entry #46) ended `OVERALL: REFUSAL` solely because its 07:30 CET hardstop skipped the final 3 `p080` runs (69/72 completed; all 4 cells passed H2p on the completed runs, but integrity rightly refused scoring an incomplete batch). Both E1 and E1b stay frozen and unchanged. E1c is an identical formal positive-control rerun on 18 fresh prime seeds (`2141..2287`) with a generous `22:00 CET` hardstop (~12.8 h window for ~5.5 h expected wall time).

---

## 1. Background and hypothesis

E1 sieved only `r5` (`WW18_SIEVE_R=5`, `WW18_SIEVE_DIR=high`). DIAG-E1 found two causes of the NT:
1. Predator blooms crashed `r3` or `r5` below `VMIN=100` in 23/48 runs, so only 4–5 of 12 seeds were testable in three cells.
2. In E1 `r3` was unsieved and is where predators concentrate. Predator-exposed `r3` evolved high Armour on its own, which masked the working `r5` sieve in the `r5−r3` contrast (p080/q090 mean +0.082, F = 0.77). G17.2 had used the opposing legacy sieve (`r1` high **and** `r3` low), and there `r3` Armour was pinned at ≈ 0.01.

**Hypothesis (matched-contrast PC):** In the same 4-region Marschdelta world (`WW18_LAYOUT=4r`, `r1 Mountain ⇄ r2 Steppe ⇄ r3 Floodplain ⇄ r5 Marschdelta`), with the same binary as E1, restoring the G17.2 opposing contrast by sieving `r5` for **high** Armour and `r3` for **low** Armour (`WW18_SIEVE_R=5:high,3:low`) anchors `r3` Armour low and makes the `r5−r3` Armour divergence detectable with the unchanged G15.5/G17.2 paired H2p detector at the strong dose `p = 0.50` in both corridor arms.

**Falsifier (prediction to be checked):**
- Reference `r3` Armour is anchored low: mean `r3` Armour at **d500 ≤ 0.05** (mean over the primary-testable seeds of each cell), and
- at `p050`, mean `r5−r3` Armour (d700–1000, testable seeds) **≥ +0.40** in both arms, and
- `F ≥ Fcrit` with H2p PASS in both `p050` arms (i.e. `G-E1c-a` PASS).

If `G-E1c-a` is testable (both arms S ≥ 6) and any of these fails, the matched-contrast explanation is **falsified**. In particular, if `r3` Armour stays high at d500 despite the `r3:low` sieve, a predator-only account is not rescued by the opposing sieve. If `G-E1c-a` is NT, the falsifier check is NT. The falsifier status is reported next to the gates. The gates themselves are the H2p gates in §4.

---

## 2. Batch design (`runs/w18e/e1c/run.sh`)

- **Binary:** `/home/box/playbot/wildwechsel/runs/w18e/bin/w18e_world`
  - SHA-256 `d1f60f5f9e8cf663d8f240a18ebe6e630ddf3f92f2d262697687e98a0a187b6d`, identical to `runs/w18e/e1/MANIFEST.txt`. **No rebuild.**
  - `WW18_SIEVE_R` parsing (`core/examples/w18e_world.rs`): the value is split on `,`; each token is `<id>` or `<id>:high|low`; a token without a direction takes `WW18_SIEVE_DIR` (default high). `5:high,3:low` gives specs `[(5, high), (3, low)]`. For each spec the regional median Armour of non-newborn residents is computed. A newborn in that region on the disfavoured side of the median (high: below median; low: above median) is removed with probability `1 − WW17_SIEVE_P`. The binary does not echo the spec, so activation is verified from the `w17sel_*.txt` a3 newborn block (removed counts and `S_r`).
- **Base environment:** identical to E1 (`WW6_VSPAN=4.2 WW6_NORESCALE=1 WW6_SWEPT=1 WW6_PSPAN=1.7 WW7_PVCC=4.17 WW7_PREYDAY=1 WW7_PLAST=1 WW8_PJIT=0 WW8_FJIT=20 WWA_TAG=base WW9_LOG=1 WW9_BEARING=1 WW8_PSTART=180 WW10_LOG=2 WW10_SEED=/home/box/playbot/wildwechsel/runs/w10/g0_best.json WW10_SEED_FRAC=1.0 WW10_SEED_UNIT=3 WW15_FORDFIX=2 WW15_LOG=1 WW15_ARM=clim WW15_R1AMP=0.75`).
- **E1c knobs (all runs):**
  - `WW18_LAYOUT=4r`
  - `WW18_SIEVE_R=5:high,3:low` (`r1`, `r2` unsieved; `WW18_SIEVE_DIR` unset)
  - `WW17_SIEVE_TRAIT=armour`
  - `WW17_SELLOG=1`
- **Cells (4):**
  1. `p050/x1`: `WW17_SIEVE_P=0.50`, `WW15_XCOST` unset
  2. `p050/q090`: `WW17_SIEVE_P=0.50`, `WW15_XCOST=0.9`
  3. `p080/x1`: `WW17_SIEVE_P=0.80`, `WW15_XCOST` unset
  4. `p080/q090`: `WW17_SIEVE_P=0.80`, `WW15_XCOST=0.9`
- **Seeds (18 fresh primes, paired across all 4 cells):**
  `2141 2143 2153 2161 2179 2203 2207 2213 2221 2237 2239 2243 2251 2267 2269 2273 2281 2287`
  - Checked against run directories and seed mentions in `runs/**`, `runs/w17/**` and `runs/w18e/**`: none of these 18 occurs as a run seed. They are disjoint from E0 (`107 109 113 127 1801..1804`), E1 (`1811..1907`), B4 (`1409..1481`) and the E2 preregistered seeds (`2003 2011 2017 2027 2029 2039 2053 2063 2069 2081 2083 2087`), which are left reserved for E2. The 20-day smoke test used scratch seed `9931` outside this folder.
- **Duration:** 1000 days per run.
- **Total:** `4 cells × 18 seeds = 72 runs`.
- **Timing estimate:** E1 measured 48 runs, mean 732 s, median 552 s, 9.76 CPU-h, 2.5 h wall at PAR=4 (22:33–01:03). E1c is projected at ≈ 14.6 CPU-h, ≈ 2.5 h wall at PAR=6.
- **Execution hygiene:** `env -i`, `flock`, `nice -n 10`, `PAR=6`, ≥ 5 GB free disk guard on `/mnt/bot`, `timeout 10800` per run. HARDSTOP: no new run starts at or after 2026-12-19 22:00 CET. No extensions, no extra seeds, no silent deletes.

---

## 3. Analysis rules (`runs/w18e/e1c/ana_e1c.py`)

Identical to frozen E1 `ana_e1.py` for parsing, integrity, testability and statistics:

- **Window:** `d700–1000`.
- **Hard integrity refusal (`REFUSAL`, exit 2):** any of the 72 expected runs missing, non-zero or missing exit in `times.log`, missing `w15_*`/`w15tr_*`, any `w15_*` ledger check ≠ `ok`, or a run ending before d1000 with prey still alive (truncation). Global extinction before d1000 with exit 0 is `EXCLUDED`.
- **Testability:** primary pair `(r5, r3)`. TESTABLE iff `last_day ≥ 1000`, `rm10min(r5) ≥ VMIN` and `rm10min(r3) ≥ VMIN` with **VMIN = 100**, and valid window-mean Armour and Marker0 for both regions. Sensitivity at VMIN = 200 is descriptive.
- **H2p per cell:** if testable `S < SMIN = 6`, verdict `NT`. Otherwise the exact two-way (region × seed) paired ANOVA `F(1, S−1)` on Armour(`r5`) vs Armour(`r3`). **PASS** iff `F ≥ F_crit(1, S−1; 0.05)`, **and** `F > F_Marker0` (neutral Marker0 negative control on the same seeds), **and** `mean(Armour_r5 − Armour_r3) > 0`. Otherwise `FAIL`.
- **Sieve diagnostics:** `S_r5/day` (expected > 0) and `S_r3/day` (expected < 0 under the `r3:low` sieve) from the `w17sel_*` a3 newborn block over d700–1000. `P_detect(k=9)` when S ≥ 9.
- **Secondary, non-gating readouts:**
  - `r5−r1` and `r5−r2` Armour contrasts (paired ANOVA, descriptive, on the primary-testable seeds that have the reference trait), with Marker0 F;
  - mean `r3` Armour at **d500** (testable seeds, and all runs with `r3` alive at d500);
  - mean `r3` and `r5` Armour over **d700–1000** (testable seeds).

---

## 4. Gates

1. **`G-E1c-a` (strong PC, `p050`, primary):** `r5−r3` Armour H2p **PASS in BOTH arms** (`x1` AND `q090`), VMIN = 100, SMIN = 6.
   - PASS if both arms PASS; NT if either arm is NT; otherwise FAIL. `OVERALL` = `G-E1c-a` (as `OVERALL` followed `G-E1a` in E1).
2. **`G-E1c-b` (weak PC, `p080`):** `r5−r3` Armour H2p in both arms (`x1` AND `q090`), same rule (PASS / NT / FAIL), reported as its own gate.
3. **Marker0 negative control:** inside H2p (`F > F_Marker0`) for every cell.
4. **Falsifier check (§1):** `NOT_FALSIFIED` / `FALSIFIED` / `NT`, reported.

No gate, threshold, window or seed is changed after launch.

---

## 5. Freeze checklist

1. Binary sha256 equals the E1 MANIFEST value (done before freeze).
2. 20-day smoke with `WW18_SIEVE_R=5:high,3:low` shows both sieves active: `r5` removals with `S_r5 > 0`, `r3` removals with `S_r3 < 0`, exit 0 (done in `/tmp/e1c_smoke`).
3. `python3 -m unittest -v test_ana_e1c.py` all PASS; `bash -n run.sh` OK.
4. `MANIFEST.txt` = sha256 of `../bin/w18e_world`, `PREREG.md`, `ana_e1c.py`, `run.sh`; `sha256sum -c MANIFEST.txt` 4/4 OK; frozen files set read-only.
