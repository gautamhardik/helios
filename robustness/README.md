# Robustness checks (added after scoring)

These analyses test the six limits listed in the report and on the site. They
were written on 16 December 2026, **after** the frozen 2018-2024 evaluation.
They read the saved alerts, scores and inputs and change none of them. No
threshold or rule was altered, and nothing here feeds back into the results.

```
python robustness/robustness.py          # limits 1, 2, 5, 6 (no network)
python robustness/shocks.py              # limit 4 (uses robustness/sources/)
python robustness/shocks.py --download   # re-fetch the shock lists first
python robustness/blind.py               # limit 3 (uses data/blind/, refits the forests, about a minute)
```

Both scripts assert that they reproduce the frozen numbers (58 of 93 storms,
50 before onset, chance 12.9) before reporting anything new.

## Findings, held-out years 2021-2024, detector B

| # | Limit | Check | Result | Table |
|---|---|---|---|---|
| 1 | Not a forecast | Issue every alert 1, 2, 3 h late | Storms matched 57, 57, 56 of 93 (58 on paper). Alerted before onset: 45, 34, 28 (50 on paper). Median lead 2, 1, 0.5 h (3 h on paper). | `out/latency.csv` |
| 2 | Provisional Dst | Same test against Kp (from the OMNI2 files) | Kp >= 5: 74 of 109 storms matched, chance 15.0 (95th percentile 21). Kp >= 6: 32 of 36, chance 5.0. 67 of the 93 Dst storms have a Kp >= 5 storm within 24 h. | `out/kp.csv` |
| 2 | Provisional Dst | Is final Dst out? | Kyoto's final index page still ends at 2020 (read 16 Dec 2026). Not resolved. | - |
| 3 | Local lock | Blind run, 1 Jan 2025 to 20 Nov 2026 (`blind.py`) | B matched 38 of 60 storms; chance 12.1 (95th percentile 18, maximum 27 in 1,000). 34 alerted before onset, 26 if two hours late. Kp >= 5: 52 of 78, chance 15.3. A 21, C 32, D 35 of 60. No outside timestamp exists, so the lock itself is still unproven. | `out/blind.csv`, `out/blind_storms.csv`, `out/blind_alerts.csv` |
| 4 | Candidate labels | Shock labels vs CfA Wind shock list | 26 of 60 shock-labelled alerts (A 7/10, B 4/11, C 8/20, D 7/19) have a listed fast-forward shock within 2 h. Rule hours: 26 of 52 coincide with a listed shock; the rule finds 24 of 48 listed shocks. | `out/shock_alerts.csv`, `out/shock_rule.csv` |
| 5 | Alerts cluster | Stricter chance test: shift alerts only 3-15 days | Chance mean 11.9, 95th percentile 16, maximum 22 in 1,000 tries, against 58 observed. | `out/nulls.csv` |
| 5 | Alerts cluster | Merge alerts < 24 h apart and storms < 72 h apart | 214 alerts form 116 clusters; 93 storms form 74 groups; 53 groups matched. Cluster starts alone match 49 groups, chance 8.1 (95th percentile 12). | `out/clusters.csv` |
| 6 | Ejections are harder | What do the missed ones look like? | Of 40 ejections followed by a storm, B caught 24. Caught vs missed medians: peak field 19.4 vs 9.8 nT, minimum Bz -10.4 vs -5.5 nT, minimum Dst -73 vs -39 nT. | `out/ejections.csv` |

The same tables hold the 2018-2020 rows and detectors A, C and D.

## How to read these

- Limit 1 is the most sobering. B's alerts sit close to storm onset, so two
  hours of delivery delay removes about a third of the "before onset" cases.
  A, the statistical baseline, loses less (37 to 34) because it tends to fire
  earlier.
- Limit 2: Kp is an independent index with final values, and the result holds
  against it. That does not make the Dst counts final.
- Limit 4: the CfA list has few entries in some years (7 fast-forward shocks
  in 2024, 8 in 2022) and is not guaranteed complete. A label without a listed
  shock is unconfirmed, not shown wrong. Matching uses a nominal 1 h
  Wind-to-Earth delay and a 2 h tolerance; both are choices made here.
- Limit 5: the local-shift test keeps alerts inside the same active weeks, so
  it is harder to beat than the year-wide shift used in the frozen protocol.
- Limit 6 is descriptive. No detector was changed to catch more ejections,
  because tuning on the held-out years would break the test.

## Other model families

`models.py` asks whether the Isolation Forest was the right choice. Three
further detectors get what detector B gets: the five hourly inputs, training
on eligible hours of 2010-2015, and a threshold set on 2016-2017 so that each
flags exactly as many hours there as B does (337). Inputs are standardised,
with density and temperature on a log scale. Each model was run once.

| Detector | Storms matched of 93 | Chance | Alert hours | Matched at 825 hours |
|---|---|---|---|---|
| A rolling median | 42 | 10.2 | 734 | 45 |
| B Isolation Forest | 58 | 12.9 | 825 | 58 |
| C forest + history | 54 | 12.2 | 729 | 55 |
| D forest + physics | 60 | 12.4 | 741 | 64 |
| Robust Mahalanobis distance | 63 | 15.2 | 1,313 | 49 |
| Local Outlier Factor | 39 | 23.4 | 1,091 | 32 |
| One-Class SVM | 51 | 18.0 | 1,246 | 41 |

- With thresholds fixed in advance, the Mahalanobis distance matched more
  storms than B but used 59% more alert hours. Its excess over chance is 47.8
  against 45.1 for B and 47.6 for D.
- The last column cuts every detector to the 825 test hours B flags. That
  needs a threshold chosen on the test years, so it is descriptive only.
- The three new detectors drifted further from the planned alert rate in
  2021-2024 than the forests did.
- No setting was searched. A tuned SVM or LOF could do better; that was not
  tested.

## The blind run in more detail

- Data: NASA OMNI2 hourly files for 2025 and 2026, downloaded 16 December 2026
  (`data/blind/manifest.csv` has the hashes). The period ends on 20 November
  2026, the last full day with solar-wind values in the file.
- Nothing was fitted or tuned. The forests are rebuilt as in notebooks 04/05
  and the script asserts that the rebuilt detector B reproduces the sealed
  2024 scores before it is used. Thresholds are the frozen ones.
- Dst for this period comes from the OMNI2 file (word 41). It is provisional
  or real-time Kyoto data, like 2021-2024.
- Alert rates were above the planned 4 per month: A 4.6, B 8.1, C 5.3, D 5.1.
  B flagged 769 hours in 23 months, against 825 in the 48 months of
  2021-2024. The fixed thresholds were set on 2016-2017, a quiet Sun, so they
  fire more often near solar maximum. The chance comparison accounts for this
  because it shifts the same alerts.
- The three deepest storms (minimum Dst -236, -217 and -212 nT) were all
  matched by B, C and D. The storm of 29 September 2025 (-106 nT) was missed
  by all four detectors.
- Alerts before 1 January 2025 are not counted, so a storm in the first day
  can only be matched by alerts inside the period.

## Sources

- Kp: OMNI2 hourly files already in `data/raw` and `data/extension` (word 39,
  Kp x 10). The Dst column of the same files (word 41) equals the project's
  Kyoto Dst for every hour of 2019 and 2024 that was compared.
- Shocks: CfA Interplanetary Shock Database, Wind yearly summaries,
  https://lweb.cfa.harvard.edu/shocks/wi_data/ . Copies and SHA-256 hashes are
  in `sources/` (`manifest.csv`), retrieved 16 December 2026.
