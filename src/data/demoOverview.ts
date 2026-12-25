/**
 * Centralized synthetic demonstration data for the Overview dashboard.
 *
 * Everything in this file is fixture data written for the ScamSaathi demonstration. No live
 * feed, external intelligence provider, backend, or real user activity is involved, and none
 * of these records may be presented as a real-world finding or usage statistic.
 *
 * The four evidence lanes are modelled separately and are never merged into a single
 * confirmed-threat narrative:
 *   - observed-fact                  what was submitted (artifact, type, time label)
 *   - analytical-observation         the synthetic risk classification of a record
 *   - external-verified-intelligence demonstration advisory entries (always marked "Demo")
 *   - unverified-community-claim     demonstration community signals that are NOT confirmed
 *
 * Shapes are intentionally close to what API resources would return so this module can later
 * be replaced by a backend data source without rewriting the presentation components.
 *
 * Labels, identifiers, and values mirror the approved Stitch Overview reference
 * (scamsaathi_overview / _tablet / _mobile). Do not edit the Stitch export when changing this
 * file.
 */

/** Visible page-level notice shown next to the workspace chip. */
export const OVERVIEW_DEMO_NOTICE = 'Demonstration Data';

/** Routes already registered in the application shell. */
export const overviewRoutes = {
  newInvestigation: '/investigations/new',
  investigationHistory: '/investigation-history',
  notifications: '/notifications',
  threatIntelligence: '/threat-intelligence',
  communityReports: '/community-reports',
  scamAlerts: '/scam-alerts',
} as const;

/**
 * Approved risk vocabulary. A lack of evidence must never be labelled as safety, so labels
 * such as "Safe", "No Risk", "Verified Safe", or "Low Risk" are intentionally absent.
 */
export const RISK_CLASSIFICATIONS = [
  'High Risk',
  'Suspicious',
  'Inconclusive',
  'Low Evidence of Risk',
] as const;

export type RiskClassification = (typeof RISK_CLASSIFICATIONS)[number];

/** Evidence lanes from the product brief. Kept as a union so a record can only occupy one. */
export type EvidenceLane =
  | 'observed-fact'
  | 'analytical-observation'
  | 'external-verified-intelligence'
  | 'unverified-community-claim';

export type ArtifactKind = 'url' | 'phone' | 'email' | 'domain';

/** Observed facts: what was submitted, in the visitor's own framing. Never an assessment. */
export interface ObservedArtifactFacts {
  /** Synthetic, defanged artifact exactly as displayed. */
  artifact: string;
  artifactKind: ArtifactKind;
  /** Short description of what the artifact pretended to be, e.g. "Utility portal". */
  investigationType: string;
  /**
   * Static demonstration time label ("12m ago", "Yesterday"). Synthetic fixtures are not
   * tied to a live clock, so they carry a fixed label instead of a computed timestamp.
   */
  submittedLabel: string;
  lane: 'observed-fact';
}

export type InvestigationSourceLabel = 'Verified Intel' | 'Community Report';

/** Where a case's source signal sits in the evidence model. */
export interface InvestigationSource {
  lane: 'external-verified-intelligence' | 'unverified-community-claim';
  label: InvestigationSourceLabel;
  /** Explicit demonstration qualifier shown in the Case Inspection dialog. */
  demoLabel: string;
}

/** Analytical observation: the synthetic analyst classification for a case. */
export interface AnalyticalObservation {
  lane: 'analytical-observation';
  risk: RiskClassification;
  /** Synthetic review state shown in the Case Inspection dialog. */
  reviewStatus: string;
  synthetic: true;
}

export interface InvestigationRecord {
  /** Stable synthetic case identifier, e.g. INV-2026-0418. */
  id: string;
  observedFacts: ObservedArtifactFacts;
  source: InvestigationSource;
  assessment: AnalyticalObservation;
}

/**
 * Demonstration investigations shown in the Overview table. INV-2026-0417 is an unverified
 * community report; its risk classification is "Suspicious" (the approved vocabulary has no
 * "Unverified" risk label) while its source badge and review status keep the unverified
 * provenance visible.
 */
export const demoInvestigations: InvestigationRecord[] = [
  {
    id: 'INV-2026-0418',
    observedFacts: {
      artifact: 'pay-verify-billing[.]net',
      artifactKind: 'url',
      investigationType: 'Utility portal',
      submittedLabel: '12m ago',
      lane: 'observed-fact',
    },
    source: {
      lane: 'external-verified-intelligence',
      label: 'Verified Intel',
      demoLabel: 'Verified Intel (Demo)',
    },
    assessment: {
      lane: 'analytical-observation',
      risk: 'High Risk',
      reviewStatus: 'Corroborated (Demo)',
      synthetic: true,
    },
  },
  {
    id: 'INV-2026-0417',
    observedFacts: {
      artifact: '+1-800-555-0194',
      artifactKind: 'phone',
      investigationType: 'Courier callback',
      submittedLabel: '1h ago',
      lane: 'observed-fact',
    },
    source: {
      lane: 'unverified-community-claim',
      label: 'Community Report',
      demoLabel: 'Community Report (Demo)',
    },
    assessment: {
      lane: 'analytical-observation',
      risk: 'Suspicious',
      reviewStatus: 'Unverified — awaiting analyst review',
      synthetic: true,
    },
  },
  {
    id: 'INV-2026-0415',
    observedFacts: {
      artifact: 'support@parcel-fee-track[.]com',
      artifactKind: 'email',
      investigationType: 'Spoofed email',
      submittedLabel: '3h ago',
      lane: 'observed-fact',
    },
    source: {
      lane: 'external-verified-intelligence',
      label: 'Verified Intel',
      demoLabel: 'Verified Intel (Demo)',
    },
    assessment: {
      lane: 'analytical-observation',
      risk: 'High Risk',
      reviewStatus: 'Corroborated (Demo)',
      synthetic: true,
    },
  },
  {
    id: 'INV-2026-0412',
    observedFacts: {
      artifact: 'accounts.legit-bank[.]in',
      artifactKind: 'domain',
      investigationType: 'Domain check',
      submittedLabel: 'Yesterday',
      lane: 'observed-fact',
    },
    source: {
      lane: 'external-verified-intelligence',
      label: 'Verified Intel',
      demoLabel: 'Verified Intel (Demo)',
    },
    assessment: {
      lane: 'analytical-observation',
      risk: 'Low Evidence of Risk',
      reviewStatus: 'Reviewed — limited indicators (Demo)',
      synthetic: true,
    },
  },
];

/** Fields shared by the two alert-summary card kinds below. */
interface AlertSummaryFields {
  /** Stable synthetic identifier, e.g. PAT-8821. */
  id: string;
  badgeLabel: string;
  title: string;
  description: string;
  /** Static time or cluster label from the Stitch reference. */
  timeLabel: string;
  statusLabel: string;
  actionLabel: string;
  /** Existing application route for the card's navigation action. */
  actionTo: string;
  synthetic: true;
}

/**
 * External verified intelligence lane (demonstration copy). "Corroborated (Demo)" is a
 * synthetic status; no external provider or live advisory feed is connected.
 */
export interface VerifiedIntelligenceEntry extends AlertSummaryFields {
  lane: 'external-verified-intelligence';
  verified: true;
}

/** Unverified community claim lane. Always `verified: false`; never presented as confirmed. */
export interface CommunityClaimEntry extends AlertSummaryFields {
  lane: 'unverified-community-claim';
  verified: false;
}

export const verifiedIntelligenceOverview: VerifiedIntelligenceEntry[] = [
  {
    id: 'PAT-8821',
    lane: 'external-verified-intelligence',
    badgeLabel: 'Verified Intel',
    title: 'Utility Disconnection SMS Pattern',
    description:
      'Lookalike billing domains requesting immediate payment verification under artificial disconnection deadlines.',
    timeLabel: '25m ago',
    statusLabel: 'Corroborated (Demo)',
    actionLabel: 'Review Advisory',
    actionTo: overviewRoutes.threatIntelligence,
    verified: true,
    synthetic: true,
  },
];

export const communityClaimOverview: CommunityClaimEntry[] = [
  {
    id: 'SIG-3104',
    lane: 'unverified-community-claim',
    badgeLabel: 'Community Report',
    title: 'Marketplace QR Refund Requests',
    description:
      'Anonymized user reports describing buyers sending QR codes framed as payment receipts on peer-to-peer listings.',
    timeLabel: 'Demo cluster',
    statusLabel: 'Unverified · Awaiting review',
    actionLabel: 'View Cluster',
    actionTo: overviewRoutes.communityReports,
    verified: false,
    synthetic: true,
  },
];

export type AlertSummaryEntry = VerifiedIntelligenceEntry | CommunityClaimEntry;

export type ActivityCategory = 'Investigation' | 'Security' | 'Community report' | 'Account';

/** One entry in the synthetic "Recent Notifications" activity feed. */
export interface ActivityEntry {
  id: string;
  lane: EvidenceLane;
  /** Title stem shown before the reference, e.g. "Investigation update". */
  title: string;
  /** Related synthetic identifier (case, advisory, or signal cluster). */
  reference?: string;
  description: string;
  timeLabel: string;
  unread: boolean;
}

export const demoRecentActivity: ActivityEntry[] = [
  {
    id: 'activity-0418',
    lane: 'analytical-observation',
    title: 'Investigation update',
    reference: 'INV-2026-0418',
    description: 'Sandbox check completed for lookalike utility domain.',
    timeLabel: '12m ago',
    unread: true,
  },
  {
    id: 'activity-8821',
    lane: 'external-verified-intelligence',
    title: 'Security update',
    reference: 'PAT-8821',
    description: 'Advisory added to demonstration watchlist.',
    timeLabel: '25m ago',
    unread: true,
  },
  {
    id: 'activity-3104',
    lane: 'unverified-community-claim',
    title: 'Community report update',
    reference: 'SIG-3104',
    description: 'Anonymized cluster queued for analyst review.',
    timeLabel: '1h ago',
    unread: true,
  },
  {
    id: 'activity-account',
    lane: 'observed-fact',
    title: 'Account activity',
    description: 'Personal Workspace session verified on desktop.',
    timeLabel: 'Yesterday',
    unread: false,
  },
];

export type ArtifactModeId = 'url' | 'message' | 'phone';

/** Input modes offered by the "Investigate an Artifact" quick-action panel. */
export interface ArtifactInputMode {
  id: ArtifactModeId;
  label: string;
  placeholder: string;
}

export const artifactInputModes: ArtifactInputMode[] = [
  {
    id: 'url',
    label: 'URL',
    placeholder: 'https://example-verify-billing.net/login',
  },
  {
    id: 'message',
    label: 'Message',
    placeholder: 'Paste suspicious SMS, email, or chat message text...',
  },
  {
    id: 'phone',
    label: 'Phone Number',
    placeholder: '+1-800-555-0194 or sender ID',
  },
];

/** Demonstration inputs offered as quick-fill chips under the artifact field. */
export interface ArtifactSample {
  id: string;
  mode: ArtifactModeId;
  label: string;
  value: string;
}

export const artifactSamples: ArtifactSample[] = [
  {
    id: 'sample-url',
    mode: 'url',
    label: 'pay-verify-billing.net',
    value: 'https://pay-verify-billing.net/invoice',
  },
  {
    id: 'sample-phone',
    mode: 'phone',
    label: '+1-800-555-0194',
    value: '+1-800-555-0194',
  },
  {
    id: 'sample-message',
    mode: 'message',
    label: 'Utility SMS text',
    value: 'Urgent: Your utility connection is scheduled for disconnection tonight.',
  },
];

/**
 * Subtitle under the Overview "Investigate an Artifact" panel heading. Lifted into the data
 * module so any future wording change stays next to the panel's sample data.
 */
export const artifactPanelCopy = {
  heading: 'Investigate an Artifact',
  description:
    'Select an input mode and paste a suspicious URL, message excerpt, or phone number for isolated inspection.',
  sampleIntro: 'Try demonstration input:',
  submitLabel: 'Investigate',
  secondaryLabel: 'Report Anonymously',
  emptyArtifactError: 'Enter a URL, message excerpt, or phone number to investigate.',
} as const;
