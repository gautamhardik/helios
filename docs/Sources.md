# Input snapshots and transformations

The original 24 checksums are in data/sources.csv. The extension adds nine inputs in data/extension/manifest.csv plus one day of descriptive follow-up. The v2 holdout comprises 2021–2024 only.

## Solar wind

[NASA SPDF hourly OMNI2](https://spdf.gsfc.nasa.gov/pub/data/omni/low_res_omni/) supplies one whitespace-delimited file per year. The first three fields are year, ordinal day and UTC hour. Notebook 05 checks all three against the Dst clock and uses the same fill codes and channel order as notebook 01. Training inputs retain the original 12 significant digit serialization. December 2020 provides causal history for January 2021.

## Geomagnetic response

[WDC Kyoto](https://wdc.kugi.kyoto-u.ac.jp/dstdir/) lists [final values](https://wdc.kugi.kyoto-u.ac.jp/dst_final/index.html) through December 2020 and [provisional values](https://wdc.kugi.kyoto-u.ac.jp/dst_provisional/index.html) from January 2021. The designation is the source status at retrieval. A future revision could change crossings.

The extension uses each monthly provisional HTML table. Substitute the two-digit month for {MM} in the manifest. Parse the preformatted daily rows after DAY as signed integers, including adjacent negative values. Check the calendar day sequence and 24 readings per day. Hours 1–24 map to 00–23 UTC. Serialize UTC and integer nT without headers. The first day of [January 2025](https://wdc.kugi.kyoto-u.ac.jp/dst_provisional/202501/index.html) supplies data/extension/dst_tail.csv, SHA-256 f2edc63fd77a5baed1ee9f6a50338052dfc056f8a2ced66797557fe1a839624f. It is excluded from training, thresholds, nulls and frozen rates.

## Structure references

[Richardson and Cane](https://izw1.caltech.edu/ACE/ASC/DATA/level3/icmetable2.html) supplies disturbance, start and end times. The extension retains rows with ejecta start in 2021–2024. Normalize whitespace, read the leading date and four-digit UTC time from each of the first three cells and require unique starts and positive durations. The v1 extract remains frozen.

[HELIO4CAST SIRCAT v1](https://doi.org/10.6084/m9.figshare.12416906) supplies Wind high-speed stream boundaries. Other spacecraft do not establish coverage at Earth. IPShocks and the Jian lists were considered, but no verified complete near-Earth series for both tests was obtained. Do not equate an inferred compression with an independently confirmed shock or recurrence.

The [López temperature relation](https://doi.org/10.1029/JA092iA10p11189) uses solar wind speed in km/s. Page 11 specifies the implemented coefficients. The interval statistic is the median of hourly observed-to-expected temperature ratios. The additional cuts are project rules. No Dst information enters classification.

## After-the-fact checks

These inputs were added on 16 December 2026, after scoring. They are not part of the v2 holdout or its lock.

[NASA SPDF hourly OMNI2](https://spdf.gsfc.nasa.gov/pub/data/omni/low_res_omni/) files for 2025 and 2026 are in data/blind with their SHA-256 digests in data/blind/manifest.csv. The blind run uses the solar wind channels as before and takes Kp and Dst from the same files (words 39 and 41). For 2024 the OMNI2 Dst equals the project's Kyoto series hour for hour. The record ends on 20 November 2026.

The [CfA Wind interplanetary shock list](https://lweb.cfa.harvard.edu/shocks/wi_data/) yearly pages for 2018 to 2024 are saved in robustness/sources with digests in robustness/sources/manifest.csv. The list is not complete for recent years, so an unmatched shock label is unconfirmed, not refuted.
