/**
 * Synthetic demonstration content for the Investigation Results screen.
 *
 * The results shown on this screen are deterministic frontend fixtures, not the output of any
 * real analysis. Nothing is visited, uploaded, queried, verified, or analyzed. Every profile is
 * explicitly labelled synthetic in the UI, and the three evidence lanes stay separate:
 *   - Observed Facts: only what was submitted through the New Investigation flow
 *   - Analytical Observations: clearly labelled synthetic demonstration indicators
 *   - External Verified Intelligence: not queried; no external source is named or invented
 *   - Unverified Community Claims: not connected; never presented as confirmed or as proof
 *
 * Labels, layout, and tone mirror the approved Stitch Investigation Results reference
 * (scamsaathi_investigation_results / _tablet / _mobile). Final risk classifications are limited
 * to High Risk, Suspicious, Inconclusive, and Low Evidence of Risk.
 */

import type { RiskClassification } from '@/data/demoOverview';
import { isInvestigationMode, type InvestigationMode } from '@/data/demoInvestigation';

export type IndicatorSeverity = 'Elevated' | 'Moderate';

export interface DemoIndicator {
  id: string;
  name: string;
  evidence: string;
  severity: IndicatorSeverity;
  explanation: string;
}

export interface DemoResultProfile {
  modeLabel: string;
  risk: RiskClassification;
  evidenceStrength: string;
  explanation: string;
  indicators: DemoIndicator[];
  /** Shown when a demonstration state intentionally has no indicator rows. */
  indicatorsEmpty: string;
}

export interface ResultAttachmentRef {
  name: string;
  kind: string;
  size: string;
}

/** Validated route state handed over by the New Investigation submission flow. */
export interface ParsedResultState {
  investigationId: string;
  artifact: string;
  artifactMode: InvestigationMode;
  syntheticDemo: true;
  context?: string;
  attachments: ResultAttachmentRef[];
}

function sanitizeAttachments(value: unknown): ResultAttachmentRef[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as Record<string, unknown>).name === 'string' &&
        typeof (item as Record<string, unknown>).kind === 'string' &&
        typeof (item as Record<string, unknown>).size === 'string',
    )
    .slice(0, 20)
    .map((item) => ({
      name: item.name as string,
      kind: item.kind as string,
      size: item.size as string,
    }));
}

/**
 * Parses the route state produced by NewInvestigationPage defensively. A result is only shown
 * when the state carries a non-empty artifact, a supported mode, and `syntheticDemo: true`.
 * Anything else opens the clearly labelled missing-data state instead of a fabricated report.
 */
export function parseInvestigationResultState(
  state: unknown,
  routeId: string,
): ParsedResultState | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = state as Record<string, unknown>;

  if (candidate.syntheticDemo !== true) return null;
  if (!isInvestigationMode(candidate.artifactMode)) return null;
  if (typeof candidate.artifact !== 'string' || candidate.artifact.trim().length === 0) {
    return null;
  }

  const investigationId = (routeId ?? '').trim();
  if (!investigationId) return null;

  const context =
    typeof candidate.context === 'string' && candidate.context.trim().length > 0
      ? candidate.context.trim()
      : undefined;

  return {
    investigationId,
    artifact: candidate.artifact,
    artifactMode: candidate.artifactMode,
    syntheticDemo: true,
    ...(context ? { context } : {}),
    attachments: sanitizeAttachments(candidate.attachments),
  };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Labels observed directly from the submitted form (no inspection involved). */
export function describeArtifact(
  mode: InvestigationMode,
  artifact: string,
): { eyebrow: string; typeLabel: string } {
  if (mode === 'url') {
    return {
      eyebrow: 'URL and Domain',
      typeLabel: /^https:\/\//i.test(artifact.trim()) ? 'URL (HTTPS)' : 'URL (HTTP)',
    };
  }
  if (mode === 'message') {
    return { eyebrow: 'Message Content', typeLabel: 'Message text' };
  }
  if (mode === 'phone') {
    return { eyebrow: 'Phone Number', typeLabel: 'Phone number' };
  }
  const isEmailAddress = EMAIL_PATTERN.test(artifact.trim());
  return {
    eyebrow: isEmailAddress ? 'Sender Email Address' : 'Email Content',
    typeLabel: isEmailAddress ? 'Email address' : 'Email content',
  };
}

export const resultProfiles: Record<InvestigationMode, DemoResultProfile> = {
  url: {
    modeLabel: 'URL',
    risk: 'High Risk',
    evidenceStrength: 'Synthetic illustration · 4 demo indicators',
    explanation:
      'Synthetic demonstration assessment: this URL sample is paired with illustrative urgency, lookalike-domain, and credential-request indicators to preview the High Risk layout. No domain registration, redirect chain, page content, or external source was inspected.',
    indicators: [
      {
        id: 'url-urgency',
        name: 'Urgent payment request',
        evidence: '"Service disconnection in 2 hours unless verified" (synthetic sample)',
        severity: 'Elevated',
        explanation:
          'Illustrates how artificial time pressure can discourage independent verification. Demonstration content only.',
      },
      {
        id: 'url-domain',
        name: 'Lookalike domain pattern',
        evidence: 'Host name combines billing keywords (format pattern only)',
        severity: 'Elevated',
        explanation:
          'Illustrates keyword stacking in a hostname. Registration age and ownership were not checked.',
      },
      {
        id: 'url-credentials',
        name: 'Credential request wording',
        evidence: '"Enter card number, CVV, and PIN to restore service" (synthetic sample)',
        severity: 'Elevated',
        explanation:
          'Illustrates a payment-credential lure. No page or form was retrieved or inspected.',
      },
      {
        id: 'url-identity',
        name: 'Unverified sender identity',
        evidence: 'No organization identity verified (not checked)',
        severity: 'Moderate',
        explanation:
          'Illustrates an identity gap. No certificate, registry, or ownership lookup was performed.',
      },
    ],
    indicatorsEmpty: '',
  },
  message: {
    modeLabel: 'Message',
    risk: 'Suspicious',
    evidenceStrength: 'Synthetic illustration · 3 demo indicators',
    explanation:
      'Synthetic demonstration assessment: this message sample is paired with illustrative urgency, payment-pressure, and sender-identity indicators to preview the Suspicious layout. No message content was analyzed and no sender or link was checked.',
    indicators: [
      {
        id: 'message-urgency',
        name: 'Urgency and deadline pressure',
        evidence: '"scheduled for disconnection tonight" (synthetic sample)',
        severity: 'Elevated',
        explanation:
          'Illustrates time pressure often used to rush a decision. Demonstration content only.',
      },
      {
        id: 'message-payment',
        name: 'Payment or link prompt',
        evidence: '"Pay now" with a shortened link (synthetic sample)',
        severity: 'Elevated',
        explanation:
          'Illustrates a common payment lure pattern. No link or attachment was opened or checked.',
      },
      {
        id: 'message-identity',
        name: 'Unverified sender identity',
        evidence: 'Sender identity not established in this demonstration',
        severity: 'Moderate',
        explanation:
          'Illustrates the absence of a verified identity. No sender or number lookup was performed.',
      },
    ],
    indicatorsEmpty: '',
  },
  phone: {
    modeLabel: 'Phone Number',
    risk: 'Inconclusive',
    evidenceStrength: 'Insufficient evidence (demo state)',
    explanation:
      'Synthetic demonstration state: a phone number alone is paired with no illustrative indicators in this preview, so the Inconclusive layout is shown. Ownership, carrier data, and call activity were not looked up.',
    indicators: [],
    indicatorsEmpty:
      'Insufficient illustrative indicators are included for this phone-number demonstration. This empty state previews the Inconclusive layout; no artifact inspection was performed.',
  },
  email: {
    modeLabel: 'Email',
    risk: 'Low Evidence of Risk',
    evidenceStrength: 'Synthetic illustration · 1 demo indicator',
    explanation:
      'Synthetic demonstration assessment: this email sample is paired with a single illustrative subject-line observation to preview the Low Evidence of Risk layout. No sender authentication, headers, or external source was checked, and this is not a verdict of safety.',
    indicators: [
      {
        id: 'email-subject',
        name: 'Urgent account-warning subject',
        evidence: '"Action required: Unusual account sign-in" (synthetic context)',
        severity: 'Moderate',
        explanation:
          'Illustrates a common urgency subject line. No header, sender authentication, or external lookup was performed.',
      },
    ],
    indicatorsEmpty: '',
  },
};

export type NextStepIcon = 'shield-off' | 'link-off' | 'key' | 'phone' | 'flag';

export interface RecommendedStep {
  id: string;
  icon: NextStepIcon;
  text: string;
}

export const recommendedNextSteps: RecommendedStep[] = [
  {
    id: 'payments',
    icon: 'shield-off',
    text: 'Do not transfer money or enter payment details until independently verified.',
  },
  {
    id: 'links',
    icon: 'link-off',
    text: 'Avoid opening or forwarding suspicious links or attachments.',
  },
  {
    id: 'credentials',
    icon: 'key',
    text: 'Do not share OTPs, passwords, or banking credentials.',
  },
  {
    id: 'contact',
    icon: 'phone',
    text: 'Contact the organization using independently verified official contact details.',
  },
  {
    id: 'report',
    icon: 'flag',
    text: 'Report suspected cybercrime through appropriate official channels.',
  },
];

export type IntelIcon = 'shield' | 'file' | 'users';

export interface DemoIntelRow {
  id: string;
  badge: string;
  icon: IntelIcon;
  dashed?: boolean;
  title: string;
  description: string;
  status: string;
}

/**
 * Threat-intelligence lanes rendered in Stitch's three-row layout. No real or invented source is
 * named: every lane states plainly that no lookup or verification was performed.
 */
export const threatIntelRows: DemoIntelRow[] = [
  {
    id: 'external',
    badge: 'External Verified Intelligence',
    icon: 'shield',
    title: 'No external verification performed',
    description:
      'No external registry, feed, or advisory source was contacted, matched, or cited for this demonstration.',
    status: 'Not checked',
  },
  {
    id: 'advisory',
    badge: 'Previously Reviewed Advisory',
    icon: 'file',
    title: 'No advisory references queried',
    description:
      'No ScamSaathi advisory or reference identifier is attached to this synthetic preview.',
    status: 'Not checked',
  },
  {
    id: 'community',
    badge: 'Unverified Community Claims',
    icon: 'users',
    dashed: true,
    title: 'No community claims connected',
    description:
      'No community reports were retrieved. Unverified community claims stay separate and are never treated as confirmed or as proof of fraud.',
    status: 'Not connected',
  },
];

export const resultsCopy = {
  title: 'Investigation Results',
  description:
    'Review the evidence, risk indicators, and intelligence associated with this investigation.',
  demoChip: 'Demonstration Data',
  statusPreview: 'Synthetic preview',
  statusMissing: 'No data',
  demoNotice: {
    lead: 'Demonstration preview.',
    body: 'This report is synthetic sample content generated in the browser for interface preview. Nothing was visited, uploaded, queried, verified, or analyzed, and nothing here is a real finding about the submitted artifact.',
  },
  timestamps: {
    reference: 'Dec 24, 2026 · 14:12 UTC',
    submitted: 'Dec 24, 2026 · 14:11 UTC',
    assessed: 'Dec 24, 2026 · 14:12 UTC',
    analyzed: 'Dec 24, 2026 · 14:12:08 UTC',
  },
  risk: {
    ariaLabel: 'Risk assessment summary',
    evidencePrefix: 'Evidence strength: ',
    timePrefix: 'Demo assessment time: ',
    footer:
      'This synthetic classification is demonstration content only. It is not a real finding, a guaranteed verdict of safety, or a legal determination of fraud.',
  },
  artifact: {
    heading: 'Investigated Artifact',
    timePrefix: 'Demo submission time: ',
    copyLabel: 'Copy',
    copiedToast: 'Copied artifact to clipboard.',
    copyFailedToast: 'Copy failed — select the artifact text shown above instead.',
    expandLabel: 'Expand details',
    collapseLabel: 'Collapse details',
    details: {
      typeLabel: 'Artifact Type',
      contextLabel: 'Submission Context',
      contextEmpty: 'None supplied',
      verificationLabel: 'External Verification',
      verificationValue: 'Not performed — demonstration preview',
    },
  },
  indicators: {
    heading: 'Detected Warning Indicators',
    caption: 'Synthetic demonstration indicators — not real findings',
    countPrefix: 'Synthetic demonstration · ',
    countSuffix: ' indicators',
    countOneSuffix: ' indicator',
    columns: {
      indicator: 'Indicator',
      evidence: 'Evidence',
      severity: 'Severity',
      explanation: 'Explanation',
    },
  },
  intel: {
    heading: 'Threat Intelligence Matches',
    helper: 'Separate lanes — verified intelligence is never mixed with unverified community claims.',
  },
  why: {
    heading: 'Why This Assessment?',
    observedFacts: 'Observed Facts',
    analytical: 'Analytical Observations (Synthetic)',
    external: 'External Verified Intelligence',
    community: 'Unverified Community Claims',
    externalBody:
      'Not queried. No external registry, feed, or advisory source was contacted or matched for this demonstration.',
    communityBody:
      'None connected. No community reports were retrieved, and unverified claims are never presented as confirmed or counted as proof of fraud.',
  },
  recommendations: {
    heading: 'Recommended Next Steps',
  },
  metadata: {
    ariaLabel: 'Investigation metadata',
    heading: 'Investigation Metadata',
    hint: 'Technical details',
    labels: {
      id: 'Investigation ID',
      type: 'Artifact Type',
      status: 'Analysis Status',
      sources: 'Evidence Sources',
      analyzed: 'Last Analyzed',
      processing: 'Processing Information',
    },
    values: {
      status: 'Demonstration preview only',
      sources: 'None queried — observed facts plus synthetic demonstration content',
      analyzedPrefix: 'Not analyzed — demo reference time ',
      processing: 'No processing performed — frontend demonstration fixture (Demo)',
    },
  },
  missing: {
    ariaLabel: 'Investigation data unavailable',
    heading: 'Investigation data unavailable',
    body: 'This results link was opened without valid demonstration submission data. Run a new investigation to generate a synthetic results preview. No analysis was performed.',
    cta: 'Run New Investigation',
  },
  modal: {
    title: 'Submit Community Report',
    body: 'Community submissions are marked Unverified until reviewed. Please confirm you have reviewed the artifact and removed any personal identifiers.',
    demoNote: 'Demonstration preview: no report will be sent, stored, or published from this screen.',
    checkboxLabel:
      'I confirm personal information has been removed and I want to submit this anonymized report.',
    cancelLabel: 'Cancel',
    confirmLabel: 'Confirm Submission',
  },
  toasts: {
    downloadUnavailable:
      'Demonstration preview: report export is unavailable, so no file was downloaded.',
    copyIdSuccess: 'Copied investigation ID to clipboard.',
    copyIdFailed: 'Copy failed — select the investigation ID shown above instead.',
    saved: 'Saved to this demonstration preview only. Nothing is stored on a server.',
    unsaved: 'Removed from saved items in this preview.',
    communityNotSubmitted:
      'Demonstration preview only — no community report was submitted or shared.',
  },
} as const;
