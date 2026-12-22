# Power BI datasets

- **Cloud Export (16 rows)**: local reporting fixture modeled on the migration sample.
- **Scaled Synthetic**: deterministic generated data for analysis presentation; 2,400 requests, not copied from the cloud tenant.
- Date range: 2024-01-01 through 2028-12-31.
- The report separates sources in `DataScope`.
- The PBIP model uses local CSV files and Power Query's `Csv.Document`.

## Local refresh

The checked-in DataRoot parameter uses a neutral example path. Run `node scripts/prepare-powerbi.mjs` from the repository to create a separate local PBIP with DataRoot pointing to its five copied CSV files. Open the printed PBIP in Power BI Desktop and run Refresh. Keep the generated copy private because its parameter contains a workstation path. A service workspace needs an authorized accessible source.

The small fixture is defined in the generator. The historical DataScope label refers to the full seven-table migration, while the report uses only three requests, two expenses and two approvals from that fixture, plus synthetic dimensions. The report has no live Dataverse refresh. Filter DataScope before comparing either population. Policy Compliance Rate measures the share without an over-budget flag, not full policy eligibility.

## Desktop checkpoint

Desktop refreshed the private project after the date relationship and measure repair. Four active business relationships connect 8 departments and 1,827 dates to 2,403 requests, then to 2,771 expenses and 1,905 approvals. The model returned USD 2,554,799.57 including USD 313.00 from the small fixture and USD 2,554,486.57 from scaled data. Pending requests numbered 668. Mean approval duration was 40.73489 hours. Annual department budget less all displayed expenses was USD -1,770,799.57. The no-over-budget proxy was 100%.

Run `python -B scripts/reconcile-desktop.py <private-query-output-directory>` on Desktop DAX exports. Use report-result.csv for the scalar measures and report-DateYearMonth.csv, report-DepartmentDepartment.csv, report-TravelRequestDataScope.csv for grouped counts and totals. Preserve bracketed DAX column names. All 48 populated months, eight departments and both scopes matched the CSV recomputation. The saved Desktop instance was repaired in place. A fresh open on a second workstation and Service refresh were not tested.
