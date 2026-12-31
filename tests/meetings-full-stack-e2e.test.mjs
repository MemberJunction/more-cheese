import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ComputeMeetingFollowUpFingerprint,
  DEFAULT_MEETING_TYPE_REGISTRY,
  ExtractFollowUpKeyMarker,
  FormatFollowUpTaskLinkDescription,
  HASHED_ICAL_UID_MARKER,
  ICF_MEETINGS_DEMO_ACTORS,
  ICF_ROLE_IDS,
  IcfMeetingsE2EOrchestrator,
  MAX_ICAL_UID_STORAGE_LENGTH,
  MEETING_SPINE_ENTITIES,
  NormalizeICalUid,
  RunIcfDiscoveryCallFullStackScenario,
  ValidateMeetingTypeExtensionEntity,
} from '../packages/Server/dist/icf-meetings-e2e.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

function independentSha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function runStructuralOpsecScan(rootDir, { requireAllPermanent = true } = {}) {
  const permanentFiles = [
    path.join(rootDir, 'packages', 'Server', 'src', 'icf-meetings-e2e.ts'),
    path.join(rootDir, 'packages', 'Server', 'src', 'index.ts'),
    path.join(rootDir, 'packages', 'Server', 'package.json'),
    path.join(rootDir, 'tests', 'meetings-full-stack-e2e.test.mjs'),
    path.join(rootDir, 'docs', 'meetings-full-stack-e2e-showcase.md'),
    path.join(rootDir, 'README.md'),
    path.join(rootDir, 'package.json'),
    path.join(rootDir, '.github', 'workflows', 'build.yml'),
  ];
  if (requireAllPermanent) {
    for (const permanentPath of permanentFiles) {
      assert.equal(
        fs.existsSync(permanentPath),
        true,
        `Required permanent file missing from OPSEC scan: ${permanentPath}`,
      );
    }
  }
  const changesetDir = path.join(rootDir, '.changeset');
  const pendingChangesets = fs.existsSync(changesetDir)
    ? fs
        .readdirSync(changesetDir)
        .filter((f) => f.endsWith('.md') && f !== 'README.md')
        .map((f) => path.join(changesetDir, f))
    : [];

  const approvedDomains = new Set([
    'morecheese.example',
    'morecheese.org',
    'alpinevat.example',
    'lakemail.example',
    'quillpost.example',
    'mailhaven.example',
    'postfield.example',
    'example.com',
  ]);
  const emailRe = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
  const secretRe = /\b(sk-proj-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/;

  const existingPermanent = permanentFiles.filter((p) => fs.existsSync(p));
  const scannedFiles = [...existingPermanent, ...pendingChangesets];
  for (const filePath of scannedFiles) {
    const text = fs.readFileSync(filePath, 'utf8');
    assert.equal(secretRe.test(text), false, `Secret token pattern detected in ${filePath}`);
    emailRe.lastIndex = 0;
    let match;
    while ((match = emailRe.exec(text)) !== null) {
      assert.ok(
        approvedDomains.has(match[1].toLowerCase()),
        `Unapproved email domain '${match[1]}' in ${filePath}`,
      );
    }
  }
  return { permanentCount: existingPermanent.length, changesetCount: pendingChangesets.length };
}

test('1. Stage 1 (MJ: Scheduling Bookings -> MJ: Calendar Event Links / MJ: Meetings) enforces strict validation, instant-based replay, and immutable identity correlation', () => {
  const distIndex = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.js');
  const distIndexDts = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.d.ts');
  assert.match(fs.readFileSync(distIndex, 'utf8'), /export \* from '\.\/icf-meetings-e2e\.js';/);
  assert.match(fs.readFileSync(distIndexDts, 'utf8'), /export \* from '\.\/icf-meetings-e2e\.js';/);

  const { Orchestrator, Result } = RunIcfDiscoveryCallFullStackScenario();
  const { InitialBooking, ReplayBooking, RescheduledBooking } = Result.Stage1;

  assert.equal(InitialBooking.Action, 'Created');
  assert.equal(InitialBooking.Booking.EntityName, 'MJ: Scheduling Bookings');
  assert.equal(InitialBooking.CalendarEventLink.EntityName, 'MJ: Calendar Event Links');
  assert.equal(InitialBooking.CoreMeeting.EntityName, 'MJ: Meetings');
  assert.equal(InitialBooking.Booking.Title, 'ICF Q4 Alpine Dairy Standards Discovery Call');
  assert.equal(InitialBooking.Booking.Status, 'Confirmed');
  assert.equal(InitialBooking.Booking.DeliveryCount, 1);
  assert.equal(InitialBooking.CoreMeeting.SchedulingBookingID, InitialBooking.Booking.ID);
  assert.equal(InitialBooking.CoreMeeting.CalendarEventLinkID, InitialBooking.CalendarEventLink.ID);
  assert.equal(InitialBooking.CoreMeeting.AIMemoryEnabled, true);
  assert.equal(
    InitialBooking.NormalizedICalUid.Normalized,
    'icf-q4-alpine-standards-discovery-2026@morecheese.example',
  );
  assert.equal(InitialBooking.NormalizedICalUid.WasHashed, false);

  assert.equal(ReplayBooking.Action, 'Replayed');
  assert.equal(ReplayBooking.Booking.ID, InitialBooking.Booking.ID);
  assert.equal(ReplayBooking.Booking.DeliveryCount, 2);

  assert.equal(RescheduledBooking.Action, 'Rescheduled');
  assert.equal(RescheduledBooking.Booking.Status, 'Rescheduled');
  assert.equal(RescheduledBooking.Booking.StartsAtISO, '2026-10-19T16:00:00.000Z');
  assert.equal(RescheduledBooking.CoreMeeting.StartsAtISO, '2026-10-19T16:00:00.000Z');

  const validReplayInput = {
    BookingID: InitialBooking.Booking.ID,
    CoreMeetingID: InitialBooking.CoreMeeting.ID,
    CalendarEventLinkID: InitialBooking.CalendarEventLink.ID,
    BookingSlug: InitialBooking.Booking.BookingSlug,
    Title: InitialBooking.Booking.Title,
    StartsAtISO: RescheduledBooking.Booking.StartsAtISO,
    EndsAtISO: RescheduledBooking.Booking.EndsAtISO,
    TimeZone: InitialBooking.Booking.TimeZone,
    Location: InitialBooking.Booking.Location,
    JoinURL: InitialBooking.CoreMeeting.JoinURL,
    OrganizerPersonID: InitialBooking.Booking.OrganizerPersonID,
    OrganizerPersonName: InitialBooking.Booking.OrganizerPersonName,
    OrganizerEmail: InitialBooking.CalendarEventLink.MailboxEmail,
    InviteePersonID: InitialBooking.Booking.InviteePersonID,
    InviteeName: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    InviteeEmail: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerEmail,
    OrganizationID: InitialBooking.Booking.OrganizationID,
    OrganizationName: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    ProviderKind: InitialBooking.CalendarEventLink.ProviderKind,
    ProviderEventID: InitialBooking.CalendarEventLink.ProviderEventID,
    ICalUID: InitialBooking.CalendarEventLink.RawICalUID,
    Visibility: 'Standard',
    MeetingType: 'Discovery Call',
  };

  // M-08: Equivalent ISO instant without `.000` classifies as Replayed (NOT Rescheduled!)
  const equivReplay = Orchestrator.ConfirmSchedulingBooking({
    ...validReplayInput,
    StartsAtISO: '2026-10-19T16:00:00Z',
    EndsAtISO: '2026-10-19T16:45:00Z',
  });
  assert.equal(equivReplay.Action, 'Replayed');

  // M-01 + M-08: Replay rejects mismatched CalendarEventLinkID, ICalUID, ProviderEventID, OrganizerPersonID, bad audience UUIDs, or CoreMeetingID hijack
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        CalendarEventLinkID: '77777777-8888-4000-8000-000000000099',
      }),
    /already correlated to CalendarEventLinkID/,
  );
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        ICalUID: 'different-uid@morecheese.example',
      }),
    /already correlated to ICalUID/,
  );
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        ProviderEventID: 'tampered-provider-event',
      }),
    /already correlated to provider event/,
  );
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.PriyaNatarajanPersonID,
      }),
    /already owned by OrganizerPersonID/,
  );
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        AudienceRoleIDs: ['not-a-uuid'],
      }),
    /Invalid UUID for AudienceRoleIDs/,
  );
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        BookingID: '77777777-8888-4000-8000-000000000098',
      }),
    /CoreMeetingID .* is already owned/,
  );

  // R3-H02 & R3-M07: Stage 1 explicit empty AudienceRoleIDs revokes audience through Stage 2 -> Stage 5, and invalid enums fail closed!
  const revokeSim = new IcfMeetingsE2EOrchestrator();
  const s1Create = revokeSim.ConfirmSchedulingBooking({
    ...validReplayInput,
    BookingID: '77777777-4001-4000-8000-000000000001',
    CoreMeetingID: '77777777-4002-4000-8000-000000000001',
    CalendarEventLinkID: '77777777-4003-4000-8000-000000000001',
    ICalUID: 'icf-audience-revoke-test@morecheese.example',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  revokeSim.MaterializeCanonicalMeeting({
    SchedulingBookingID: s1Create.Booking.ID,
    CoreMeetingID: s1Create.CoreMeeting.ID,
    CalendarEventLinkID: s1Create.CalendarEventLink.ID,
    ICalUID: s1Create.CalendarEventLink.RawICalUID,
    MeetingType: s1Create.Booking.MeetingType,
    Name: s1Create.Booking.Title,
    Visibility: s1Create.Booking.Visibility,
    StartsAtISO: s1Create.Booking.StartsAtISO,
    EndsAtISO: s1Create.Booking.EndsAtISO,
    TimeZone: s1Create.Booking.TimeZone,
    Location: s1Create.Booking.Location,
    OrganizerPersonID: s1Create.Booking.OrganizerPersonID,
    OrganizerPersonName: s1Create.Booking.OrganizerPersonName,
    UpdatedAtISO: '2026-10-19T16:00:00.000Z',
    OrganizationIDs: [s1Create.Booking.OrganizationID],
    AudienceRoleIDs: s1Create.Booking.AudienceRoleIDs,
  });
  const s1Revoked = revokeSim.ConfirmSchedulingBooking({
    ...validReplayInput,
    BookingID: s1Create.Booking.ID,
    CoreMeetingID: s1Create.CoreMeeting.ID,
    CalendarEventLinkID: s1Create.CalendarEventLink.ID,
    ICalUID: s1Create.CalendarEventLink.RawICalUID,
    AudienceRoleIDs: [],
  });
  assert.deepEqual(s1Revoked.Booking.AudienceRoleIDs, []);
  revokeSim.MaterializeCanonicalMeeting({
    SchedulingBookingID: s1Revoked.Booking.ID,
    CoreMeetingID: s1Revoked.CoreMeeting.ID,
    CalendarEventLinkID: s1Revoked.CalendarEventLink.ID,
    ICalUID: s1Revoked.CalendarEventLink.RawICalUID,
    MeetingType: s1Revoked.Booking.MeetingType,
    Name: s1Revoked.Booking.Title,
    Visibility: s1Revoked.Booking.Visibility,
    StartsAtISO: s1Revoked.Booking.StartsAtISO,
    EndsAtISO: s1Revoked.Booking.EndsAtISO,
    TimeZone: s1Revoked.Booking.TimeZone,
    Location: s1Revoked.Booking.Location,
    OrganizerPersonID: s1Revoked.Booking.OrganizerPersonID,
    OrganizerPersonName: s1Revoked.Booking.OrganizerPersonName,
    UpdatedAtISO: '2026-10-19T17:00:00.000Z',
    AudienceRoleIDs: s1Revoked.Booking.AudienceRoleIDs,
  });
  const postRevokeDigest = revokeSim.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: {
      UserID: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownUserID,
      DisplayName: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownName,
      RoleIDs: [ICF_ROLE_IDS.StaffMember],
    },
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
  });
  assert.equal(postRevokeDigest.Citations.length, 0);

  // R3-M07: Runtime enum allowlist validation rejects bogus ProviderKind / Visibility / MeetingType / LocationType
  assert.throws(
    () =>
      revokeSim.ConfirmSchedulingBooking({
        ...validReplayInput,
        BookingID: '77777777-4091-4000-8000-000000000001',
        CoreMeetingID: '77777777-4092-4000-8000-000000000001',
        CalendarEventLinkID: '77777777-4093-4000-8000-000000000001',
        ProviderKind: 'InvalidProvider',
      }),
    /Invalid ProviderKind/,
  );

  // Strict validation of empty required fields, control chars, and impossible calendar dates
  assert.throws(() => NormalizeICalUid('   '), /must not be empty/);
  assert.throws(() => NormalizeICalUid('bad-uid\r\ninjected@morecheese.example'), /control characters/);
  assert.throws(
    () => Orchestrator.ConfirmSchedulingBooking({ ...validReplayInput, Title: '   ' }),
    /Title must be a non-empty string/,
  );
  assert.throws(
    () => Orchestrator.ConfirmSchedulingBooking({ ...validReplayInput, ProviderEventID: '' }),
    /ProviderEventID must be a non-empty string/,
  );
  assert.throws(
    () =>
      Orchestrator.ConfirmSchedulingBooking({
        ...validReplayInput,
        BookingID: '77777777-9999-4000-8000-000000000001',
        CoreMeetingID: '77777777-9999-4000-8000-000000000002',
        CalendarEventLinkID: '77777777-9999-4000-8000-000000000003',
        StartsAtISO: '2026-02-30T15:00:00.000Z',
        EndsAtISO: '2026-02-30T16:00:00.000Z',
      }),
    /Non-existent calendar date/,
  );
});

test('2. Stage 2 (bizapps-tasks.Meeting Canonical Spine) enforces complete identity guards, ambiguous recurring rejection, v7.x FK correlation vs Shared-PK IS-A, retained-link audience reconciliation, and immutability', () => {
  const { Orchestrator, Result } = RunIcfDiscoveryCallFullStackScenario();
  const {
    InitialMaterialize,
    ReplayMaterialize,
    RescheduleMaterialize,
    CommitteeGovernanceMeeting,
    TeamHuddleMeeting,
    AdvisoryIsaMeeting,
  } = Result.Stage2;

  assert.equal(InitialMaterialize.Action, 'Created');
  assert.equal(ReplayMaterialize.Action, 'Replayed');
  assert.equal(ReplayMaterialize.Meeting.ID, InitialMaterialize.Meeting.ID);
  assert.equal(RescheduleMaterialize.Action, 'Rescheduled');
  assert.equal(
    RescheduleMaterialize.Meeting.Name,
    'ICF Q4 Alpine Dairy Standards Discovery Call — Technical Scope',
  );
  assert.equal(RescheduleMaterialize.Meeting.AgendaItems.length, 2);
  assert.equal(RescheduleMaterialize.Meeting.Notes.length, 2);
  assert.equal(RescheduleMaterialize.Meeting.Decisions.length, 3);

  // H3 + M-04 + L-01: v7.x FK correlation, idempotent retry, reassignment rejection, and MJ Core case-insensitive ExtensionEntity validation
  assert.equal(DEFAULT_MEETING_TYPE_REGISTRY['Committee Meeting'].ID, '4E9C34B3-B69F-490B-B5B5-EB24E3BF9541');
  assert.equal(CommitteeGovernanceMeeting.ExtensionEntity, null);
  assert.equal(CommitteeGovernanceMeeting.ExtensionRecord.EntityName, 'Committees: Meeting Governances');
  assert.notEqual(CommitteeGovernanceMeeting.ExtensionRecord.ID, CommitteeGovernanceMeeting.ID);
  assert.equal(CommitteeGovernanceMeeting.ExtensionRecord.MeetingID, CommitteeGovernanceMeeting.ID);

  // Idempotent retry returns same ID; conflicting reassignment throws (M-04)
  const retryGov = Orchestrator.CorrelateMeetingExtension(CommitteeGovernanceMeeting.ID, {
    Kind: 'MeetingGovernance',
    CommitteeID: ICF_MEETINGS_DEMO_ACTORS.StandardsCommitteeID,
    QuorumRequired: 12,
    QuorumMet: true,
    HasExecutiveSession: false,
  });
  assert.equal(retryGov.ID, CommitteeGovernanceMeeting.ExtensionRecord.ID);
  assert.throws(
    () =>
      Orchestrator.CorrelateMeetingExtension(CommitteeGovernanceMeeting.ID, {
        Kind: 'MeetingGovernance',
        CommitteeID: '99999999-9999-4999-8999-000000000001',
        QuorumRequired: 5,
        QuorumMet: false,
        HasExecutiveSession: false,
      }),
    /Refusing to reassign/,
  );

  assert.equal(DEFAULT_MEETING_TYPE_REGISTRY['Team Huddle'].ID, '1E8ADB0A-9F8A-4AA9-BF8C-9F4A2A74EAF6');
  assert.equal(TeamHuddleMeeting.ExtensionEntity, null);
  assert.equal(TeamHuddleMeeting.ExtensionRecord.EntityName, 'MJ_BizApps_Planning: Huddle Sessions');
  assert.notEqual(TeamHuddleMeeting.ExtensionRecord.ID, TeamHuddleMeeting.ID);

  // L-01: MJ Core normalization (null, blank string, case-insensitive match)
  assert.equal(ValidateMeetingTypeExtensionEntity(null).Valid, true);
  assert.equal(ValidateMeetingTypeExtensionEntity('   ').Valid, true);
  assert.equal(ValidateMeetingTypeExtensionEntity('committees: meeting governances').Valid, false);
  assert.equal(ValidateMeetingTypeExtensionEntity('MJ_BizApps_Planning: Huddle Sessions').Valid, false);
  assert.equal(
    ValidateMeetingTypeExtensionEntity('  mj_bizapps_tasks: custom advisory sessions  ').Valid,
    true,
  );

  assert.equal(AdvisoryIsaMeeting.ExtensionRecord.CorrelationMode, 'SharedPkISA');
  assert.equal(AdvisoryIsaMeeting.ExtensionRecord.ID, AdvisoryIsaMeeting.ID);

  // H-04: Complete identity-set validation on isolated orchestrator
  const isolated = new IcfMeetingsE2EOrchestrator();
  const baseInput = {
    SchedulingBookingID: '88888888-1001-4000-8000-000000000001',
    CoreMeetingID: '88888888-1002-4000-8000-000000000001',
    CalendarEventLinkID: '88888888-1003-4000-8000-000000000001',
    ICalUID: 'icf-identity-guard@morecheese.example',
    MeetingType: 'Discovery Call',
    Name: 'ICF Identity Guard Test',
    Visibility: 'Standard',
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:30:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizationIDs: [ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID],
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  };
  const baseMeeting = isolated.MaterializeCanonicalMeeting(baseInput).Meeting;

  // Reject changing ICalUID on existing Booking match (H-04)
  assert.throws(
    () => isolated.MaterializeCanonicalMeeting({ ...baseInput, ICalUID: 'changed-uid@morecheese.example' }),
    /already bound to ICalUID/,
  );
  // Reject changing OrganizerPersonID on existing Booking match (H-04)
  assert.throws(
    () =>
      isolated.MaterializeCanonicalMeeting({
        ...baseInput,
        OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.DanielleOkaforPersonID,
        OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.DanielleOkaforName,
      }),
    /OrganizerPersonID .* does not match/,
  );
  // Reject changing MeetingType on existing meeting (H-04)
  assert.throws(
    () => isolated.MaterializeCanonicalMeeting({ ...baseInput, MeetingType: 'Committee Meeting' }),
    /existing MeetingType 'Discovery Call' cannot be changed/,
  );
  // Reject reusing CalendarEventLinkID on a second distinct meeting (H-04)
  assert.throws(
    () =>
      isolated.MaterializeCanonicalMeeting({
        ...baseInput,
        SchedulingBookingID: '88888888-1001-4000-8000-000000000099',
        CoreMeetingID: '88888888-1002-4000-8000-000000000099',
        ICalUID: 'second-meeting-reusing-link@morecheese.example',
      }),
    /already owned by SchedulingBookingID/,
  );
  // Reject explicit duplicate MeetingID
  assert.throws(
    () =>
      isolated.MaterializeCanonicalMeeting({
        ...baseInput,
        MeetingID: baseMeeting.ID,
        SchedulingBookingID: null,
        CoreMeetingID: null,
        CalendarEventLinkID: null,
        ICalUID: 'completely-different-uid@morecheese.example',
      }),
    /Duplicate MeetingID/,
  );

  // R3-H01: Stage 2 initial materialization rejects contradictory Stage 1 identities!
  const stage1GuardSim = new IcfMeetingsE2EOrchestrator();
  const booked = stage1GuardSim.ConfirmSchedulingBooking({
    BookingID: '77777777-5001-4000-8000-000000000001',
    CoreMeetingID: '77777777-5002-4000-8000-000000000001',
    CalendarEventLinkID: '77777777-5003-4000-8000-000000000001',
    BookingSlug: '/book/stage1-guard',
    Title: 'Stage 1 Guard Call',
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:30:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    JoinURL: 'https://meet.morecheese.example/stage1-guard',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizerEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
    InviteePersonID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    InviteeName: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    InviteeEmail: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerEmail,
    OrganizationID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    OrganizationName: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    ProviderKind: 'MicrosoftGraph',
    ProviderEventID: 'evt-stage1-guard',
    ICalUID: 'stage1-guard-uid@morecheese.example',
    Visibility: 'Standard',
    MeetingType: 'Discovery Call',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  const baseStage2FromBooked = {
    SchedulingBookingID: booked.Booking.ID,
    CoreMeetingID: booked.CoreMeeting.ID,
    CalendarEventLinkID: booked.CalendarEventLink.ID,
    ICalUID: booked.CalendarEventLink.RawICalUID,
    MeetingType: booked.Booking.MeetingType,
    Name: booked.Booking.Title,
    Visibility: booked.Booking.Visibility,
    StartsAtISO: booked.Booking.StartsAtISO,
    EndsAtISO: booked.Booking.EndsAtISO,
    TimeZone: booked.Booking.TimeZone,
    Location: booked.Booking.Location,
    OrganizerPersonID: booked.Booking.OrganizerPersonID,
    OrganizerPersonName: booked.Booking.OrganizerPersonName,
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  };
  assert.throws(
    () => stage1GuardSim.MaterializeCanonicalMeeting({ ...baseStage2FromBooked, ICalUID: 'wrong@morecheese.example' }),
    /Stage 1 identity conflict/,
  );
  assert.throws(
    () => stage1GuardSim.MaterializeCanonicalMeeting({ ...baseStage2FromBooked, MeetingType: 'Committee Meeting' }),
    /Stage 1 identity conflict/,
  );
  assert.throws(
    () =>
      stage1GuardSim.MaterializeCanonicalMeeting({
        ...baseStage2FromBooked,
        OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.PriyaNatarajanPersonID,
      }),
    /Stage 1 identity conflict/,
  );
  assert.equal(stage1GuardSim.GetCanonicalMeetings().length, 0);

  // R4-H01: Incremental enrichment via ICalUID with a conflicting CoreMeetingID MUST be rejected against Stage 1!
  stage1GuardSim.MaterializeCanonicalMeeting({
    SchedulingBookingID: booked.Booking.ID,
    ICalUID: booked.CalendarEventLink.RawICalUID,
    MeetingType: booked.Booking.MeetingType,
    Name: booked.Booking.Title,
    Visibility: booked.Booking.Visibility,
    StartsAtISO: booked.Booking.StartsAtISO,
    EndsAtISO: booked.Booking.EndsAtISO,
    TimeZone: booked.Booking.TimeZone,
    Location: booked.Booking.Location,
    OrganizerPersonID: booked.Booking.OrganizerPersonID,
    OrganizerPersonName: booked.Booking.OrganizerPersonName,
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  assert.throws(
    () =>
      stage1GuardSim.MaterializeCanonicalMeeting({
        CoreMeetingID: '77777777-5099-4000-8000-000000000099',
        ICalUID: booked.CalendarEventLink.RawICalUID,
        MeetingType: booked.Booking.MeetingType,
        Name: booked.Booking.Title,
        Visibility: booked.Booking.Visibility,
        StartsAtISO: booked.Booking.StartsAtISO,
        EndsAtISO: booked.Booking.EndsAtISO,
        TimeZone: booked.Booking.TimeZone,
        Location: booked.Booking.Location,
        OrganizerPersonID: booked.Booking.OrganizerPersonID,
        OrganizerPersonName: booked.Booking.OrganizerPersonName,
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
      }),
    /Stage 1 identity conflict/,
  );

  // R5-H01: After materializing with ICalUID alone, enriching with an unknown bogus CalendarEventLinkID MUST fail!
  const bogusLinkSim = new IcfMeetingsE2EOrchestrator();
  const booked2 = bogusLinkSim.ConfirmSchedulingBooking({
    BookingID: '77777777-5101-4000-8000-000000000001',
    CoreMeetingID: '77777777-5102-4000-8000-000000000001',
    CalendarEventLinkID: '77777777-5103-4000-8000-000000000001',
    BookingSlug: '/book/bogus-link-guard',
    Title: 'Bogus Link Guard Call',
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:30:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    JoinURL: 'https://meet.morecheese.example/bogus-link-guard',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizerEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
    InviteePersonID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    InviteeName: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    InviteeEmail: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerEmail,
    OrganizationID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    OrganizationName: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    ProviderKind: 'MicrosoftGraph',
    ProviderEventID: 'evt-bogus-link-guard',
    ICalUID: 'bogus-link-guard@morecheese.example',
    Visibility: 'Standard',
    MeetingType: 'Discovery Call',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  bogusLinkSim.MaterializeCanonicalMeeting({
    ICalUID: booked2.CalendarEventLink.RawICalUID,
    MeetingType: booked2.Booking.MeetingType,
    Name: booked2.Booking.Title,
    Visibility: booked2.Booking.Visibility,
    StartsAtISO: booked2.Booking.StartsAtISO,
    EndsAtISO: booked2.Booking.EndsAtISO,
    TimeZone: booked2.Booking.TimeZone,
    Location: booked2.Booking.Location,
    OrganizerPersonID: booked2.Booking.OrganizerPersonID,
    OrganizerPersonName: booked2.Booking.OrganizerPersonName,
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  assert.throws(
    () =>
      bogusLinkSim.MaterializeCanonicalMeeting({
        CalendarEventLinkID: '77777777-5199-4000-8000-000000000099',
        ICalUID: booked2.CalendarEventLink.RawICalUID,
        MeetingType: booked2.Booking.MeetingType,
        Name: booked2.Booking.Title,
        Visibility: booked2.Booking.Visibility,
        StartsAtISO: booked2.Booking.StartsAtISO,
        EndsAtISO: booked2.Booking.EndsAtISO,
        TimeZone: booked2.Booking.TimeZone,
        Location: booked2.Booking.Location,
        OrganizerPersonID: booked2.Booking.OrganizerPersonID,
        OrganizerPersonName: booked2.Booking.OrganizerPersonName,
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
      }),
    /Stage 1 identity conflict/,
  );

  // R5-L01: Pre-existing meeting with conflicting stored CoreMeetingID fails merged Stage 1 check upon enrichment!
  const mergedCheckSim = new IcfMeetingsE2EOrchestrator();
  mergedCheckSim.MaterializeCanonicalMeeting({
    CoreMeetingID: '77777777-5299-4000-8000-000000000099',
    ICalUID: 'merged-check-uid@morecheese.example',
    MeetingType: 'Discovery Call',
    Name: 'Pre-Stage1 Meeting',
    Visibility: 'Standard',
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:30:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  const booked3 = mergedCheckSim.ConfirmSchedulingBooking({
    BookingID: '77777777-5201-4000-8000-000000000001',
    CoreMeetingID: '77777777-5202-4000-8000-000000000001',
    CalendarEventLinkID: '77777777-5203-4000-8000-000000000001',
    BookingSlug: '/book/merged-check',
    Title: 'Pre-Stage1 Meeting',
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:30:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    JoinURL: 'https://meet.morecheese.example/merged-check',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizerEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
    InviteePersonID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    InviteeName: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    InviteeEmail: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerEmail,
    OrganizationID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    OrganizationName: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    ProviderKind: 'MicrosoftGraph',
    ProviderEventID: 'evt-merged-check',
    ICalUID: 'merged-check-uid@morecheese.example',
    Visibility: 'Standard',
    MeetingType: 'Discovery Call',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  assert.throws(
    () =>
      mergedCheckSim.MaterializeCanonicalMeeting({
        SchedulingBookingID: booked3.Booking.ID,
        ICalUID: booked3.CalendarEventLink.RawICalUID,
        MeetingType: booked3.Booking.MeetingType,
        Name: booked3.Booking.Title,
        Visibility: booked3.Booking.Visibility,
        StartsAtISO: booked3.Booking.StartsAtISO,
        EndsAtISO: booked3.Booking.EndsAtISO,
        TimeZone: booked3.Booking.TimeZone,
        Location: booked3.Booking.Location,
        OrganizerPersonID: booked3.Booking.OrganizerPersonID,
        OrganizerPersonName: booked3.Booking.OrganizerPersonName,
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
      }),
    /Stage 1 identity conflict/,
  );

  // R3-H03 + R4-H02 + R5-H02: Unchanged 18:00 authoritative delivery advances watermark, null UpdatedAtISO is treated as omitted (cannot reverse Private!), and future meeting still accepts pre-start revocation!
  const watermarkSim = new IcfMeetingsE2EOrchestrator();
  const futureNoTs = {
    ICalUID: 'icf-future-prestart-revoke@morecheese.example',
    MeetingType: 'Discovery Call',
    Name: 'Future Meeting Pre-Start Revocation',
    Visibility: 'Standard',
    StartsAtISO: '2026-10-25T15:00:00.000Z',
    EndsAtISO: '2026-10-25T15:45:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizationIDs: [ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID],
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  };
  watermarkSim.MaterializeCanonicalMeeting(futureNoTs);
  const preStartRevoked = watermarkSim.MaterializeCanonicalMeeting({
    ...futureNoTs,
    Visibility: 'Private',
    AudienceRoleIDs: [],
    UpdatedAtISO: '2026-10-25T12:00:00.000Z',
  }).Meeting;
  assert.equal(preStartRevoked.Visibility, 'Private');
  // R5-H02: null UpdatedAtISO MUST NOT reverse Private back to Standard!
  const afterNullTs = watermarkSim.MaterializeCanonicalMeeting({
    ...futureNoTs,
    Visibility: 'Standard',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    UpdatedAtISO: null,
  }).Meeting;
  assert.equal(afterNullTs.Visibility, 'Private');
  assert.deepEqual(afterNullTs.AudienceRoleIDs, []);
  // Identical authoritative delivery at 18:00 advances watermark -> delayed 17:00 Standard replay is ignored!
  watermarkSim.MaterializeCanonicalMeeting({
    ...futureNoTs,
    Visibility: 'Private',
    AudienceRoleIDs: [],
    UpdatedAtISO: '2026-10-25T18:00:00.000Z',
  });
  const afterDelayedStandard = watermarkSim.MaterializeCanonicalMeeting({
    ...futureNoTs,
    Visibility: 'Standard',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    UpdatedAtISO: '2026-10-25T17:00:00.000Z',
  }).Meeting;
  assert.equal(afterDelayedStandard.Visibility, 'Private');
  assert.deepEqual(afterDelayedStandard.AudienceRoleIDs, []);

  // R6-H02: Even before any explicit watermark exists, null/undefined UpdatedAtISO CANNOT relax Private -> Standard or widen AudienceRoleIDs!
  for (const untimestamped of [null, undefined]) {
    const noWatermarkSim = new IcfMeetingsE2EOrchestrator();
    noWatermarkSim.MaterializeCanonicalMeeting(futureNoTs);
    noWatermarkSim.MaterializeCanonicalMeeting({
      ...futureNoTs,
      Visibility: 'Private',
      AudienceRoleIDs: [],
    });
    const afterUntimestampedRelax = noWatermarkSim.MaterializeCanonicalMeeting({
      ...futureNoTs,
      Visibility: 'Standard',
      AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
      UpdatedAtISO: untimestamped,
    }).Meeting;
    assert.equal(afterUntimestampedRelax.Visibility, 'Private');
    assert.deepEqual(afterUntimestampedRelax.AudienceRoleIDs, []);
  }

  // R6-H01: Ambiguous recurring Stage 1 bookings sharing an ICalUID (100s apart) reject midpoint bogus CalendarEventLinkID!
  const ambigStage1Sim = new IcfMeetingsE2EOrchestrator();
  const ambigUid = 'ambig-stage1-series@morecheese.example';
  ambigStage1Sim.ConfirmSchedulingBooking({
    BookingID: '77777777-5301-4000-8000-000000000001',
    CoreMeetingID: '77777777-5302-4000-8000-000000000001',
    CalendarEventLinkID: '77777777-5303-4000-8000-000000000001',
    BookingSlug: '/book/ambig-1',
    Title: 'Ambiguous Booking 1',
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:15:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    JoinURL: 'https://meet.morecheese.example/ambig-1',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizerEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
    InviteePersonID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    InviteeName: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    InviteeEmail: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerEmail,
    OrganizationID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    OrganizationName: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    ProviderKind: 'MicrosoftGraph',
    ProviderEventID: 'evt-ambig-1',
    ICalUID: ambigUid,
    Visibility: 'Standard',
    MeetingType: 'Discovery Call',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  ambigStage1Sim.ConfirmSchedulingBooking({
    BookingID: '77777777-5311-4000-8000-000000000002',
    CoreMeetingID: '77777777-5312-4000-8000-000000000002',
    CalendarEventLinkID: '77777777-5313-4000-8000-000000000002',
    BookingSlug: '/book/ambig-2',
    Title: 'Ambiguous Booking 2',
    StartsAtISO: '2026-10-18T10:01:40.000Z',
    EndsAtISO: '2026-10-18T10:16:40.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    JoinURL: 'https://meet.morecheese.example/ambig-2',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    OrganizerEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
    InviteePersonID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    InviteeName: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    InviteeEmail: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerEmail,
    OrganizationID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    OrganizationName: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    ProviderKind: 'MicrosoftGraph',
    ProviderEventID: 'evt-ambig-2',
    ICalUID: ambigUid,
    Visibility: 'Standard',
    MeetingType: 'Discovery Call',
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  });
  assert.throws(
    () =>
      ambigStage1Sim.MaterializeCanonicalMeeting({
        CalendarEventLinkID: '77777777-5399-4000-8000-000000000099',
        ICalUID: ambigUid,
        MeetingType: 'Discovery Call',
        Name: 'Midpoint Bogus Link',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-18T10:00:50.000Z',
        EndsAtISO: '2026-10-18T10:15:50.000Z',
        TimeZone: 'UTC',
        Location: 'Virtual',
        OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
        OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
        IsRecurringOccurrence: true,
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
      }),
    /Stage 1 identity conflict: ambiguous recurring bookings/,
  );

  // R3-H03: Stale out-of-order replay MUST NOT reverse newer privacy/audience restrictions!
  const staleSim = new IcfMeetingsE2EOrchestrator();
  const staleBase = {
    SchedulingBookingID: '77777777-6001-4000-8000-000000000001',
    ICalUID: 'icf-stale-replay-guard@morecheese.example',
    MeetingType: 'Discovery Call',
    Name: 'Stale Replay Guard Test',
    Visibility: 'Standard',
    StartsAtISO: '2026-10-18T15:00:00.000Z',
    EndsAtISO: '2026-10-18T15:45:00.000Z',
    TimeZone: 'UTC',
    Location: 'Virtual',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    UpdatedAtISO: '2026-10-18T15:00:00.000Z',
    OrganizationIDs: [ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID],
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  };
  staleSim.MaterializeCanonicalMeeting(staleBase);
  staleSim.MaterializeCanonicalMeeting({
    ...staleBase,
    Visibility: 'Private',
    AudienceRoleIDs: [ICF_ROLE_IDS.ExecutiveOfficer],
    UpdatedAtISO: '2026-10-18T18:00:00.000Z',
  });
  const afterStaleReplay = staleSim.MaterializeCanonicalMeeting(staleBase).Meeting;
  assert.equal(afterStaleReplay.Visibility, 'Private');
  assert.deepEqual(afterStaleReplay.AudienceRoleIDs, [ICF_ROLE_IDS.ExecutiveOfficer]);
  assert.equal(
    staleSim.EvaluatePartyMeetingsDigest({
      DigestTypeKey: 'common.organization.profile',
      TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
      TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
      BuildUser: {
        UserID: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownUserID,
        DisplayName: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownName,
        RoleIDs: [ICF_ROLE_IDS.StaffMember],
      },
      ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    }).Citations.length,
    0,
  );

  // H-05: Ambiguous recurring occurrence correlation (two occurrences 100s apart, incoming at midpoint!)
  const recurSim = new IcfMeetingsE2EOrchestrator();
  const baseRecur = {
    ICalUID: 'icf-ambiguous-series@morecheese.example',
    MeetingType: 'Team Huddle',
    Name: 'Ambiguous Series Test',
    Visibility: 'Standard',
    TimeZone: 'UTC',
    Location: 'Virtual',
    OrganizerPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    OrganizerPersonName: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    IsRecurringOccurrence: true,
    AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
  };
  recurSim.MaterializeCanonicalMeeting({
    ...baseRecur,
    StartsAtISO: '2026-10-18T10:00:00.000Z',
    EndsAtISO: '2026-10-18T10:15:00.000Z',
  });
  recurSim.MaterializeCanonicalMeeting({
    ...baseRecur,
    StartsAtISO: '2026-10-18T10:01:40.000Z',
    EndsAtISO: '2026-10-18T10:16:40.000Z',
  });
  assert.throws(
    () =>
      recurSim.MaterializeCanonicalMeeting({
        ...baseRecur,
        StartsAtISO: '2026-10-18T10:00:50.000Z',
        EndsAtISO: '2026-10-18T10:15:50.000Z',
      }),
    /Ambiguous ICalUID correlation/,
  );

  // M-03: Audience replacement propagates to retained links even when OrganizationIDs is omitted!
  const { OrganizationIDs: _omitOrgs, ...withoutOrgs } = baseInput;
  isolated.MaterializeCanonicalMeeting({
    ...withoutOrgs,
    UpdatedAtISO: '2026-10-18T11:00:00.000Z',
    AudienceRoleIDs: [ICF_ROLE_IDS.ExecutiveOfficer],
  });
  const execDigest = isolated.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: {
      UserID: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownUserID,
      DisplayName: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownName,
      RoleIDs: [ICF_ROLE_IDS.ExecutiveOfficer],
    },
    ReaderRoleID: ICF_ROLE_IDS.ExecutiveOfficer,
  });
  assert.equal(execDigest.Citations.length, 1);

  // M-02: Non-schedule update (status/audience) advances observation timestamp so earlier cutoffs exclude it!
  const historicalDigest = isolated.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: {
      UserID: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownUserID,
      DisplayName: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownName,
      RoleIDs: [ICF_ROLE_IDS.ExecutiveOfficer],
    },
    ReaderRoleID: ICF_ROLE_IDS.ExecutiveOfficer,
    AsOfAtISO: '2026-10-18T10:30:00.000Z',
  });
  assert.equal(historicalDigest.Citations.length, 0);

  // L1 & L2: Deep-cloned snapshots and unique repeated note IDs
  const noteA = isolated.AddMeetingNote(baseMeeting.ID, {
    AuthorPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    Title: 'Repeated Note',
    Body: 'Same body',
    Scope: 'Shared',
    PublishedAtISO: '2026-10-18T11:15:00.000Z',
  });
  const noteB = isolated.AddMeetingNote(baseMeeting.ID, {
    AuthorPersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    Title: 'Repeated Note',
    Body: 'Same body',
    Scope: 'Shared',
    PublishedAtISO: '2026-10-18T11:15:00.000Z',
  });
  assert.notEqual(noteA.ID, noteB.ID);
  const snap = isolated.GetCanonicalMeetings();
  snap[0].Notes[0].Body = 'TAMPERED';
  assert.equal(isolated.GetCanonicalMeetings()[0].Notes[0].Body, 'Same body');
});

test('3. Stage 3 (BizAppsTasksMeetingFollowUpWriter contract) enforces exact SHA-256 fingerprint, TaskLink provenance, Private widening refusal vs omitted clamp, and atomic batch validation', () => {
  const { Orchestrator, Result } = RunIcfDiscoveryCallFullStackScenario();
  const {
    DiscoveryFollowUps,
    ReplayFollowUps,
    PrivateClampedFollowUps,
    PrivateWideningRefusedFollowUps,
  } = Result.Stage3;

  const goldenFp1 = independentSha256('source:mj-meet-ai-item-001');
  const goldenFp2 = independentSha256('source:mj-meet-ai-item-002');
  const goldenTitleFallback = independentSha256('title:send thermal rubric');
  assert.equal(ComputeMeetingFollowUpFingerprint('mj-meet-ai-item-001', 'Any Title'), goldenFp1);
  assert.equal(ComputeMeetingFollowUpFingerprint(null, 'Send Thermal Rubric'), goldenTitleFallback);

  assert.equal(DiscoveryFollowUps.CreatedTasks.length, 2);
  assert.deepEqual(DiscoveryFollowUps.SkippedUnapprovedTitles, [
    'Unapproved AI suggestion — must not materialize',
  ]);
  assert.equal(DiscoveryFollowUps.CreatedTasks[0].Fingerprint, goldenFp1);
  assert.equal(DiscoveryFollowUps.CreatedTasks[1].Fingerprint, goldenFp2);

  for (const task of DiscoveryFollowUps.CreatedTasks) {
    assert.equal(ExtractFollowUpKeyMarker(task.Description), null);
    const meetingLink = Orchestrator.GetTaskLinks().find(
      (l) =>
        l.TaskID === task.ID &&
        l.LinkRole === 'SourceMeeting' &&
        l.TargetEntityName === MEETING_SPINE_ENTITIES.TasksMeetings,
    );
    assert.ok(meetingLink);
    assert.equal(meetingLink.Description, FormatFollowUpTaskLinkDescription(task.Fingerprint));
  }

  assert.equal(ReplayFollowUps.CreatedTasks.length, 0);
  assert.equal(ReplayFollowUps.CreatedLinks.length, 0);
  assert.deepEqual(ReplayFollowUps.AlreadyLinkedFingerprints, [goldenFp1, goldenFp2]);

  assert.equal(PrivateClampedFollowUps.CreatedTasks.length, 1);
  assert.equal(PrivateClampedFollowUps.ClampedPrivateCount, 1);
  assert.equal(PrivateClampedFollowUps.CreatedTasks[0].Visibility, 'Private');
  assert.equal(PrivateClampedFollowUps.CreatedTasks[0].Priority, 'Critical');

  assert.equal(PrivateWideningRefusedFollowUps.CreatedTasks.length, 0);
  assert.equal(PrivateWideningRefusedFollowUps.FailedOutcomes.length, 1);
  assert.match(
    PrivateWideningRefusedFollowUps.FailedOutcomes[0].ErrorMessage,
    /Refusing to create non-Private \(Organization\) follow-up task from a Private meeting/,
  );

  // M-05: Multi-item atomic batch validation — malformed Description on item #2 leaves item #1 uncommitted!
  const beforeTasks = Orchestrator.GetFollowUpTasks();
  const beforeLinks = Orchestrator.GetTaskLinks();
  assert.throws(
    () =>
      Orchestrator.WriteFollowUpActionItems(Result.Stage2.RescheduleMaterialize.Meeting.ID, [
        {
          SourceItemKey: 'atomic-batch-item-1',
          Title: 'Valid Item 1 Should Roll Back',
          Description: 'Valid description',
          AssigneePersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
          DueAtISO: '2026-10-30T17:00:00.000Z',
          ApprovalStatus: 'Approved',
        },
        {
          SourceItemKey: 'atomic-batch-item-2',
          Title: 'Invalid Description Type Item 2',
          Description: 12345,
          AssigneePersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
          DueAtISO: '2026-10-30T17:00:00.000Z',
          ApprovalStatus: 'Approved',
        },
      ]),
    /Description must be a string/,
  );
  // R3-M04: Sparse arrays and invalid Priority values are rejected upfront without partial writes!
  const sparseBatch = [
    {
      SourceItemKey: 'sparse-item-1',
      Title: 'Valid Item 1 Should Not Persist',
      AssigneePersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
      DueAtISO: '2026-10-30T17:00:00.000Z',
      ApprovalStatus: 'Approved',
    },
  ];
  sparseBatch.length = 2;
  assert.throws(
    () =>
      Orchestrator.WriteFollowUpActionItems(
        Result.Stage2.RescheduleMaterialize.Meeting.ID,
        sparseBatch,
      ),
    /must be a non-null object/,
  );
  assert.throws(
    () =>
      Orchestrator.WriteFollowUpActionItems(Result.Stage2.RescheduleMaterialize.Meeting.ID, [
        {
          SourceItemKey: 'bad-priority',
          Title: 'Numeric Priority',
          Priority: 99,
          AssigneePersonID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
          DueAtISO: '2026-10-30T17:00:00.000Z',
          ApprovalStatus: 'Approved',
        },
      ]),
    /Invalid items\[0\]\.Priority/,
  );
  assert.deepEqual(Orchestrator.GetFollowUpTasks(), beforeTasks);
  assert.deepEqual(Orchestrator.GetTaskLinks(), beforeLinks);
});

test('4. Stage 4 (ICalUID-deduped bizapps-common.Activity CRM timeline) enforces provider-event precedence, surrogate-safe ~sha256 keying, 3-mailbox deduplication, and recurring separation', () => {
  const { Orchestrator, Result } = RunIcfDiscoveryCallFullStackScenario();
  const {
    Mailbox1Projection,
    Mailbox2Projection,
    Mailbox3Projection,
    LongUidMailbox1Projection,
    LongUidMailbox2Projection,
    DistinctLongUidProjection,
    RecurringWeek1Projection,
    RecurringWeek2Projection,
  } = Result.Stage4;

  assert.equal(Mailbox1Projection.Action, 'Created');
  assert.equal(Mailbox2Projection.Action, 'Deduplicated');
  assert.equal(Mailbox3Projection.Action, 'Deduplicated');
  assert.equal(Mailbox3Projection.Activity.ID, Mailbox1Projection.Activity.ID);
  assert.equal(Mailbox3Projection.TotalActivitiesForKey, 1);
  assert.equal(Mailbox3Projection.Activity.MailboxProvenance.length, 3);

  const longKey = LongUidMailbox1Projection.Activity.ICalUID;
  assert.equal(longKey.length, MAX_ICAL_UID_STORAGE_LENGTH);
  assert.match(longKey, /~sha256:[0-9a-f]{64}$/);
  assert.equal(LongUidMailbox2Projection.Action, 'Deduplicated');
  assert.equal(LongUidMailbox2Projection.Activity.ID, LongUidMailbox1Projection.Activity.ID);
  assert.notEqual(DistinctLongUidProjection.Activity.ID, LongUidMailbox1Projection.Activity.ID);

  // Surrogate-pair boundary safety
  const emojiBoundaryUid = `${'a'.repeat(182)}\u{1F9C0}${'z'.repeat(90)}@MoreCheese.Example`;
  const emojiNorm = NormalizeICalUid(emojiBoundaryUid);
  const headPart = emojiNorm.CanonicalKey.split(HASHED_ICAL_UID_MARKER)[0];
  const lastCodeUnit = headPart.charCodeAt(headPart.length - 1);
  assert.equal(lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff, false);

  // Recurring series separation
  assert.equal(RecurringWeek1Projection.Action, 'Created');
  assert.equal(RecurringWeek2Projection.Action, 'Created');
  assert.notEqual(RecurringWeek1Projection.Activity.ID, RecurringWeek2Projection.Activity.ID);

  // M-07: Rescheduled recurring event keeping its ProviderEventID deduplicates via exact provider-event precedence!
  const movedWeek1 = Orchestrator.ProjectMailboxCalendarToActivity({
    MailboxOwnerUserID: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranUserID,
    MailboxEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
    ProviderKind: 'MicrosoftGraph',
    ProviderEventID: 'AAMkAD-SERIES-W1',
    RawICalUID: RecurringWeek1Projection.Activity.NormalizedICalUID,
    ExternalThreadID: RecurringWeek1Projection.Activity.ExternalThreadID,
    CanonicalMeetingID: RecurringWeek1Projection.Activity.CanonicalMeetingID,
    Subject: 'ICF Standards Weekly Standup — Week 1 (Rescheduled +2h)',
    OccurredAtISO: '2026-10-12T17:00:00.000Z',
    ParticipantPersonIDs: [ICF_MEETINGS_DEMO_ACTORS.DanielleOkaforPersonID],
    OrganizationIDs: [ICF_MEETINGS_DEMO_ACTORS.FederationCompanyID],
  });
  assert.equal(movedWeek1.Action, 'Deduplicated');
  assert.equal(movedWeek1.Activity.ID, RecurringWeek1Projection.Activity.ID);
  assert.equal(movedWeek1.Activity.StartedAtISO, '2026-10-12T17:00:00.000Z');

  // M-07: Unknown CanonicalMeetingID is rejected
  assert.throws(
    () =>
      Orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranUserID,
        MailboxEmail: ICF_MEETINGS_DEMO_ACTORS.DesmondOyelaranEmail,
        ProviderKind: 'MicrosoftGraph',
        ProviderEventID: 'evt-missing-meeting',
        RawICalUID: 'missing-meeting-uid@morecheese.example',
        CanonicalMeetingID: '99999999-9999-4999-8999-000000000999',
        Subject: 'Missing Meeting',
        OccurredAtISO: '2026-10-19T16:00:00.000Z',
        ParticipantPersonIDs: [],
        OrganizationIDs: [],
      }),
    /not found/,
  );
});

test('5. Stage 5 (tasks.party.meetings 7-entity Record Digest) enforces full 7-entity FLS projection, People.DisplayName redaction, Draft/Private/Scope zero-leakage, and temporal cutoffs', () => {
  const { Orchestrator, Result } = RunIcfDiscoveryCallFullStackScenario();
  const {
    OrganizationDigest,
    PersonDigest,
    FlsRestrictedDigest,
    AudienceIsolatedDigest,
  } = Result.Stage5;

  const discoveryMeetingId = Result.Stage2.RescheduleMaterialize.Meeting.ID;
  const executiveBuilder = {
    UserID: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownUserID,
    DisplayName: ICF_MEETINGS_DEMO_ACTORS.MargueriteAshdownName,
    RoleIDs: [ICF_ROLE_IDS.StaffMember, ICF_ROLE_IDS.ExecutiveOfficer],
  };

  for (const digest of [OrganizationDigest, PersonDigest]) {
    assert.equal(digest.Authorized, true);
    assert.deepEqual(digest.EffectiveRoleIDs, [ICF_ROLE_IDS.StaffMember]);
    assert.equal(digest.Citations.length, 1);
    const cit = digest.Citations[0];
    assert.equal(cit.EvidenceID, `tasks.party.meetings:${discoveryMeetingId}`);
    assert.equal(cit.EvidenceLocator, `${MEETING_SPINE_ENTITIES.TasksMeetings}:${discoveryMeetingId}`);
    assert.equal(cit.Metadata.SharedNoteCount, 1);
    assert.equal(cit.Metadata.DecisionCount, 1);
    assert.equal(cit.Metadata.FollowUpTaskCount, 2);
    assert.equal(
      cit.ContentFingerprint,
      independentSha256(`${cit.EvidenceLocator}\n${cit.ExcerptText}\n${cit.SourceDateISO ?? ''}`),
    );

    const serialized = JSON.stringify(digest);
    for (const forbidden of [
      'CONFIDENTIAL-PRIVATE-NOTE',
      '14% below list',
      'PROPOSED-UNCONFIRMED-DECISION',
      'fee waiver into FY2028',
      'PRIVATE-CONFIRMED-DECISION',
      'reserve concession authority',
      'PRIVATE-MEETING-EXECUTIVE-ESCALATION',
      'PRIVATE-MEETING-BODY-SECRET',
      'PRIVATE-TASK-SECRET',
      'DRAFT-MEETING-UNRELEASED',
      'Preliminary Pricing Brainstorm',
      'EXEC-ROLE-ONLY-MEETING',
      'Board Sponsorship Concession Review',
      'PERSONAL-GRANT-ONLY-MEETING',
      'CEO 1:1 Mentor Check-In',
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false,
        `Serialized digest '${digest.DigestTypeKey}' leaked '${forbidden}'`,
      );
    }
  }

  // Canonical field FLS redaction across Meetings, Meeting Notes, Meeting Decisions
  assert.equal(FlsRestrictedDigest.Citations[0].Title, 'Untitled Meeting');
  assert.equal(FlsRestrictedDigest.Citations[0].SourceDateISO, null);
  const flsSerialized = JSON.stringify(FlsRestrictedDigest);
  for (const deniedValue of [
    'Technical Scope',
    'MJ Meet Virtual Room',
    '2026-10-19',
    'anonymized alpine vat pasteurization logs',
    'dual-sensor copper vat verification rubric',
  ]) {
    assert.equal(flsSerialized.includes(deniedValue), false, `FLS leaked '${deniedValue}'`);
  }

  // H-02: Relationship entity FIELD-LEVEL denials (Meeting Links.RecordID, Meeting Attendees.PersonID, Task Links.TaskID)
  const linkFieldDenied = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: { [MEETING_SPINE_ENTITIES.MeetingLinks]: ['RecordID'] },
  });
  assert.equal(linkFieldDenied.Citations.length, 0);

  const personBothRelFieldsDenied = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.person.professional',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: {
      [MEETING_SPINE_ENTITIES.MeetingLinks]: ['MeetingID'],
      [MEETING_SPINE_ENTITIES.MeetingAttendees]: ['PersonID'],
    },
  });
  assert.equal(personBothRelFieldsDenied.Citations.length, 0);

  const taskLinkFieldDenied = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: { [MEETING_SPINE_ENTITIES.TaskLinks]: ['TaskID'] },
  });
  assert.equal(taskLinkFieldDenied.Citations.length, 1);
  assert.equal(taskLinkFieldDenied.Citations[0].Metadata.FollowUpTaskCount, 0);

  // H-03: Canonical target-name FLS redaction for BOTH Organizations.Name AND People.DisplayName!
  const orgNameDenied = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: { [MEETING_SPINE_ENTITIES.CommonOrganizations]: ['Name'] },
  });
  assert.equal(orgNameDenied.TargetLabel, '[Redacted]');
  assert.equal(orgNameDenied.Markdown.includes('# common.organization.profile — [Redacted]'), true);

  const personDisplayNameDenied = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.person.professional',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: { [MEETING_SPINE_ENTITIES.CommonPeople]: ['DisplayName'] },
  });
  assert.equal(personDisplayNameDenied.TargetLabel, '[Redacted]');
  assert.equal(personDisplayNameDenied.Markdown.includes('# common.person.professional — [Redacted]'), true);

  // R3-H04: Equivalent normalized FLS entity keys UNION denials in BOTH insertion orders!
  const personUnionOrder1 = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.person.professional',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: {
      [MEETING_SPINE_ENTITIES.CommonPeople]: ['DisplayName'],
      [`  ${MEETING_SPINE_ENTITIES.CommonPeople.toLowerCase()}  `]: ['FirstName'],
    },
  });
  const personUnionOrder2 = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.person.professional',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerPersonID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.LukasBrennerName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: {
      [`  ${MEETING_SPINE_ENTITIES.CommonPeople.toLowerCase()}  `]: ['FirstName'],
      [MEETING_SPINE_ENTITIES.CommonPeople]: ['DisplayName'],
    },
  });
  assert.equal(personUnionOrder1.TargetLabel, '[Redacted]');
  assert.equal(personUnionOrder2.TargetLabel, '[Redacted]');

  // R3-M01: Denying Task Links.EntityID suppresses follow-up join cleanly
  const taskLinkEntityDenied = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.organization.profile',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    DeniedFieldsByEntity: { [MEETING_SPINE_ENTITIES.TaskLinks]: ['EntityID'] },
  });
  assert.equal(taskLinkEntityDenied.Citations[0].Metadata.FollowUpTaskCount, 0);

  // R3-M08: Person digest includes authorized direct organizer involvement (Marcus Chen)
  const organizerDigest = Orchestrator.EvaluatePartyMeetingsDigest({
    DigestTypeKey: 'common.person.professional',
    TargetRecordID: ICF_MEETINGS_DEMO_ACTORS.MarcusChenPersonID,
    TargetLabel: ICF_MEETINGS_DEMO_ACTORS.MarcusChenName,
    BuildUser: executiveBuilder,
    ReaderRoleID: ICF_ROLE_IDS.StaffMember,
  });
  assert.ok(organizerDigest.Citations.some((c) => c.SourceRecordID === discoveryMeetingId));

  // Unauthorized digest redacts TargetRecordID and TargetLabel completely
  assert.equal(AudienceIsolatedDigest.Authorized, false);
  assert.equal(AudienceIsolatedDigest.TargetRecordID, '[Redacted]');
  assert.equal(AudienceIsolatedDigest.TargetLabel, '[Redacted]');
  assert.equal(JSON.stringify(AudienceIsolatedDigest).includes(ICF_MEETINGS_DEMO_ACTORS.AlpineVatOrgName), false);
});

test('6. Packaged npm tarball ships dist/icf-meetings-e2e.{js,d.ts}, executes standalone, and OPSEC scan covers all permanent files + post-changeset-consumption trees', () => {
  // H-01 + M-10 + R3-L02: Assert ALL 8 permanent files exist individually + dynamically scan pending changesets
  const scanStats = runStructuralOpsecScan(REPO_ROOT, { requireAllPermanent: true });
  assert.equal(scanStats.permanentCount, 8);

  // H-01 regression test: post-changeset-consumption tree (0 pending changeset .md files) MUST pass cleanly!
  const postReleaseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-post-release-'));
  try {
    fs.mkdirSync(path.join(postReleaseTmp, '.changeset'), { recursive: true });
    fs.writeFileSync(path.join(postReleaseTmp, '.changeset', 'README.md'), '# Changesets\n');
    fs.mkdirSync(path.join(postReleaseTmp, 'packages', 'Server', 'src'), { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, 'packages', 'Server', 'src', 'icf-meetings-e2e.ts'),
      path.join(postReleaseTmp, 'packages', 'Server', 'src', 'icf-meetings-e2e.ts'),
    );
    const postReleaseScanned = runStructuralOpsecScan(postReleaseTmp, {
      requireAllPermanent: false,
    });
    assert.equal(postReleaseScanned.permanentCount, 1);
    assert.equal(postReleaseScanned.changesetCount, 0);
  } finally {
    fs.rmSync(postReleaseTmp, { recursive: true, force: true });
  }

  // Tarball packaging check outside git checkout
  const serverPkgDir = path.join(REPO_ROOT, 'packages', 'Server');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-meetings-tarball-'));
  try {
    const packStdout = execFileSync('npm', ['pack', '--pack-destination', tmpRoot], {
      cwd: serverPkgDir,
      encoding: 'utf8',
    }).trim();
    const tgzName = packStdout.split('\n').pop().trim();
    const tgzPath = path.join(tmpRoot, tgzName);
    assert.ok(fs.existsSync(tgzPath), `Expected packed tarball at ${tgzPath}`);

    const installedPkgDir = path.join(
      tmpRoot,
      'host-app',
      'node_modules',
      '@mj-biz-apps',
      'more-cheese-server',
    );
    fs.mkdirSync(installedPkgDir, { recursive: true });
    execFileSync('tar', ['-xzf', tgzPath, '--strip-components=1', '-C', installedPkgDir]);

    for (const rel of ['dist/icf-meetings-e2e.js', 'dist/icf-meetings-e2e.d.ts']) {
      assert.ok(
        fs.existsSync(path.join(installedPkgDir, rel)),
        `Tarball missing required packaged file '${rel}'`,
      );
    }

    const modUrl = pathToFileURL(path.join(installedPkgDir, 'dist', 'icf-meetings-e2e.js')).href;
    const out = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { RunIcfDiscoveryCallFullStackScenario } from ${JSON.stringify(modUrl)}; const { Result } = RunIcfDiscoveryCallFullStackScenario(); console.log(JSON.stringify({ s1: Result.Stage1.InitialBooking.Action, s2: Result.Stage2.RescheduleMaterialize.Action, s3: Result.Stage3.DiscoveryFollowUps.CreatedTasks.length, s4: Result.Stage4.Mailbox3Projection.TotalActivitiesForKey, s5: Result.Stage5.OrganizationDigest.Citations.length }));`,
      ],
      { cwd: tmpRoot, encoding: 'utf8' },
    );
    assert.deepEqual(JSON.parse(out.trim()), {
      s1: 'Created',
      s2: 'Rescheduled',
      s3: 2,
      s4: 1,
      s5: 1,
    });
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('7. Cross-repo live compiled sibling parity against BizApps Common, Tasks, Committees, and Planning (when sibling checkouts exist)', (t) => {
  const siblingRoot = process.env.MORE_CHEESE_BIZAPPS_ROOT || path.resolve(REPO_ROOT, '..');
  const paths = {
    commonExternalKey: path.join(
      siblingRoot,
      'bizapps-common',
      'packages',
      'ActivitySync',
      'dist',
      'external-key.js',
    ),
    tasksICalUid: path.join(
      siblingRoot,
      'bizapps-tasks',
      'packages',
      'EntitiesServer',
      'dist',
      'calendar',
      'ical-uid.js',
    ),
    tasksFollowUpWriter: path.join(
      siblingRoot,
      'bizapps-tasks',
      'packages',
      'Core',
      'dist',
      'meetings',
      'BizAppsTasksMeetingFollowUpTaskWriter.js',
    ),
    tasksDigestProviders: path.join(
      siblingRoot,
      'bizapps-tasks',
      'packages',
      'Server',
      'dist',
      'custom',
      'record-digest-providers.js',
    ),
    committeesMeetingTypes: path.join(
      siblingRoot,
      'bizapps-committees',
      'metadata',
      'meeting-types',
      '.meeting-types.json',
    ),
    planningMeetingTypes: path.join(
      siblingRoot,
      'bizapps-planning',
      'metadata',
      'meeting-types',
      '.meeting-types.json',
    ),
  };

  if (!Object.values(paths).every((p) => fs.existsSync(p))) {
    t.skip('Sibling compiled BizApps Common/Tasks/Committees/Planning artifacts not present in this checkout');
    return;
  }

  const committeeTypes = JSON.parse(fs.readFileSync(paths.committeesMeetingTypes, 'utf8'));
  const planningTypes = JSON.parse(fs.readFileSync(paths.planningMeetingTypes, 'utf8'));
  const committeeType = committeeTypes.find((r) => r.fields?.Name === 'Committee Meeting');
  const huddleType = planningTypes.find((r) => r.fields?.Name === 'Team Huddle');
  assert.ok(committeeType, 'Missing Committee Meeting in bizapps-committees metadata');
  assert.ok(huddleType, 'Missing Team Huddle in bizapps-planning metadata');
  assert.equal(committeeType.primaryKey.ID, DEFAULT_MEETING_TYPE_REGISTRY['Committee Meeting'].ID);
  assert.equal(committeeType.fields.ExtensionEntity ?? null, null);
  assert.equal(huddleType.primaryKey.ID, DEFAULT_MEETING_TYPE_REGISTRY['Team Huddle'].ID);
  assert.equal(huddleType.fields.ExtensionEntity ?? null, null);

  const localModUrl = pathToFileURL(path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'icf-meetings-e2e.js')).href;
  const harnessCode = `
    import assert from 'node:assert/strict';
    const local = await import(${JSON.stringify(localModUrl)});
    const commonExt = await import(${JSON.stringify(pathToFileURL(paths.commonExternalKey).href)});
    const tasksUid = await import(${JSON.stringify(pathToFileURL(paths.tasksICalUid).href)});
    const tasksFollowUp = await import(${JSON.stringify(pathToFileURL(paths.tasksFollowUpWriter).href)});
    const tasksDigests = await import(${JSON.stringify(pathToFileURL(paths.tasksDigestProviders).href)});

    // 1. Byte-for-byte ICalUID parity across short, mixed-case, >255-char, and emoji-boundary inputs
    const samples = [
      '  ICF-Q4-Alpine-Standards-Discovery-2026@MoreCheese.Example  ',
      'icf-congress-2027-series-' + 'alpine-dairy-standards-'.repeat(12) + 'SESSION-ALPHA@MoreCheese.Example',
      'a'.repeat(182) + '\\u{1F9C0}' + 'z'.repeat(90) + '@MoreCheese.Example',
    ];
    for (const s of samples) {
      const a = local.NormalizeICalUid(s).CanonicalKey;
      const b = commonExt.ICalUIDKey(s);
      const c = tasksUid.NormalizeMeetingICalUID(s);
      assert.equal(a, b, 'Local vs Common ICalUIDKey mismatch');
      assert.equal(a, c, 'Local vs Tasks NormalizeMeetingICalUID mismatch');
    }

    // 2. Byte-for-byte SHA-256 follow-up fingerprint parity
    assert.equal(
      local.ComputeMeetingFollowUpFingerprint('mj-meet-ai-item-001', 'Deliver Spec'),
      tasksFollowUp.ComputeMeetingFollowUpFingerprint('mj-meet-ai-item-001', 'Deliver Spec'),
    );
    assert.equal(
      local.ComputeMeetingFollowUpFingerprint(null, 'Deliver Spec'),
      tasksFollowUp.ComputeMeetingFollowUpFingerprint(null, 'Deliver Spec'),
    );

    // 3. Live tasks.party.meetings provider registration, validation & fail-closed Collect
    const providers = tasksDigests.CreateTasksRecordDigestProviders();
    const meetingsProvider = providers.find((p) => p.ProviderKey === 'tasks.party.meetings');
    assert.ok(meetingsProvider, 'Missing live tasks.party.meetings provider');
    const val = meetingsProvider.ValidateConfiguration({
      SourceKey: 'tasks.party.meetings',
      OwnerApp: 'BizApps Tasks',
      Kind: 'Plugin',
      ProviderKey: 'tasks.party.meetings',
      TrustTier: 'High',
      Enabled: true,
      ConfigurationJSON: '{}',
    });
    assert.equal(val.Valid, true, val.Errors.join('; '));
    const badCollect = await meetingsProvider.Collect({
      DigestType: { ID: '15E94300-9094-4DAF-9A46-7EA3B260782C', TypeKey: 'common.organization.profile', Name: 'Org', Purpose: 'Test', OwnerApp: 'BizApps Common' },
      Source: { SourceKey: 'tasks.party.meetings', OwnerApp: 'BizApps Tasks', Kind: 'Plugin', ProviderKey: 'tasks.party.meetings', TrustTier: 'High', Enabled: true, MaxRecords: 10, MaxDepth: 1 },
      TargetEntityID: 'A2F1C901-0001-4000-8000-000000000002',
      TargetEntityName: 'MJ_BizApps_Common: Organizations',
      TargetRecordID: 'not-a-uuid',
      TargetRecordFields: {},
      BuildUser: { ID: 'C5045DB1-5FA7-5B3F-820E-2F9A9355643B', Name: 'Marguerite Ashdown', Type: 'User', IsActive: true, UserRoles: [] },
      ReaderRoleID: '11111111-1111-4111-8111-000000000101',
      Provider: { Entities: [], EntityByName: () => undefined, EntityByID: () => undefined },
      Limits: { MaxCostUSD: 0.4, MaxDurationSeconds: 45, MaxDepth: 2, MaxRecords: 20, IdentityMatchThreshold: 0.85 },
      RemainingCostUSD: 0.4,
      RemainingRecords: 20,
      DeadlineEpochMs: Date.now() + 30000,
      Profile: { Purpose: 'Test', ReaderRoleID: '11111111-1111-4111-8111-000000000101' },
      AllowedFields: [],
    });
    assert.equal(badCollect.Evidence.length, 0);
    console.log('LIVE_MEETINGS_SIBLING_PARITY_OK');
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', harnessCode], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.match(out, /LIVE_MEETINGS_SIBLING_PARITY_OK/);
});
