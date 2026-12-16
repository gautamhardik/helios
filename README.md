<div align="center">

<a href="https://helios-nine-chi.vercel.app"><img src="docs/media/hero.jpg" alt="Helios: The wind from the Sun" width="100%"></a>

# Helios

**Solar wind alerts and geomagnetic storms, 2010–2024**

Helios reads 131,496 hours of solar wind, flags the unusual ones with four detectors,<br>and asks a plain question: did Earth's magnetic field notice?

[**Open the live site →**](https://helios-nine-chi.vercel.app)

[Report (19 pages)](docs/Helios-Report.pdf) · [Briefing slides (14)](docs/Helios-Briefing.pdf) · [Three-minute demo](docs/Live-Demo.md) · [Storm results](results/storm_summary.csv) · [All alerts](results/all_alerts.csv)

<sub>IIT Roorkee · Science · Winter 2026</sub>

</div>

---

## The result in one paragraph

**Detector B matched 58 of 93 storms in 2021–2024. Randomly shifting its alerts produced 12.9 matches on average, with a 95th percentile of 19.** Of the 58 matches, 50 started before onset. Median lead across matches was three hours. Thresholds were fixed on 2016–2017 data and not changed afterwards. Kyoto Dst is provisional for v2, so counts may change.

| | |
|:---:|:---:|
| **58 of 93** storms in the held-out years had a detector B alert near onset | **12.9** matches expected by chance (95th percentile 19) |
| **50** of those alerts started before the storm began | **3 h** median lead across matches |

Two results weaken the headline, and both are reported in full below: with a two-hour data delivery delay, B warns ahead of 34 storms instead of 50, and in a blind run on 2025–2026 data it raised 8.1 alerts a month against 4 planned.

## Contents

- [The interactive site](#the-interactive-site)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Results](#results)
- [After-the-fact checks](#after-the-fact-checks)
- [Reproduction](#reproduction)
- [Reading the outputs](#reading-the-outputs)
- [Repository layout](#repository-layout)
- [Data, provenance and credits](#data-provenance-and-credits)

## The interactive site

**[helios-nine-chi.vercel.app](https://helios-nine-chi.vercel.app)** is the project's main app. It is also in this repository as one file, [Helios-Observatory.html](Helios-Observatory.html), which works offline with no server.

<p align="center"><img src="docs/media/storm-replay.webp" alt="Storm replay of 10 May 2024: detector lamps light up as the Dst index falls" width="88%"></p>
<p align="center"><sub>Storm replay, 10 May 2024: all four detectors flag the incoming wind two hours before the magnetic field gives way.</sub></p>

| | |
|:---:|:---:|
| <img src="docs/media/storm.jpg" alt="Storm replay chapter"> | <img src="docs/media/evidence.jpg" alt="Evidence chapter"> |
| **Storm replay.** Play any storm hour by hour, with the solar wind readings, the four detector lamps and Dst. | **Evidence.** Storms matched by each detector against random timing, on the held-out years. |
| <img src="docs/media/explorer.jpg" alt="Explorer chapter"> | <img src="docs/media/lab.jpg" alt="Lab: dial an hour"> |
| **Explorer.** Every hour from 2018 to 2024 beside every alert. Drag, zoom, switch fixed or adaptive thresholds, export CSV. | **Lab · Dial an hour.** Move five solar-wind values and watch detector B score the hour live. |
| <img src="docs/media/threshold.jpg" alt="Lab: move the threshold"> | <img src="docs/media/stress.jpg" alt="Stress tests chapter"> |
| **Lab · Move the threshold.** See what a stricter or looser detector would have caught, and what it would have cost. | **Stress tests.** Six ways the result could fail, each tested after scoring. |

**Nothing in the Lab is a recording.** The trained detectors (the rolling-median rule and three Isolation Forests, 900 trees in total) run inside the page. Pressing *Run the detectors* rescores all 61,368 hours of 2018–2024 in the browser and rebuilds every fixed-threshold alert interval in [`results/all_alerts.csv`](results/all_alerts.csv). The Lab also scores any hourly solar-wind CSV you give it, on your device, with no upload.

The page has a slowly turning 3D Sun and Earth (drag either to rotate it) and quiet background music, which is on by default and can be switched off in the header. Source, build and the engine test are in [observatory/](observatory/README.md); `results/Helios.html` is the plain explorer that notebook 06 builds and that `reproduce.py` checks byte for byte.

## Quick start

```bash
# 1 · See it: open the live site, or open the single file locally
#   double-click Helios-Observatory.html: one file, works offline

# 2 · Check it: offline checks of sources, grid, protocol and sealed scores (standard library only)
python verify.py
python test_protocol.py

# 3 · Rebuild it: run notebooks 01–06 twice in clean folders and compare every output byte for byte
pip install -r requirements.txt
python reproduce.py
```

Python 3.13.9 with the [pinned packages](requirements.txt). Details are under [Reproduction](#reproduction).

## How it works

```
NASA OMNI2 hourly solar wind ──► five channels: speed, density, temperature, |B|, Bz
                                    │
             four detectors ◄───────┘   thresholds fixed on 2016–2017, then frozen
   A · rolling median rule   B · Isolation Forest   C · + history   D · + physical proxies
                                    │
                    alerts ─────────┴──► compared with Kyoto Dst storms (≤ −50 nT)
                                         and catalogued solar ejections (ICMEs)
```

Dst never enters the wind predictors. Each detector looks only at the solar wind. A storm counts as matched when an alert starts within 24 hours before to 6 hours after onset. Chance is measured by shifting the same alerts to random days 1,000 times.

### Two tests

The original v1 ICME experiment used 2010–2015 for training, 2016–2017 for calibration and 2018–2020 for testing. The storm question developed after v1. The v2 lock specifies the primary fixed B detector, comparators, timing and attribution rules before scoring 2021–2024. The May 2024 storm was known when the period was chosen. This is a local holdout, with no external preregistration.

## Results

| Fixed method | v1 storm hits | v2 storm hits | v2 starts before onset | v2 median lead | v2 ICME hits |
|---|---:|---:|---:|---:|---:|
| A · rolling MAD | 9/21 | 42/93 | 37 | 5.5 h | 25/83 |
| **B · five channels** | **8/21** | **58/93** | **50** | **3 h** | **35/83** |
| C · adds history | 9/21 | 54/93 | 45 | 4 h | 25/83 |
| D · adds physical proxies | 9/21 | 60/93 | 54 | 4 h | 31/83 |

The primary v1 B forest recovered 10/22 validation ICMEs and 3/19 test ICMEs. The four fixed methods recovered six distinct v1 ejecta and missed the disturbance onset hour in every case. The [original protocol](docs/protocol.json) and [v2 lock](docs/protocol_v2.json) separate historical and new decisions.

### Fixed versus adaptive thresholds

The adaptive comparison selected trailing quantiles solely on 2014–2017 folds. For B, adaptation increased v1 storm hits from 8 to 19, but v2 hits fell from 58 to 56 as flagged hours increased from 825 to 966. No smoothing was used.

| B storm matches | v1 final Dst | v2 provisional Dst |
|---|---:|---:|
| Fixed (primary) | 8/21 | 58/93 |
| Adaptive | 19/21 | 56/93 |

### Background storm activity

| Fixed detector | v1 after vs random hour | v2 after vs random hour |
|---|---|---|
| A | 18.1% vs 2.4% (7.5×) | 36.4% vs 9.9% (3.7×) |
| B | 44.8% vs 2.4% (18.6×) | 46.0% vs 9.9% (4.6×) |
| C | 34.1% vs 2.4% (14.1×) | 43.8% vs 9.9% (4.4×) |
| D | 35.6% vs 2.4% (14.8×) | 51.5% vs 9.9% (5.2×) |

The random-hour rate averages every eligible 24-hour window. The post-alert rate uses complete 24-hour windows starting at alert end. Background activity rose about fourfold. A storm can already be underway.

**Stricter check (post-hoc).** Keeping only alerts that began after six hours of Dst above −50 nT, a new storm onset followed within 24 hours for 35.6% of v2 B alerts (58/163) against 6.4% of quiet hours (5.6×), and for 44.8% of D alerts (7.0×). In v1 the B figure was 36.0% against 1.8%. This check was defined after the v2 scores were examined and is not part of the v2 lock. See [quiet_start.csv](results/quiet_start.csv) and report page 16.

### Statistics versus machine learning

The [paired bootstrap](results/paired_v2.csv) resamples 48 onset months 5,000 times. On v2 storms, all three Isolation Forests beat the rolling MAD baseline: B by 17.2 percentage points (95% interval +7.6 to +27.1), C by 12.9 (+1.1 to +25.0) and D by 19.4 (+8.9 to +30.6). Among the forests no storm difference is resolved: B minus D was −2.2 (−10.7 to +5.7). For ICMEs, B minus D was +4.8 (−3.5 to +15.1). Intervals are pointwise and unadjusted for twelve comparisons. B is the primary comparison.

### Structure coverage

In the v2 fixed run, 553 of 802 alerts received a catalogue or candidate label. The remaining 249 (31%) were unclassified. All 60 shock candidates are unverified. The [validation table](results/structure_checks.csv) compares candidate calls with reference overlaps before catalogue override.

## After-the-fact checks

Six stated limits were tested after the frozen results were examined. These checks read the saved alerts and change no rule or threshold. They are not part of the v2 lock. Scripts, tables and a full write-up are in [robustness/](robustness/README.md); `python robustness/test_robustness.py` re-runs them and requires identical tables; report page 17 summarises them.

| Limit | Check | Result for detector B |
|---|---|---|
| Not a forecast | Issue every alert 1, 2, 3 hours late | Before onset 45, 34, 28 of 93 storms (50 on paper) |
| Provisional Dst | Kp of 5 or more instead of Dst | 74 of 109 storms matched; chance 15.0 |
| Local lock | Blind run, 1 January 2025 to 20 November 2026 | 38 of 60 storms; chance 12.1, at most 27 in 1,000 |
| Candidate labels | CfA Wind shock list | 26 of 60 shock-labelled alerts confirmed; the list is incomplete |
| Alerts cluster | Shift alerts only 3 to 15 days | Chance 11.9, at most 22, against 58 observed |
| Ejections are harder | Ejections followed by a storm | 24 of 40 caught; missed ones had weaker fields |
| Model choice | Three other model families on the same test | At equal alert hours B matched 58 storms; Mahalanobis 49, One-Class SVM 41, Local Outlier Factor 32 |

With thresholds fixed in advance, a robust Mahalanobis distance matched 63 storms to B's 58, but flagged 1,313 hours against 825; report page 18 has the full table.

> **Limits, stated plainly.** A two-hour delivery delay cuts B's alerts before onset from 50 to 34. In the blind run B raised 8.1 alerts a month against 4 planned, so its fixed threshold has drifted with solar activity. The blind run shows the frozen rules work on later data. It does not prove when they were fixed. Dst after 2020 is provisional. Helios is a retrospective study, not a forecast service.

## Reproduction

Use Python 3.13.9 with the [pinned dependencies](requirements.txt). Run from the project root.

1. **`python verify.py`** runs offline source, grid, protocol, sealed score, geoeffective and v1 overlap checks. Only the standard library is required.
2. **`python test_protocol.py`** runs boundary tests, v1 regression checks and a reconstruction of fixed and adaptive v2 alert intervals.
3. **`python reproduce.py`** executes notebooks 01–06 twice in isolated working folders, one Python process per notebook. It blocks Python socket connections and reuses the sealed v2 score file. Earlier models are retrained. CSVs and HTML must match the supplied snapshot byte for byte. The report is regenerated on each pass. See the [current checksum inventory](docs/snapshot.csv). The [two-run record](docs/reproduction.csv) shows all 38 CSV and HTML outputs identical across the supplied files and both rebuilds. Those rebuilds used `--refit`, retraining every forest, and reproduced the sealed v2 scores byte for byte with Python 3.13.9 and the pinned packages. The optional `--refit` flag omits the score cache for independent model reproduction. It is unnecessary for normal verification.

For interactive use, start JupyterLab at the project root. Run numbered notebooks in order with fresh kernels. Notebook 04 writes v1 results. Notebook 05 appends the v1 labels, runs the development comparison and evaluates the frozen v2 scores. Notebook 06 publishes the explorer and report. Report pages 17 and 18 read the tables in `robustness/out`, which `robustness/robustness.py`, `shocks.py`, `blind.py` and `models.py` write; `reproduce.py` copies them into each rebuild.

**Rebuild the site.** `python -I observatory/build.py` reads the result tables, checks the headline numbers and writes `Helios-Observatory.html`. `observatory/test_engine.js` compares the in-browser detectors with the Python scores for every hour; the steps are in [observatory/README.md](observatory/README.md).

### Local checksums

There is no independent timestamp proving the settings preceded scoring. These SHA-256 values identify the reviewed files. The [timestamp log](docs/lock_history.csv) begins after scoring. For future experiments run `python record_lock.py docs/protocol_v3.json` with the relevant new protocol before scoring.

- `docs/protocol_v2.json` — `379184f0830d076667466336b91c6cf098d4728379cdc2312cc5b96a78b09d89`
- `data/processed/scores_v2.csv` — `209119205729eb6e0d1ae499f43a2396f1fe839720e0e4c4264161ca660c7b57`

## Reading the outputs

- [Alert catalogue](results/all_alerts.csv) contains 2,252 detector intervals (report page 14 shows the 15 v2 B intervals with the deepest Dst) across both versions and policies. Filter by split and policy before aggregating. [Original events](results/events.csv) retains v1's 201 fixed rows and original columns. UTC end times are exclusive.
- Geoeffective means observed Dst ≤ −50 nT during or in the next 24 hours. minimum_dst_nT uses that combined interval. after_24h_nT excludes the alert. A supplemental day completes seven year-end labels. within_split_geo, within_split_min and within_split_h preserve the censored analysis. Frozen summary geo counts exclude unknowns. Headline after_rate requires 24 full follow-up hours inside the split. The background compares equal-duration windows starting at eligible hours. These overlapping observations may include a storm in progress.
- [Episodes](results/storm_episodes.csv) separate low readings at least 12 h apart. Match the earliest start in [−24,+6] h around onset. One start may match nearby episodes. Positive lead is earlier. Missed episodes have blank lead. The null uses 1,000 circular whole-day shifts within calendar years. Timing tails are descriptive and unadjusted.
- [Structure checks](results/structure_checks.csv) compare wind-only labels to catalogue overlaps on 384 validation alerts. [Classification counts](results/classification.csv) use complete supplemental labels. A catalogue type accepts every qualifying overlap. The [ICME audit](results/catalogue_audit.csv) assigns each reference at most once per model and policy. Wind high-speed stream coverage ends in 2017. SIR/CIR, shock, ICME-like and high-speed stream are candidates. No independent shock or SIR boundary series was verified for both tests.
- [Exploration and physics](docs/Helios-Report.pdf) cover the daily examples, feature groups, assumptions, May 2024 event and limitations. The [offline explorer](results/Helios.html) works after extraction. Switch policies, choose a storm or ICME, toggle detectors and export the visible alerts. Selector summaries include all models for the selected policy.

## Repository layout

| Path | What is there |
|---|---|
| [`Helios-Observatory.html`](Helios-Observatory.html) | The interactive site as one offline file (served at `/` on Vercel) |
| [`observatory/`](observatory/README.md) | Site source: page, 3D scene, in-browser detectors, lab, build and engine test |
| [`notebooks/`](notebooks) | 01 acquire and verify · 02 explore and engineer · 03 detect and calibrate · 04 validate and interpret · 05 storm evaluation · 06 explorer and report |
| [`results/`](results) | Every output table, plus the plain offline explorer `Helios.html` |
| [`robustness/`](robustness/README.md) | The six after-the-fact checks, blind 2025–2026 run and model-family comparison |
| [`data/`](data) | Raw and extension inputs with [sources](data/sources.csv) and [manifest](data/extension/manifest.csv); processed hourly grid and sealed v2 scores |
| [`docs/`](docs) | Report, briefing slides, protocols, lock history, reproduction record, checksum snapshot, source notes |
| `verify.py` · `test_protocol.py` · `reproduce.py` · `record_lock.py` | Checks, protocol tests, two-pass rebuild, protocol lock |

## Data, provenance and credits

[Original sources](data/sources.csv) · [Extension inventory](data/extension/manifest.csv) · [Acquisition notes](docs/Sources.md)

- **Solar wind:** NASA OMNI2 hourly data.
- **Storm index:** the [Kyoto index service](https://wdc.kugi.kyoto-u.ac.jp/dstdir/) lists final Dst through 2020 and provisional values from 2021. The supplemental 1 January 2025 observations are label follow-up only.
- **Catalogues** used for ejections, shocks and high-speed streams are listed in [docs/Sources.md](docs/Sources.md).

Keep the supplied snapshots, because upstream values and catalogues can change.

**Third-party material in the site** (details in [observatory/LICENSES.txt](observatory/LICENSES.txt)): [three.js](https://threejs.org) (MIT), DM Sans and Instrument Serif (SIL Open Font License 1.1), Ashima Arts simplex noise (MIT), and the background track "Liminal Rest" by Lux-aeterna from Pixabay (Pixabay Content License; embedded in the page only, not redistributed on its own). The Sun, solar wind and Earth in the site are procedural; no imagery is used. Everything else is the project's own work.
