export declare const DEFAULT_PRESENTER_EMAIL: string;
export declare const DEFAULT_SHARED_MEMBER_INBOX_EMAIL: string;
export declare const DEFAULT_BASE_TIMESTAMP_ISO: string;
export declare const DEFAULT_LOOM_SEED: number;
export declare const BASELINE_INBOX_CYCLE: string;

export interface CoreLocalJsonAttachment {
    ID: string;
    FileName: string;
    ContentType: string;
    SizeBytes: number;
    ContentBase64?: string;
}

export interface CoreLocalJsonMessage {
    ID: string;
    ThreadID: string;
    Folder: string;
    Direction: 'Inbound' | 'Outbound';
    From: string;
    FromName?: string;
    To: string;
    ToRecipients: string[];
    CCRecipients: string[];
    BCCRecipients: string[];
    Subject: string;
    Body: string;
    HTMLBody?: string;
    Attachments?: CoreLocalJsonAttachment[];
    IsRead: boolean;
    IsArchived?: boolean;
    IsStarred?: boolean;
    SnoozedUntil?: string | null;
    InternetMessageID?: string;
    CreatedAt: string;
    ReceivedAt?: string;
    SentAt?: string;
}

export interface CoreLocalJsonEventAttendee {
    Email: string;
    Name?: string;
    Required: boolean;
    Response: 'None' | 'Accepted' | 'Tentative' | 'Declined';
    ResponseComment?: string;
}

export interface CoreLocalJsonEvent {
    ID: string;
    SeriesID: string | null;
    ICalUID: string;
    Subject: string;
    Body: string;
    StartTime: string;
    EndTime: string;
    TimeZone: string;
    IsAllDay: boolean;
    Location: string | null;
    Organizer: string;
    Attendees: CoreLocalJsonEventAttendee[];
    IsCancelled: boolean;
    OnlineMeetingUrl: string | null;
    ShowAs: 'Free' | 'Tentative' | 'Busy' | 'OutOfOffice' | 'WorkingElsewhere';
    LastModified: string;
    ConflictsWithEventIDs?: string[];
    IsRead?: boolean;
    IsArchived?: boolean;
    SnoozedUntil?: string | null;
}

export interface CoreLocalJsonSlackReaction {
    Name: string;
    Users: string[];
}

export interface CoreLocalJsonSlackMessage {
    ID: string;
    ChannelID: string;
    ThreadTs?: string | null;
    Ts: string;
    SenderEmail: string;
    SenderName?: string;
    SenderHandle?: string;
    Body: string;
    Reactions?: CoreLocalJsonSlackReaction[];
    CreatedAt: string;
    IsRead?: boolean;
    IsArchived?: boolean;
    SnoozedUntil?: string | null;
}

export interface CoreLocalJsonTeamsMessage {
    ID: string;
    ChatID: string;
    ReplyToMessageID?: string | null;
    SenderEmail: string;
    SenderName?: string;
    Body: string;
    BodyHTML?: string;
    CreatedAt: string;
    IsRead?: boolean;
    IsArchived?: boolean;
    SnoozedUntil?: string | null;
}

export interface CoreLoomInboxAppendBundle {
    TickNumber: number;
    Cycle?: string;
    Mailbox: string;
    GeneratedAt: string;
    Messages: CoreLocalJsonMessage[];
    Events: CoreLocalJsonEvent[];
    SlackMessages: CoreLocalJsonSlackMessage[];
    TeamsMessages: CoreLocalJsonTeamsMessage[];
}

export interface CoreHeroCatalogEntry {
    name: string;
    email: string;
    title: string;
    memberNumber: string;
    organization: string | null;
    activeOrganizations: string[];
    formerOrganization: string | null;
    referenceCodes: string[];
    topicLabel: string;
    committeeOrChapter: string;
    eventOrProgram: string;
}

export interface CoreStaffCatalogEntry {
    name: string;
    email: string;
    handle: string;
    title: string;
}

export interface CoreMoreCheeseCatalog {
    heroes: CoreHeroCatalogEntry[];
    staff: CoreStaffCatalogEntry[];
    organizations: string[];
}

export interface CoreLoomInboxAppendResult {
    TickNumber: number;
    Cycle: string | null;
    Mailbox: string;
    Format: 'chunk' | 'ndjson';
    FilePath: string;
    Written: boolean;
    SkippedDuplicate: boolean;
    AppendedCounts: {
        Email: number;
        Calendar: number;
        Slack: number;
        Teams: number;
        Total: number;
    };
    Bundle: CoreLoomInboxAppendBundle;
}

export interface CoreCycleTickSpec {
    cycle: string;
    tickNumber: number;
    cycleIndex: number;
    baseTimestampIso: string;
    generatedAtIso: string;
    asOfDate: string;
}

export declare function sanitizeMailboxFilename(mailbox: string): string;
export declare function createDeterministicRng(seed: number, salt: string): () => number;
export declare function loadMoreCheeseCatalog(repoRoot?: string): CoreMoreCheeseCatalog;
export declare function resolveNextInboxTick(targetDir: string, mailbox?: string): number;
export declare function resolveCycleTickSpec(cycleYm: string): CoreCycleTickSpec;

export declare function generateInboxTickBundle(params: {
    mailbox?: string;
    tickNumber?: number;
    cycle?: string;
    baseTimestampIso?: string;
    seed?: number;
    repoRoot?: string;
    catalog?: CoreMoreCheeseCatalog;
}): CoreLoomInboxAppendBundle;

export declare function appendInboxTick(params: {
    fixtureDir: string;
    outputDir?: string;
    mailbox?: string;
    tickNumber?: number;
    cycle?: string;
    format?: 'chunk' | 'ndjson';
    baseTimestampIso?: string;
    seed?: number;
    dryRun?: boolean;
    repoRoot?: string;
    catalog?: CoreMoreCheeseCatalog;
}): CoreLoomInboxAppendResult;

export declare function runLoomInboxTicks(params: {
    fixtureDir: string;
    outputDir?: string;
    mailboxes?: ReadonlyArray<string>;
    startTick?: number;
    ticks?: number;
    cycle?: string;
    format?: 'chunk' | 'ndjson';
    baseTimestampIso?: string;
    seed?: number;
    dryRun?: boolean;
    repoRoot?: string;
}): CoreLoomInboxAppendResult[];
