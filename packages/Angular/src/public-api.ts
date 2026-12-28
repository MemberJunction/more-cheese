/**
 * @mj-biz-apps/more-cheese-ng — the CLIENT BOOTSTRAP package.
 *
 * MJExplorer bundles this package; evaluating it fires the @RegisterClass
 * decorators for the generated entity forms, and the host's generated
 * class-registration manifest imports the form components by name — so every
 * generated component must be exported here.
 *
 * NOTE: regenerated 2026-07-23 to match the 16 CodeGen-generated forms exactly
 * (removed 2 stale cross-scope common exports; added 7 missing morecheese exports).
 */

// Register entity subclasses on the client
import '@mj-biz-apps/more-cheese-entities';

// Evaluate the generated forms module (fires @RegisterClass for every form)
import './lib/generated/generated-forms.module';

// Custom form contributions to upstream apps' forms (forms architecture guide §7c).
// Importing the file fires @RegisterClassEx; the People form picks the panel up at runtime.
import './lib/custom/form-panels/person-membership.panel';
export { PersonMembershipPanel } from './lib/custom/form-panels/person-membership.panel';
export { PersonMembershipComponent } from './lib/custom/form-panels/person-membership.component';
// Staff section contributor (Common's Organization form): importing fires @RegisterClass.
import './lib/custom/form-panels/organization-staff-membership.contributor';
export { MoreCheeseStaffContributor } from './lib/custom/form-panels/organization-staff-membership.contributor';
// Sonar scores on People and Organizations (Sonar itself stays entity-agnostic): importing fires @RegisterClassEx.
import './lib/custom/form-panels/sonar-scores.panel';
export { PersonSonarScoresPanel, OrganizationSonarScoresPanel } from './lib/custom/form-panels/sonar-scores.panel';

// Re-export for consumers + the host class-registration manifest
export { GeneratedFormsModule } from './lib/generated/generated-forms.module';
export { morecheeseeventsCompetitionEntryFormComponent } from './lib/generated/Entities/morecheeseeventsCompetitionEntry/morecheeseeventscompetitionentry.form.component';
export { morecheeselearningCertificationFormComponent } from './lib/generated/Entities/morecheeselearningCertification/morecheeselearningcertification.form.component';
export { morecheeselearningCourseEnrollmentFormComponent } from './lib/generated/Entities/morecheeselearningCourseEnrollment/morecheeselearningcourseenrollment.form.component';
export { morecheeselearningCourseFormComponent } from './lib/generated/Entities/morecheeselearningCourse/morecheeselearningcourse.form.component';
export { morecheeselearningMemberCertificationFormComponent } from './lib/generated/Entities/morecheeselearningMemberCertification/morecheeselearningmembercertification.form.component';
export { morecheesemembersAdvocacyActionFormComponent } from './lib/generated/Entities/morecheesemembersAdvocacyAction/morecheesemembersadvocacyaction.form.component';
export { morecheesemembersDataQualityLabelFormComponent } from './lib/generated/Entities/morecheesemembersDataQualityLabel/morecheesemembersdataqualitylabel.form.component';
export { morecheesemembersMemberProfileFormComponent } from './lib/generated/Entities/morecheesemembersMemberProfile/morecheesemembersmemberprofile.form.component';
export { morecheesemembersOrganizationProfileFormComponent } from './lib/generated/Entities/morecheesemembersOrganizationProfile/morecheesemembersorganizationprofile.form.component';


/**
 * Bootstrap function named by mj-app.json "startupExport" for the client.
 * The static imports above handle all registration; this function ensures
 * the module is fully evaluated.
 */
export function LoadMoreCheeseDemoClient(): void {
    // Static imports above ensure all classes are registered.
}
