/**
 * Typed copy and derived view helpers for the Community Report Detail screen (Phase 16).
 *
 * Every value shown on this screen comes from the existing synthetic fixture dataset in
 * `demoCommunityReports.ts` or is derived from those fields (masked indicators, related
 * fixture records, demo timeline wording). Nothing here is a real submission, real
 * moderation action, external verification, or computed similarity score.
 */

import {
  communityPatternClusters,
  communityReports,
  communityReportsCopy,
  type CommunityPatternCluster,
  type CommunityReport,
  type ReportStatus,
} from '@/data/demoCommunityReports';
import { redactIndicator, redactPii } from '@/lib/redaction';

export const communityReportDetailCopy = {
  pageTitle: 'Community Report Detail',
  title: 'Community Report Detail',
  breadcrumbParent: 'Community Reports',
  breadcrumbCurrent: 'Report Detail',
  pageDescription:
    'Review masked community submission details, extracted indicators, and demonstration moderation status.',
  demoChip: 'Demonstration Data',
  backLabel: 'Back to Community Reports',
  investigateLabel: 'Investigate Indicators',
  trust: {
    ariaLabel: 'Source and verification status',
    communityChip: 'Community Submission · Unverified Claim',
    clusterPrefix: 'Demonstration Cluster: ',
    clusterSuffix: ' (Unverified)',
    noClusterChip: 'No Demonstration Cluster Linked',
    submittedPrefix: 'Submitted ',
    submittedSuffix: ' · Synthetic fixture',
    body: 'This record is a masked synthetic community submission and is not verified Threat Intelligence. Community reports do not independently establish fraud.',
  },
  summary: {
    ariaLabel: 'Report summary metadata',
    heading: 'Report Summary',
    privacyNote: 'PII Masked · Reporter Identity Not Shown',
    labels: {
      id: 'Report ID',
      category: 'Category',
      moderation: 'Moderation Status',
      risk: 'Risk Classification',
    },
    moderationSuffix: ' (Demo)',
    riskValue: 'Not classified (Unverified claim)',
    moderationInfoLabel: 'About moderation status (demonstration)',
  },
  description: {
    heading: 'Report Description & Redacted Submission',
    headingShort: 'Report Description',
    eyebrow: 'Redacted Excerpt',
    handleLabel: 'Reporter Handle',
    contactLabel: 'Masked Contact',
    regionLabel: 'Region / Channel',
    contactMissing: 'Not supplied',
  },
  evidence: {
    heading: 'Evidence Summary',
    badge: 'Demo Summary · No Automated Check',
    artifactsLabel: 'Submitted Artifacts',
    signalsLabel: 'Observed Signals',
    boundaryLabel: 'Verification Boundary',
    expandLabel: 'Show evidence lanes',
    collapseLabel: 'Hide evidence lanes',
    lanesHeading: 'Evidence Lanes (Kept Separate)',
    lanesNote:
      'Observed facts, analytical observations, external verified intelligence, and unverified community claims are kept separate. Community claims are never proof of fraud.',
    laneLabels: communityReportsCopy.details.laneLabels,
  },
  indicators: {
    ariaLabel: 'Extracted indicators',
    heading: 'Extracted Indicators',
    copyNote:
      'Indicators are masked before rendering. Copy copies the masked value only; every indicator remains unverified.',
    columns: {
      type: 'Type',
      value: 'Indicator Value',
      status: 'Verification Status',
      redaction: 'Redaction',
    },
    caption: 'Extracted indicators from this synthetic community report (masked before rendering)',
    status: 'Unverified',
    redactionPrefix: 'Redaction: ',
    copyLabelPrefix: 'Copy masked indicator ',
    copiedToast: 'Masked indicator copied to the clipboard.',
    copyFailedToast: 'Could not copy the masked indicator. Select and copy it manually instead.',
    empty: 'No indicators were supplied in this synthetic fixture.',
  },
  timeline: {
    ariaLabel: 'Report timeline',
    heading: 'Timeline of Report Updates',
  },
  related: {
    ariaLabel: 'Related community reports',
    heading: 'Related Community Reports',
    note: 'Links are derived from matching synthetic fixture fields; no similarity score is computed.',
    columns: {
      id: 'Report ID',
      relation: 'Relation (Demo)',
      status: 'Status',
      submitted: 'Submitted',
    },
    caption: 'Related synthetic community reports',
    openLabelPrefix: 'Open related community report ',
    empty: 'No other synthetic community reports are available in this demonstration dataset.',
  },
  moderationDialog: {
    title: 'Moderation status (demonstration only)',
    sourceLabel: 'Recorded fixture value',
    notice:
      'This moderation status is a synthetic fixture value. No real moderator, queue, review, or escalation exists, and no moderation action is performed on this screen.',
    closeLabel: 'Close',
  },
  missing: {
    ariaLabel: 'Community report not found',
    heading: 'Community report not found',
    body: 'No synthetic community report matches this requested ID. This demonstration only includes the records listed on the Community Reports page. No record was created or fetched.',
    requestedIdPrefix: 'Requested ID: ',
    backLabel: 'Back to Community Reports',
    overviewLabel: 'Go to Overview',
    notProvided: 'Not provided',
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Indicator rows                                                             */
/* -------------------------------------------------------------------------- */

export type IndicatorKind = 'URL' | 'Domain' | 'Phone Number' | 'Email Address' | 'Payload Reference';

export interface ReportIndicatorRow {
  id: string;
  masked: string;
  kind: IndicatorKind;
  typeLabel: IndicatorKind;
  redactionLabel: string;
  statusLabel: string;
}

const indicatorRedactionLabels: Record<IndicatorKind, string> = {
  URL: 'Defanged host · query stripped before render',
  Domain: 'Defanged host before render',
  'Phone Number': 'Partial digits masked before render',
  'Email Address': 'Local part masked · domain defanged before render',
  'Payload Reference': 'Short synthetic reference only',
};

const URL_PATTERN = /^https?:\/\//i;
const PHONE_PATTERN = /^\+?[\d\s().*-]+$/;
const DOMAIN_PATTERN = /(?:\[\.\]|\.)[a-z]{2,}(?:[/?#].*)?$/i;

export function classifyIndicator(masked: string): IndicatorKind {
  if (URL_PATTERN.test(masked)) return 'URL';
  if (masked.includes('@')) return 'Email Address';
  if (PHONE_PATTERN.test(masked) && /\d/.test(masked)) return 'Phone Number';
  if (DOMAIN_PATTERN.test(masked)) return 'Domain';
  return 'Payload Reference';
}

/** Re-redacts every fixture indicator before it is rendered or copied. */
export function buildReportIndicatorRows(report: CommunityReport): ReportIndicatorRow[] {
  return report.indicators
    .map((raw) => redactIndicator(raw))
    .filter((masked) => masked.length > 0)
    .map((masked, index) => {
      const kind = classifyIndicator(masked);
      return {
        id: `${report.id}-indicator-${index + 1}`,
        masked,
        kind,
        typeLabel: kind,
        redactionLabel: indicatorRedactionLabels[kind],
        statusLabel: communityReportDetailCopy.indicators.status,
      };
    });
}

export function getMaskedContact(rows: ReportIndicatorRow[]): string {
  const phone = rows.find((row) => row.kind === 'Phone Number');
  return phone ? phone.masked : communityReportDetailCopy.description.contactMissing;
}

/** Synthetic anonymous handle derived from the fixture ID only. */
export function getReporterHandle(report: CommunityReport): string {
  const tail = report.id.split('-').pop() ?? report.id;
  return `Anonymous (#R-${tail.slice(-4)})`;
}

/* -------------------------------------------------------------------------- */
/* Cluster, evidence summary, timeline and related reports                    */
/* -------------------------------------------------------------------------- */

/** Category-matched demonstration cluster, or null when the fixture has no match. */
export function getCommunityReportCluster(
  report: CommunityReport,
): CommunityPatternCluster | null {
  return communityPatternClusters.find((cluster) => cluster.category === report.category) ?? null;
}

export interface EvidenceSummaryText {
  artifacts: string;
  signals: string;
  boundary: string;
}

export function getEvidenceSummaryText(rows: ReportIndicatorRow[]): EvidenceSummaryText {
  const count = rows.length;
  const plural = count === 1 ? 'indicator' : 'indicators';
  return {
    artifacts:
      count > 0
        ? `Synthetic submission text and ${count} masked ${plural}. No real file, attachment, or upload is stored in this demonstration.`
        : 'Synthetic submission text only. No real file, attachment, or upload is stored in this demonstration.',
    signals:
      count > 0
        ? `None independently observed. ${count} submitter-supplied ${plural} listed below; all remain unverified.`
        : 'None independently observed or supplied in this synthetic fixture.',
    boundary:
      'Not checked. No external advisory, registry, or intelligence feed was queried for this record, and community claims are not verified Threat Intelligence.',
  };
}

export interface ReportTimelineEntry {
  id: string;
  title: string;
  description: string;
  meta: string;
  primary: boolean;
}

const statusTimelineTitles: Record<ReportStatus, string> = {
  Unverified: 'Listed as Unverified in the demonstration dataset',
  'Under Review': 'Listed as Under Review in the demonstration dataset',
  Corroborated: 'Marked Corroborated in the demonstration dataset',
  Rejected: 'Marked Rejected in the demonstration dataset',
};

export function buildReportTimeline(
  report: CommunityReport,
  cluster: CommunityPatternCluster | null,
): ReportTimelineEntry[] {
  const entries: ReportTimelineEntry[] = [
    {
      id: `${report.id}-timeline-status`,
      title: statusTimelineTitles[report.status],
      description: redactPii(report.moderationNotes),
      meta: `${report.dateLabel} · Demo status`,
      primary: true,
    },
  ];

  if (cluster) {
    entries.push({
      id: `${report.id}-timeline-cluster`,
      title: `Linked to demonstration cluster ${cluster.id}`,
      description: `Category-matched synthetic association with "${cluster.title}". This is not a verified pattern match.`,
      meta: `${report.dateLabel} · Demo cluster`,
      primary: false,
    });
  }

  entries.push(
    {
      id: `${report.id}-timeline-redaction`,
      title: 'PII masking applied before display',
      description:
        'Masked indicator values and defanged hosts are re-redacted before rendering. Masking is a best-effort privacy measure and cannot guarantee that every identifier is removed.',
      meta: `${report.dateLabel} · Demo redaction`,
      primary: false,
    },
    {
      id: `${report.id}-timeline-fixture`,
      title: 'Synthetic fixture record',
      description: `${report.category} · ${report.submissionType} · ${report.region} · ${report.language} · ${report.status} (Demo).`,
      meta: `${report.dateLabel} · Synthetic fixture`,
      primary: false,
    },
  );

  return entries;
}

export interface RelatedCommunityReport {
  report: CommunityReport;
  relation: string;
}

function relationFor(report: CommunityReport, other: CommunityReport): string | null {
  const sameCategory = other.category === report.category;
  const sameType = other.submissionType === report.submissionType;
  const sameRegion = other.region === report.region;
  if (sameCategory && sameType) {
    return `Same category & channel (${report.category} · ${report.submissionType})`;
  }
  if (sameCategory) return `Same category (${report.category})`;
  if (sameType) return `Same channel (${report.submissionType})`;
  if (sameRegion) return `Same reported region (${report.region})`;
  return null;
}

/**
 * Selects up to `limit` other synthetic records by shared fixture fields only. When fewer
 * than `limit` records match, the newest remaining records fill the list with an explicit
 * "Other synthetic demo record" relation label.
 */
export function getRelatedCommunityReports(
  report: CommunityReport,
  limit = 2,
): RelatedCommunityReport[] {
  const others = communityReports.filter((item) => item.id !== report.id);
  const matched: RelatedCommunityReport[] = [];
  const remaining: CommunityReport[] = [];

  for (const other of others) {
    const relation = relationFor(report, other);
    if (relation) matched.push({ report: other, relation });
    else remaining.push(other);
  }

  matched.sort((a, b) => a.report.daysAgo - b.report.daysAgo);
  const related = matched.slice(0, limit);

  if (related.length < limit) {
    const used = new Set([report.id, ...related.map((item) => item.report.id)]);
    const fallback = remaining
      .filter((item) => !used.has(item.id))
      .sort((a, b) => a.daysAgo - b.daysAgo);
    for (const item of fallback) {
      if (related.length >= limit) break;
      related.push({ report: item, relation: 'Other synthetic demo record' });
    }
  }

  return related;
}

/** Safe requested-ID label for the missing-record state (redacted and length-bounded). */
export function formatRequestedReportId(id: string | null | undefined): string {
  if (!id) return communityReportDetailCopy.missing.notProvided;
  let decoded = id;
  try {
    decoded = decodeURIComponent(id);
  } catch {
    /* malformed escape: keep the raw segment for sanitising */
  }
  const cleaned = decoded.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return communityReportDetailCopy.missing.notProvided;
  // Keep plain report IDs / slugs intact so an unknown ID such as CR-2026-9999 is shown
  // verbatim; anything else (emails, URLs, long digit runs, free text) is redacted.
  const looksLikeReportId =
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(cleaned) && !/\d{8,}/.test(cleaned);
  const masked = looksLikeReportId ? cleaned : redactPii(cleaned).replace(/\s+/g, ' ').trim();
  if (!masked) return communityReportDetailCopy.missing.notProvided;
  return masked.length > 64 ? `${masked.slice(0, 61)}…` : masked;
}
