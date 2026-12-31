# ICF treasury and calibrated forecasts

The More Cheese [Open App manifest](../mj-app.json) installs
[`mj-bizapps-fpna`](https://github.com/MemberJunction/bizapps-fpna) (`>=7.3.0 <8.0.0`)
with the demo. The [showcase loader](../scripts/load-fpna-showcase.mjs) runs after the
data and spaces exist. It uses the host's order and payment history, trained models
and artifact IDs, so those results stay out of release migrations.

## Run the showcase

From the More Cheese root, preview the commands and sharing targets offline.
This works without sibling checkouts, a database or a sidecar.

```sh
npm run fpna:load -- --mj ../MJ --dry-run
```

Use a built MJ workspace with `@mj-biz-apps/fpna-server` in `dynamicPackages.server`.
FP&A 7.3.0 adds the `GenerateBoardPackArtifact` operation required by the full run.
Apply the SQL Server migrations and load the More Cheese data, ICF brand kit and
Collaboration spaces first.

Set `DB_DATABASE` and the other `DB_*` connection settings in the shell or MJ's
`.env`. Start MJAPI with local development authentication enabled against that
database, with `PREDICTIVE_STUDIO_SIDECAR_URL` pointing at the running Predictive
Studio v2 sidecar (for example `http://localhost:8000`) so live quant operations
(such as `FPNA.OptimizeCapitalAllocation` Sobol + HiGHS) use the sidecar rather
than falling back, and with `STORAGE_LOCAL_ROOT` set to match the ML seed's model
artifact directory (default `~/.memberjunction/storage`) so MJAPI can reload the
trained local model artifacts. `MJAPI_URL` defaults to
`http://localhost:${GRAPHQL_PORT:-4000}`.

Before writing, the loader resolves `mssql` from MJ, checks MJAPI readiness and
compares the connected SQL database with an uncached GraphQL read using MJAPI's
default development user. Each explicit `--presenter` must be active, except for
Claire Dubois, Marco Bellini and Astrid Lindqvist, whom the treasury seed creates
or reactivates. Treasury uses Claire's development login. A full run also requires
at least one open target space.

```sh
# Seed just the treasury and snapshots
npm run fpna:load -- --mj ../MJ --skip-ml

# Run both seeds with the PS v2 sidecar at the supplied address
npm run fpna:load -- --mj ../MJ --fpna ../bizapps-fpna \
  --sidecar-url http://localhost:8000 --presenter you@example.org
```

Use `--mj` or `MJ_DIR` to select the host (default `../MJ`). The loader looks for
`bizapps-fpna` beside MJ, then beside More Cheese. Override discovery with
`--fpna` or `FPNA_DIR`. A full run requires a checkout containing **both** seed
scripts below. The loader checks both paths before starting. If only the treasury
seed is present, `--skip-ml` also skips board pack generation and sharing.
Omitting `--sidecar-url` leaves the endpoint to the ML seed.

[build-demo-db.sh](../scripts/build-demo-db.sh) migrates FP&A after Sales and
checks MJAPI after elections. If MJAPI is offline, the database build finishes
successfully and prints the resume command. Start the Predictive Studio v2 sidecar,
restart MJAPI with the printed `DB_DATABASE`, `PREDICTIVE_STUDIO_SIDECAR_URL`, and
matching `STORAGE_LOCAL_ROOT`, then run that command from the More Cheese root. For
example, a full run on an existing database can resume as follows.

```sh
scripts/build-demo-db.sh --ws /path/to/workspace --db MJ_MoreCheese_Demo \
  --from fpna --presenter you@example.org --sidecar-url http://localhost:8000
```

**The default `create` step drops the database.** Use `--from fpna` to run just
the loader. Both `--from fpna` and `--with-fpna` make loader failures fatal even
when MJAPI is offline. The builder forwards `--skip-ml` and `--sidecar-url`. Check
`load-fpna-showcase.log` in the build's log directory and restart MJAPI against
the demo database before presenting.

## What to show in FP&A

`bizapps-fpna/scripts/seed-more-cheese-fpna.mjs` upserts the three companies and
the Production, Base, Outperform and Downside assumption sets on the CASH plan.

| Company | Location | Opening cash | Monthly OpEx baseline | 2× OpEx reserve floor |
| --- | --- | ---: | ---: | ---: |
| ICF-HQ | Madison | USD 685,000 | USD 215,000 | USD 430,000 |
| ICF-EU | Basel | EUR 340,000 | EUR 90,000 | EUR 180,000 |
| ICF-LAB | Burlington | USD 192,500 | USD 46,500 | USD 93,000 |

### ICF nonprofit `2× OpEx` monthly Reserves Distribution Policy

Immediately after the treasury seed runs (on both full runs and `--skip-ml` runs),
`scripts/load-fpna-showcase.mjs` applies ICF's nonprofit **2× OpEx monthly Reserves
Distribution Policy** across all three legal entities (`FloorType = 'MonthsOfOpex'`,
`FloorMonths = 2`, `LookaheadDays = 30`, `ScopeType = 'Company'`). Each month,
operating cash projected above the forecasted 30-day high-water mark of **2× monthly
operating expenses** is eligible to sweep into ICF's designated federation reserves
and endowments while preserving a two-month operating cushion.

In **FP&A → Cash Flow**, compare opening balances, budgets and the weekly cash
floor. Inspect the bridge from the seed snapshot to the weekly snapshot, then the
HQ distribution batch pending approval when headroom above the 2× OpEx reserve floor
allows.

`bizapps-fpna/scripts/seed-more-cheese-fpna-ml.mjs` owns live Predictive Studio v2
training, calibration and the seven FP&A actions. No model weights ship with
More Cheese. Models 1, 2a, and 3A train live on deterministic synthetic panels
calibrated to ICF `OrderHeader`, `PaymentHeader`, and organization history
(recorded on each model as `synthetic-panel-calibrated-to-icf`), so their holdout
metrics describe those calibrated panels rather than independent historical
out-of-sample payment ledgers. The loader supplies the ICF scenario as JSON in the
child process's `ICF_FPNA_SHOWCASE_SPEC` environment variable, and passes the
brand kit with `--brand-kit-id`.

| Model | Demonstration |
| --- | --- |
| 1 · Invoice Collections Timing | Quantile LightGBM and conformalized quantile regression (CQR) trained live on a deterministic synthetic panel calibrated to ICF `OrderHeader`/`PaymentHeader` median lag and organization IDs. |
| 2a · B2B Organization Renewal & Churn Hazard | Calibrated binary model trained live on a deterministic synthetic B2B panel calibrated to ICF organizations. |
| 2b · Individual Member Renewal | The ML seed checks the separately managed [More Cheese #172](https://github.com/MemberJunction/more-cheese/pull/172) integration. The loader never creates a second pipeline or trains a replacement. |
| 3A · Weekly Operating Cash Series | Damped Holt-Winters ETS and Fourier-Ridge-AR(1) with conformal intervals trained live on a synthetic weekly operating cash series calibrated to ICF-HQ. |
| 4 · Capital allocation | The mixed-integer optimizer compares five FY27 investments against staffing, liquidity and project constraints. |
| 6 · Historical calibration | Compare observed P10–P90 coverage with the illustrative targets. HQ aims for about 86%. EU's deliberately narrow intervals aim for about 74% to surface a drift warning. Live results can vary. |

Model 2b references pipeline `88F21AF6-E859-49A9-96BF-52E1F49D7C50`,
prediction unit `2CD30970-BB54-4E0F-B275-84017F882EBE` and record process
`A93F4310-3A1A-409C-BA17-9522AF747A8F`. Deploy #172's metadata to see that
signal. Its record process owns training and scoring.

The FY27 candidates use illustrative HQ planning dollars, FTE requirements and
weekly cash flows followed by annual residuals. **Madison Tasting Hall Expansion**
and **Basel Cold-Chain Logistics Hub** compete for one facilities slot. **AI Sensory
Quality Lab** depends on the **Alpine Cheese Accreditation Portal**. **Artisan
Exporter Trade Mission** can proceed independently. Compare the selected portfolio
and breach probability with the cash Monte Carlo, reverse stress, variance,
account churn and calibration results before generating the pack.

## Find the executive board pack

`FPNA.GenerateBoardPackArtifact` produces a live MJ Doc with `:::mj-block`
directives and MJ Slides styled by the
[ICF Artisan Heritage Brand Kit](../config/brand-kits/.brand-kits.json)
(`D862EB80-5635-5870-A342-C85C173EF39B`). The kit belongs to More Cheese, keeping
customer branding out of FP&A. Use MJ Core's generic version freeze to preserve a
reviewed version. There is no custom board freeze or eSign workflow.

The loader passes `--reuse-existing` to the ML seed. Reruns must keep the ICF
Doc and Slides artifact IDs and publish updated versions on those records.
The seed writes the result to the temporary `--json-out` path or emits
`FPNA_ML_SUMMARY=` followed by one line of JSON. The native result has an
`Artifacts` array with `Format` (`doc` or `slides`), `ArtifactID` and `VersionID`.
A compact result can supply `docArtifactId` and `slidesArtifactId` to resolve
their latest versions. A failed result, missing format or invalid artifact or
version stops the run before any links or permissions are written.

Open the home Space's **Library** tab and select **FP&A Board Packs**.
The first open space in this list becomes the home for new artifacts.

1. Finance, Audit & Endowment Committee
2. ICF Executive Board of Directors
3. ICF Staff

Collaboration 7.2.0 stores a single primary Library association (`SpaceArtifact`)
for each artifact. The loader uses the artifact's `SpaceItem` for that home and
records links to secondary spaces as `SpaceAnchor` rows in the database. Readers
can open the pack immediately in the home Library, **MJ Artifacts** or **FP&A's
Board Pack viewer**. Reruns keep the existing home and refresh its version.

The standard More Cheese space plan includes ICF Staff. The Committees showcase
provides the first two spaces. Missing or closed targets are logged. If multiple
open spaces have the same name, the oldest wins, with ID breaking ties.

Claire, Marco, the demo user, ICF leadership, active Finance, Senior Finance (AR)
and CFO role holders, and each `--presenter` receive **read, edit and share**.
Other active home-space members and the owner receive **read** access.
The loader preserves existing rights and space membership and grants no delete
permission.
