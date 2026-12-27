/**
 * Typed copy and derived view helpers for the Admin Moderation screen (Phase 17).
 *
 * Every value shown on this screen comes from the existing synthetic fixture dataset in
 * `demoCommunityReports.ts` or is derived from those fields (mapped moderation status,
 * demo-derived evidence status, masked indicators, local demo action state). Nothing here is
 * a real submission, real moderator, real moderation action, audit record, external check, or
 * verified threat intelligence.
 */

import {
  categoryFilterOptions,
  communityReports,
  emptyCommunityReportFilters,
  filterCommunityReports,
  type CommunityReport,
  type ReportStatus,
} from '@/data/demoCommunityReports';
import { redactIndicator, redactPii } from '@/lib/redaction';

export type ModerationQueueStatus = 'Pending' | 'Under Review' | 'Corroborated' | 'Rejected';

export type EvidenceStatus = 'Complete' | 'Partial' | 'Insufficient';

export type ModerationDecision =
  | 'Approve for Community Feed'
  | 'Request Further Review'
  | 'Reject Submission';

export interface LocalDemoAction {
  decision: ModerationDecision;
  resultLabel: string;
}

export const adminModerationCopy = {
  pageTitle: 'Admin Moderation',
  title: 'Admin Moderation',
  breadcrumbParent: 'Community Reports',
  breadcrumbCurrent: 'Admin Moderation',
  queueChip: 'Internal Review Queue',
  demoChip: 'Demonstration Data',
  description:
    'Inspect synthetic submitted evidence, review masked PII redaction, and preview demonstration moderation decisions for community reports.',
  snapshotLabel: 'Synthetic snapshot',
  snapshotSuffix: 'fixture records',
  publicFeedLabel: 'Public Community Feed',
  demoNotice: {
    lead: 'Demonstration only.',
    body: 'All reports, moderation statuses, evidence summaries, and actions on this screen are synthetic frontend fixtures. No real moderation action is submitted, saved, or persisted; no moderator identity, audit log, or external intelligence check exists.',
  },
  summary: {
    ariaLabel: 'Moderation queue summary',
    pending: {
      title: 'Pending Reports',
      mobileTitle: 'Pending',
      tag: 'Queue',
      caption: 'Fixture status: Unverified',
      mobileCaption: 'Awaiting initial triage',
    },
    underReview: {
      title: 'Under Review',
      mobileTitle: 'Under Review',
      tag: 'Active',
      caption: 'Fixture status: Under Review',
      mobileCaption: 'Evidence & PII check',
    },
    corroborated: {
      title: 'Corroborated',
      mobileTitle: 'Corroborated',
      tag: 'Demo',
      caption: 'Separate from verified intelligence',
      mobileCaption: 'Not verified intel',
    },
    rejected: {
      title: 'Rejected',
      mobileTitle: 'Rejected',
      tag: 'Closed',
      caption: 'Fixture status: Rejected',
      mobileCaption: 'Insufficient evidence',
    },
  },
  filters: {
    ariaLabel: 'Filter moderation queue',
    searchAriaLabel: 'Search moderation queue by report ID, category, or indicator',
    searchPlaceholder: 'Search by Report ID, category, or indicator...',
    mobileSearchPlaceholder: 'Search Report ID, category, indicator...',
    categoryAriaLabel: 'Filter by category',
    evidenceAriaLabel: 'Filter by evidence status',
    statusAriaLabel: 'Filter by moderation status',
    clearLabel: 'Clear filters',
    countPrefix: 'Showing ',
    countMiddle: ' of ',
    countSuffix: ' synthetic reports',
    notice:
      'Internal moderation queue — approving a community report does not automatically promote it to verified Threat Intelligence.',
    evidenceNote:
      'Evidence status is demo-derived from synthetic fixture fields; it is not a real evidence assessment.',
  },
  queue: {
    ariaLabel: 'Moderation reports queue',
    tableAriaLabel: 'Moderation reports table',
    tableCaption: 'Synthetic community reports in the demonstration moderation queue',
    mobileHeading: 'Moderation Queue',
    columns: {
      id: 'Report ID',
      category: 'Category',
      date: 'Submission Date',
      evidence: 'Evidence Status',
      status: 'Moderation Status',
      action: 'Action',
    },
    reviewLabel: 'Review',
    reviewingLabel: 'Reviewing',
    reviewAriaPrefix: 'Review synthetic report ',
    evidencePrefix: 'Evidence: ',
    emptyHeading: 'No synthetic reports match these filters',
    emptyBody:
      'No demonstration records match the current search and filters. Reset the filters to view the full synthetic queue.',
    resetLabel: 'Reset filters',
    reportCountSuffix: ' reports',
  },
  review: {
    ariaLabel: 'Report review panel',
    heading: 'Report Review Panel',
    viewLabel: 'Demonstration Review View · Evidence Inspection Required',
    evidenceHeading: 'Evidence Inspection',
    evidenceTag: 'Synthetic Fixture',
    evidenceLanesHeading: 'Evidence lanes (synthetic fixture)',
    lanes: {
      observedFacts: 'Observed Facts',
      analyticalObservations: 'Analytical Observations',
      externalIntelligence: 'External Verified Intelligence',
      communityClaim: 'Unverified Community Claims',
    },
    metadata: {
      category: 'Category',
      submissionType: 'Submission Type',
      submitted: 'Submitted (fixture)',
      region: 'Region',
      language: 'Language',
      similar: 'Similar reports (fixture)',
    },
    inspectedLabel:
      'I have reviewed the synthetic fixture and masked PII preview before previewing a demo action',
    inspectedBlocked:
      'Confirm that you have reviewed the synthetic fixture and masked PII preview before previewing a demo action.',
    piiHeading: 'PII Redaction Preview',
    piiHeadingSuffix: ' (Public Display)',
    piiMaskedLabel: 'Reporter identity masked',
    piiIndicatorsLabel: 'Masked indicators:',
    piiNotice:
      'Preview generated in-browser from synthetic fixture fields. Masking is best-effort and is not a guarantee of complete anonymisation.',
    auditHeading: 'Audit History',
    auditNotice:
      'No real audit log exists. Entries describe the synthetic fixture and local demo actions only.',
    decisionHeading: 'Moderation Decision',
    decisionDescription:
      'In this demonstration, approving would preview publishing the anonymized report to the public community feed. Corroboration requires separate analyst verification and never happens automatically. No action here is submitted, saved, or published.',
    decisions: {
      approve: 'Approve (Publish Anonymized Report)',
      review: 'Request Further Review',
      reject: 'Reject',
    },
    demoActionLabel: 'Demo action (local only):',
    demoActionSuffix: 'Not submitted, saved, or persisted; resets on reload.',
    confirmTitle: 'Confirm Moderation Action',
    confirmDescriptionPrefix: 'Apply "',
    confirmDescriptionMiddle: '" to ',
    confirmDescriptionSuffix:
      '? This is a demonstration-only action: no moderation decision is submitted, saved, or persisted, no audit record is created, and no report is published or verified.',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    notesHeading: 'Internal Moderation Notes',
    notesPlaceholder:
      'Record internal review observations, redaction checks, or corroboration rationale...',
    notesHint: 'Local demo only — not saved, submitted, or visible to anyone.',
    saveNoteLabel: 'Save Note',
    noteEmptyError: 'Enter a demo note before saving.',
    noteSavedStatus: 'Saved locally (demo) for this report. Not persisted.',
    noteUnsavedStatus: 'Unsaved changes (demo).',
    openDetailLabel: 'Open Community Report Detail',
    invalidReportNoticePrefix: 'Requested report ID was not found in the synthetic dataset: ',
    invalidReportNoticeSuffix: '. Showing the default synthetic report instead.',
    notProvided: 'Not provided',
    demoStatusPrefix: 'Demo preview: ',
    fixtureStatusAriaPrefix: 'Fixture moderation status: ',
  },
  info: {
    openLabel: 'About demonstration moderation data',
    title: 'About this demonstration moderation queue',
    description:
      'How synthetic records, moderation statuses, evidence lanes, and demo-only actions work on this screen.',
    points: [
      {
        heading: 'Synthetic records only',
        body: 'Every report, category, moderation status, evidence summary, indicator, and count is a synthetic frontend fixture from the demonstration dataset. No real community submission, moderator, or moderation activity exists.',
      },
      {
        heading: 'Moderation status is not verification',
        body: 'Queue statuses (Pending, Under Review, Corroborated, Rejected) are fixture moderation labels. They are not risk classifications, not proof that an allegation is true, and never promote a community report to verified Threat Intelligence. Corroboration only means the synthetic fixture is labelled Corroborated in the demo dataset.',
      },
      {
        heading: 'Evidence status is demo-derived',
        body: 'Complete, Partial, and Insufficient evidence labels are derived deterministically from synthetic fixture fields. They are not a real evidence assessment or quality score.',
      },
      {
        heading: 'Evidence lanes stay separate',
        body: 'Observed Facts, Analytical Observations, External Verified Intelligence, and Unverified Community Claims are shown separately. External intelligence is not queried or connected; community reports are never treated as verified intelligence.',
      },
      {
        heading: 'No real moderation actions or audit log',
        body: 'Previewing a decision or saving a note only updates local browser memory. Nothing is submitted, saved, published, persisted, or logged. There are no moderator identities, timestamps, escalation records, or automated PII passes.',
      },
      {
        heading: 'Best-effort PII redaction',
        body: 'Descriptions and indicators are re-redacted in the browser before display. Masking is best-effort and is not a guarantee of complete anonymisation.',
      },
      {
        heading: 'Frontend-only session',
        body: 'Access relies on the demonstration sign-in stored in this browser. No real admin authentication or role-based access control exists.',
      },
    ],
    closeLabel: 'Close',
  },
  toast: {
    demoAction:
      'Demo action recorded in this browser session only — not submitted or saved.',
    noteSaved:
      'Demo note saved in this browser session only — not persisted or submitted.',
  },
} as const;

export const moderationDecisionResultLabels: Record<ModerationDecision, string> = {
  'Approve for Community Feed': 'Approved (Community, Demo)',
  'Request Further Review': 'Further Review (Demo)',
  'Reject Submission': 'Rejected (Demo)',
};

/** Maps the fixture moderation status to the Stitch queue vocabulary. */
export function mapFixtureStatusToQueueStatus(status: ReportStatus): ModerationQueueStatus {
  return status === 'Unverified' ? 'Pending' : status;
}

/**
 * Demo-only evidence status derived deterministically from existing fixture fields.
 * This is not a real evidence assessment and is labelled as demo-derived in the UI.
 */
export function deriveEvidenceStatus(report: CommunityReport): EvidenceStatus {
  if (report.indicators.length === 0) return 'Insufficient';
  const evidence = report.evidence.toLowerCase();
  if (evidence.includes('only the defanged host') || evidence.includes('no domain ownership')) {
    return 'Insufficient';
  }
  if (
    report.indicators.length >= 2 &&
    !evidence.includes('would be') &&
    !evidence.includes('no page was visited') &&
    !evidence.includes('no site was opened')
  ) {
    return 'Complete';
  }
  return 'Partial';
}

export interface ModerationQueueStats {
  total: number;
  pending: number;
  underReview: number;
  corroborated: number;
  rejected: number;
}

export function computeModerationStats(items: CommunityReport[]): ModerationQueueStats {
  return {
    total: items.length,
    pending: items.filter((item) => item.status === 'Unverified').length,
    underReview: items.filter((item) => item.status === 'Under Review').length,
    corroborated: items.filter((item) => item.status === 'Corroborated').length,
    rejected: items.filter((item) => item.status === 'Rejected').length,
  };
}

export interface ModerationQueueFilters {
  q: string;
  category: string;
  evidence: string;
  status: string;
}

export const emptyModerationQueueFilters: ModerationQueueFilters = {
  q: '',
  category: 'all',
  evidence: 'all',
  status: 'all',
};

export interface ModerationFilterOption {
  value: string;
  label: string;
}

/** Reuses the full fixture category list so every synthetic category remains reachable. */
export const moderationCategoryFilterOptions: ModerationFilterOption[] = categoryFilterOptions;

export const evidenceFilterOptions: ModerationFilterOption[] = [
  { value: 'all', label: 'Evidence: All' },
  { value: 'Complete', label: 'Complete' },
  { value: 'Partial', label: 'Partial' },
  { value: 'Insufficient', label: 'Insufficient' },
];

export const moderationStatusFilterOptions: ModerationFilterOption[] = [
  { value: 'all', label: 'Status: All' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Under Review', label: 'Under Review' },
  { value: 'Corroborated', label: 'Corroborated' },
  { value: 'Rejected', label: 'Rejected' },
];

function allowedValues(options: ModerationFilterOption[]): Set<string> {
  return new Set(options.map((option) => option.value));
}

const categoryValues = allowedValues(moderationCategoryFilterOptions);
const evidenceValues = allowedValues(evidenceFilterOptions);
const moderationStatusValues = allowedValues(moderationStatusFilterOptions);

function pick(value: string | null, allowed: Set<string>): string {
  return value && allowed.has(value) ? value : 'all';
}

export function readModerationQueueFilters(params: URLSearchParams): ModerationQueueFilters {
  return {
    q: params.get('q') ?? '',
    category: pick(params.get('category'), categoryValues),
    evidence: pick(params.get('evidence'), evidenceValues),
    status: pick(params.get('status'), moderationStatusValues),
  };
}

export function hasActiveModerationFilters(filters: ModerationQueueFilters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.category !== 'all' ||
    filters.evidence !== 'all' ||
    filters.status !== 'all'
  );
}

export function filterModerationQueue(
  items: CommunityReport[],
  filters: ModerationQueueFilters,
): CommunityReport[] {
  const base = filterCommunityReports(items, {
    ...emptyCommunityReportFilters,
    q: filters.q,
    category: filters.category,
    status: filters.status === 'Pending' ? 'Unverified' : filters.status,
  });
  if (filters.evidence === 'all') return base;
  return base.filter((report) => deriveEvidenceStatus(report) === filters.evidence);
}

export interface ModerationRedactedView {
  description: string;
  evidence: string;
  indicators: string[];
  lanes: {
    observedFacts: string;
    analyticalObservations: string;
    externalIntelligence: string;
    communityClaim: string;
  };
  moderationNotes: string;
}

/** Re-redacts every fixture text field and indicator before it is rendered. */
export function buildModerationRedactedView(report: CommunityReport): ModerationRedactedView {
  return {
    description: redactPii(report.description),
    evidence: redactPii(report.evidence),
    indicators: report.indicators
      .map((indicator) => redactIndicator(indicator))
      .filter((indicator) => indicator.length > 0),
    lanes: {
      observedFacts: redactPii(report.lanes.observedFacts),
      analyticalObservations: redactPii(report.lanes.analyticalObservations),
      externalIntelligence: redactPii(report.lanes.externalIntelligence),
      communityClaim: redactPii(report.lanes.communityClaim),
    },
    moderationNotes: redactPii(report.moderationNotes),
  };
}

export interface ModerationAuditEntry {
  id: string;
  title: string;
  detail: string;
  primary: boolean;
}

/**
 * Honest audit-history entries: no fabricated moderator names, timestamps, automated passes,
 * or escalation records. Local demo actions are explicitly marked as browser-only state.
 */
export function buildModerationAuditEntries(
  report: CommunityReport,
  localAction?: LocalDemoAction,
  localNotes: string[] = [],
): ModerationAuditEntry[] {
  const entries: ModerationAuditEntry[] = [];

  if (localAction) {
    entries.push({
      id: `${report.id}-demo-action`,
      title: `Demo action selected: ${localAction.decision}`,
      detail:
        'Local browser state only — not submitted, saved, or logged. Resets on reload.',
      primary: true,
    });
  }

  localNotes.forEach((note, index) => {
    entries.push({
      id: `${report.id}-demo-note-${index}`,
      title: 'Demo note saved locally (not persisted)',
      detail: redactPii(note),
      primary: !localAction && index === localNotes.length - 1,
    });
  });

  entries.push({
    id: `${report.id}-fixture-note`,
    title: 'Fixture moderation note (synthetic dataset)',
    detail: redactPii(report.moderationNotes),
    primary: !localAction && localNotes.length === 0,
  });

  entries.push({
    id: `${report.id}-redaction-preview`,
    title: 'PII redaction preview generated in browser',
    detail:
      'Masked fields are re-redacted from synthetic fixture values before display. No automated moderation pass, moderator identity, or audit log exists.',
    primary: false,
  });

  return entries;
}

export function getDefaultModerationReport(): CommunityReport {
  return communityReports[0];
}
