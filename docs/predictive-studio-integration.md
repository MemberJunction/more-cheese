# 🧀 Predictive Studio Integration in MoreCheese

This document details how **MoreCheese** (the International Cheese Federation reference implementation) integrates **MemberJunction Predictive Studio** to deliver real-time renewal risk intelligence, feature impact analysis, and bidirectional drill-down capabilities.

---

## 1. Architectural Overview & Transactional Foundation

In enterprise associations and trade organizations, member lifecycle state and churn risk are derived from actual commercial engagement rather than isolated static status fields. 

### Retirement of Synthetic `Membership Periods`
MoreCheese previously modeled membership spans using an intermediate synthetic table (`morecheesemembers_MembershipPeriod`). To align with canonical MemberJunction BizApps patterns:
1. **Entity Retirement**: The `morecheesemembers_MembershipPeriod` table and entity metadata were retired via migration `V202609200930__v1.2.x__Retire_Membership_Periods_Entity.sql`.
2. **Canonical Data Pipeline**: Member status, continuous tenure, expiration milestones, and renewal risk are derived directly from canonical BizApps transactions:
   - `MJ_BizApps_Orders: Orders` & `Order Lines` (Membership dues, recurring subscriptions, product purchases)
   - `morecheese_events: Event Registrations` (Symposiums, World Cheese Cup entries)
   - `morecheese_learning: Certifications & Course Enrollments` (Master cheesemaker credentials)
   - `MJ: Activities` (Inquiries, committee participation, portal sessions)

---

## 2. Predictive Studio Models (PS Model Rebuild)

MoreCheese's predictive models were rebuilt with the Predictive Studio Model Development Agent on the fully loaded MoreCheese database (`MJ_PS_MC_rebuild`) and verified against the holdout and smoke-scoring gates.

### Shipped Model: Member Renewal Risk (M1)
- **Target Entity & Variable**: `MoreCheese: Member Renewal Signals` · `RenewalOutcome within 1 days` (binary classification: `Lapsed` vs. `Renewed`).
- **Pipeline**: `Identify members at risk of not renewing their membership at their next renew…` (`88F21AF6-E859-49A9-96BF-52E1F49D7C50`, XGBoost with `learning_rate 0.05`, `max_depth 4`, `n_estimators 200`, copied from the agent's published winner (model `87244DEC`); the agent's search picked XGBoost, but PS saves the pipeline row with the plan's primary algorithm; Prediction Unit `2CD30970-BB54-4E0F-B275-84017F882EBE`; Evaluation Protocol `E5523668-B92C-4527-8DCE-1961A3804C95`).
- **Auto-Train Scoring Record Process**: `MoreCheese: Score Member Renewal Signals (PS)` (`A93F4310-3A1A-409C-BA17-9522AF747A8F`) runs daily (`0 3 * * *` UTC) on `MoreCheese: Member Renewal Signals` and opts in to `Configuration.autoTrain`, which trains, evaluates, publishes, and binds the model on each installing database (feature name `Identify members at risk of not renewing their membership at their next renew… (PS)`). No `MJ: ML Models` row or artifact ships in metadata.
- **Features Used (12 features)**: `MembershipTier`, `MemberSegment`, `MemberRegion`, `TenureDays`, `PriorTermsCount`, `OrdersCount`, `TotalOrderSpend`, `DaysSinceLastOrder`, `EventsAttendedCount`, `DaysSinceLastEvent`, `CoursesEnrolledCount`, `CoursesCompletedCount`. (`DuesAmount` was excluded pre-approval after the initial unsteered attempt triggered a 76.9% single-feature dominance / calibration hold.)
- **Holdout Metrics**: `AUC = 0.753` (`0.7530`), `calibration-slope = 1.04` (`1.0375`), `log-loss = 0.4439` (`log-loss gain vs flat guess = 0.0950`), `accuracy = 0.8032`, `brier = 0.1456`.
- **Smoke Verification**: On the build database, binding `BFEFE1F9-0B75-4A46-A838-752B808A9F00` scored all **2,392** members (`success = 2,392`, `error = 0`, `FeatureValue = 2,392`). On an upgraded and a fresh install, the Record Process auto-trained and published an XGBoost model (gate `beats-best-simple`), created one Active `(PS)` binding, and a run scored 2,392/2,392 with 2,392 Feature Values.
- **Known limitations (Predictive Studio follow-ups)**:
  - Feature Values appear from the second run: the first run trains, publishes and binds, but scores without the binding.
  - A later `mj sync push` of this metadata points the pipeline back at Prediction Unit v1. Scoring keeps using the Published model (auto-train does not retrain while one serves), but a manual retrain would use v1's original decision date.
  - The new process scores `MoreCheese: Member Renewal Signals` and writes no column copies, so `MemberProfile.RenewalProbability`, `RenewalStatus` and `RenewalScoredAt` are no longer refreshed: empty on fresh installs, and they keep the old model's last values on upgraded installs until the old runtime binding is withdrawn.

### Retired Models (No Replacement Shipped)
The legacy `ml-training-pipelines` file is removed from metadata and the prior `MoreCheese: Score Member Renewal Risk` Record Process (`CE98BCA3-DB7E-4244-80F6-7C4646763E5D`) is disabled (`Status: "Disabled"`, `ScheduleEnabled: false`):
- **Event No-Show Propensity (M2, retired)**: `MJ_BizApps_Orders: Event Order Lines` · `CheckInAt is set within 1 days`. Declined (`decline-no-signal`) because candidate features did not beat the base rate (`log-loss` improvement `0.0019`, 95% CI `-0.0003` to `0.0041`; initial attempt also hit gate `no-signal` at `0.0022 [-0.0028, 0.0072]`).
- **Course Completion Risk (M3, retired)**: `MoreCheese: Course Enrollments` · `CompletedOn`. The initial attempt was withheld at the gate (`calibration-held`, `slope = 0.5707` outside `0.8–1.2` with `EnrolledOn` 100.0% dominance); after excluding `EnrolledOn` pre-approval, the agent declined (`decline-no-signal`) because the remaining features did not beat the base rate (`log-loss` improvement `0.0000`, 95% CI `-0.0000` to `0.0000`).

---

## 3. Person Membership Panel (`PersonMembershipPanel`)

The `PersonMembershipPanel` in `packages/Angular/src/lib/custom/form-panels/` decorates the canonical `Person` entity record form with an association-specific intelligence cockpit:

- **Membership Status & Expiration**: Computes active vs. lapsed membership dynamically by querying the person's paid order lines for membership product SKUs.
- **Renewal Risk Metric Card**: Integrates with Predictive Studio's ML scoring pipeline to display:
  - **Risk Tier**: `Low`, `Medium`, `High`, or `Critical` with semantic badge coloring.
  - **Churn Probability**: Precise calibrated probability score (e.g., `82%`).
  - **Confidence Bounds**: Estimated confidence interval around the score.
- **Key Risk & Retention Drivers**: Breaks down the top positive factors (e.g., active committee service, recent event attendance) and negative factors (e.g., declining purchase cadence, overdue renewal notice) that influenced the model.
- **Two-Way Navigation**: Direct deep link to open the full Predictive Studio model cockpit for the current member.

---

## 4. Two-Way Deep Linking & Origin Tracking

MoreCheese fully leverages MemberJunction's bidirectional navigation and origin crumb architecture:

1. **Record Form → Predictive Studio**:
   - Operators inspecting a high-risk member can click the **Predictive Studio** icon in the membership panel to launch the model cockpit with that model pre-selected.
2. **Predictive Studio → Record Form**:
   - In Predictive Studio, inspecting evaluation rows or predictions provides a 1-click drilldown to open the target entity record (e.g., `Person` or `Order`).
   - The record tab opens displaying the record's user-friendly name (e.g., "ORD-00042") rather than raw database keys.
   - An **Origin Crumb** sits at the top of the record pane showing:
     - `Back to Predictive Studio › Model Name`
     - Clicking the crumb restores the exact studio view and grid position without state loss.

---

## 5. Verification & Testing

Unit tests in `packages/Angular/src/lib/custom/form-panels/person-membership-renewal-risk.test.ts` verify:
- Accurate membership determination from orders and line items.
- Grace period and lapse status calculations.
- Extraction and normalization of Predictive Studio feature impacts and risk tiers.
- Resilience when no prior prediction or orders exist for a newly created contact.
