import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RegisterClassEx } from '@memberjunction/global';
import type { BaseEntity } from '@memberjunction/core';
import { BaseFormPanel, BaseFormsModule } from '@memberjunction/ng-base-forms';
import { SonarRecordScoresComponent } from '@mj-biz-apps/sonar-ng';

/**
 * More Cheese's Sonar contributions: every Sonar score a member (People) or a member company
 * (Organizations) holds, with each score's "why this score" breakdown, as its own rail tab.
 *
 * Sonar is a generic scoring engine and knows nothing about People or Organizations; Common's
 * forms know nothing about Sonar. More Cheese is the app that scores those entities, so it is the
 * one that wires them together (forms architecture guide §7c). Score rows reach their record
 * through a polymorphic key (AnchorEntityID + AnchorRecordID), so there is no related-entity grid
 * to claim. contributionKey must equal SectionKey.
 */
const SONAR_SCORES_TEMPLATE = `
    <mj-collapsible-panel
        SectionKey="moreCheeseSonarScores"
        SectionName="Sonar Scores"
        Icon="fa-solid fa-wave-square"
        Variant="related-entity"
        [Form]="FormComponent"
        [FormContext]="FormContext"
        [DefaultExpanded]="true">
        @if (Record.IsSaved) {
            <sonar-record-scores [EntityName]="Record.EntityInfo.Name" [RecordID]="RecordID"></sonar-record-scores>
        }
    </mj-collapsible-panel>
`;

/** Shared behavior for both contributions. Sonar keys a score by the anchor's single primary key
 *  value (People and Organizations both have one), read without depending on Common's entity package. */
abstract class SonarScoresPanelBase extends BaseFormPanel<BaseEntity> {
    public get RecordID(): string | null {
        const id: string | number | null = this.Record.FirstPrimaryKey?.Value ?? null;
        return id != null && String(id).length > 0 ? String(id) : null;
    }
}

@RegisterClassEx(BaseFormPanel, {
    key: 'form-panel:People:morecheese-sonar-scores',
    metadata: {
        entity: 'MJ_BizApps_Common: People',
        slot: 'after-related',
        sortKey: 95,
        contributionKey: 'moreCheeseSonarScores',
        inclusion: 'Primary',
    },
})
@Component({
    selector: 'mc-person-sonar-scores-panel',
    standalone: true,
    imports: [BaseFormsModule, SonarRecordScoresComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: SONAR_SCORES_TEMPLATE,
})
export class PersonSonarScoresPanel extends SonarScoresPanelBase {}

@RegisterClassEx(BaseFormPanel, {
    key: 'form-panel:Organizations:morecheese-sonar-scores',
    metadata: {
        entity: 'MJ_BizApps_Common: Organizations',
        slot: 'after-related',
        sortKey: 95,
        contributionKey: 'moreCheeseSonarScores',
        inclusion: 'Primary',
    },
})
@Component({
    selector: 'mc-organization-sonar-scores-panel',
    standalone: true,
    imports: [BaseFormsModule, SonarRecordScoresComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: SONAR_SCORES_TEMPLATE,
})
export class OrganizationSonarScoresPanel extends SonarScoresPanelBase {}
