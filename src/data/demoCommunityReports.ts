/**
 * Typed synthetic demonstration data for the Community Reports screen.
 *
 * Community reports are user-submitted claims, NOT verified threat intelligence. Every record
 * here is a synthetic frontend fixture created for interface preview: no real submissions,
 * moderators, moderators' decisions, external checks, or timestamps exist. Final risk
 * classifications (`High Risk`, `Suspicious`, `Inconclusive`, `Low Evidence of Risk`) are the
 * only approved risk vocabulary in the product; this screen uses moderation statuses only and
 * never presents a community claim as a confirmed scam.
 *
 * The four information lanes stay separate everywhere:
 *   - Observed Facts (masked fixture fields only)
 *   - Analytical Observations (synthetic demonstration notes)
 *   - External Verified Intelligence (not checked)
 *   - Unverified Community Claims (never confirmed, never treated as proof of fraud)
 */

export type ReportCategory =
  | 'Financial Fraud'
  | 'Job Scams'
  | 'Delivery Scams'
  | 'Phishing'
  | 'Impersonation'
  | 'Investment Scams'
  | 'Other';

export type SubmissionType =
  | 'SMS'
  | 'WhatsApp'
  | 'Email'
  | 'Phone Call'
  | 'Website / URL'
  | 'Other';

export type ReportStatus = 'Unverified' | 'Under Review' | 'Corroborated' | 'Rejected';

export type ReportLanguage = 'English' | 'Hindi' | 'Bilingual';

export type ReportRegion = 'National' | 'Maharashtra' | 'Karnataka' | 'Delhi NCR' | 'Tamil Nadu';

export interface ReportEvidenceLanes {
  observedFacts: string;
  analyticalObservations: string;
  externalIntelligence: string;
  communityClaim: string;
}

export interface CommunityReport {
  id: string;
  title: string;
  category: ReportCategory;
  submissionType: SubmissionType;
  dateLabel: string;
  /** Synthetic fixture age in days used by the date filter and the default (newest) sort. */
  daysAgo: number;
  status: ReportStatus;
  similarCount: number;
  language: ReportLanguage;
  region: ReportRegion;
  description: string;
  evidence: string;
  indicators: string[];
  moderationNotes: string;
  lanes: ReportEvidenceLanes;
}

function lanesFor(description: string, indicators: string[]): ReportEvidenceLanes {
  return {
    observedFacts:
      'No independently observed facts are attached to this synthetic community record. Only the submitter-entered, masked metadata shown above is present.',
    analyticalObservations:
      'Synthetic demonstration observation only. No automated or human analysis was performed on this record.',
    externalIntelligence:
      'Not checked. Community reports are never treated as verified external intelligence, and no advisory, registry, or feed was queried.',
    communityClaim: `Unverified community claim: "${description}" Indicators supplied: ${
      indicators.length > 0 ? indicators.join(', ') : 'none'
    }. Not confirmed and not proof of fraud.`,
  };
}

export const communityReports: CommunityReport[] = [
  {
    id: 'CR-2026-0842',
    title: 'Fake remote data-entry registration fee request',
    category: 'Job Scams',
    submissionType: 'WhatsApp',
    dateLabel: 'Dec 24, 2026',
    daysAgo: 1,
    status: 'Unverified',
    similarCount: 14,
    language: 'English',
    region: 'Maharashtra',
    description:
      'Synthetic submission: a WhatsApp message offered daily payouts for simple product-review work after a refundable onboarding deposit was paid via a UPI handle.',
    evidence:
      'Synthetic evidence summary: a redacted excerpt mentions an upfront onboarding deposit; personal contact details and identifiers are masked in this fixture.',
    indicators: ['+91-98***-**82', 'task-onboarding-pay[.]xyz'],
    moderationNotes: 'Awaiting synthetic moderator review in this demonstration dataset.',
    lanes: lanesFor('a WhatsApp message asked for a refundable onboarding deposit before task work', [
      '+91-98***-**82',
      'task-onboarding-pay[.]xyz',
    ]),
  },
  {
    id: 'CR-2026-0835',
    title: 'Parcel held for small customs clearance fee',
    category: 'Delivery Scams',
    submissionType: 'SMS',
    dateLabel: 'Dec 23, 2026',
    daysAgo: 1,
    status: 'Corroborated',
    similarCount: 11,
    language: 'English',
    region: 'National',
    description:
      'Synthetic submission: an SMS claimed an undelivered parcel needed a small redelivery fee paid through an external tracking link.',
    evidence:
      'Synthetic evidence summary: a tracking reference and recipient number would be masked; the described page requested full card details. No page was visited.',
    indicators: ['https://parcel-fee-redelivery[.]com/track'],
    moderationNotes:
      'Demonstration moderation state: marked Corroborated in this synthetic dataset. No real moderator cross-check or pattern confirmation occurred.',
    lanes: lanesFor('an SMS asked for a small redelivery fee via an external tracking link', [
      'https://parcel-fee-redelivery[.]com/track',
    ]),
  },
  {
    id: 'CR-2026-0829',
    title: 'Urgent bank KYC expiry suspension alert',
    category: 'Impersonation',
    submissionType: 'SMS',
    dateLabel: 'Dec 22, 2026',
    daysAgo: 2,
    status: 'Under Review',
    similarCount: 9,
    language: 'Bilingual',
    region: 'Delhi NCR',
    description:
      'Synthetic submission: a message impersonating a retail bank warned that account access would be frozen within 24 hours unless KYC was updated.',
    evidence:
      'Synthetic evidence summary: the sender header and account reference would be redacted before community display.',
    indicators: ['https://kyc-update-alert[.]info/verify'],
    moderationNotes:
      'Demonstration moderation state: listed as Under Review in this synthetic dataset. No real review is in progress.',
    lanes: lanesFor('an SMS claimed a bank account would be frozen unless KYC was updated', [
      'https://kyc-update-alert[.]info/verify',
    ]),
  },
  {
    id: 'CR-2026-0821',
    title: 'Marketplace buyer QR-code refund lure',
    category: 'Financial Fraud',
    submissionType: 'Phone Call',
    dateLabel: 'Dec 21, 2026',
    daysAgo: 3,
    status: 'Unverified',
    similarCount: 6,
    language: 'Hindi',
    region: 'Karnataka',
    description:
      'Synthetic submission: a caller posing as a marketplace buyer asked a seller to scan a QR code and enter a UPI PIN to receive payment.',
    evidence:
      'Synthetic evidence summary: the caller identity would be masked; only a short payload reference is recorded in this fixture.',
    indicators: ['QR-Payload-Hash: 8f2a…91c4'],
    moderationNotes: 'Awaiting synthetic moderator review in this demonstration dataset.',
    lanes: lanesFor('a caller asked a seller to scan a QR code and enter a UPI PIN to receive money', [
      'QR-Payload-Hash: 8f2a…91c4',
    ]),
  },
  {
    id: 'CR-2026-0814',
    title: 'Lookalike utility disconnection payment portal',
    category: 'Phishing',
    submissionType: 'Website / URL',
    dateLabel: 'Dec 20, 2026',
    daysAgo: 4,
    status: 'Corroborated',
    similarCount: 8,
    language: 'English',
    region: 'Maharashtra',
    description:
      'Synthetic submission: a website was described as mimicking a regional electricity provider and threatening disconnection within 2 hours.',
    evidence:
      'Synthetic evidence summary: account query parameters were stripped; the domain sample is defanged. No site was opened.',
    indicators: ['pay-verify-billing[.]net'],
    moderationNotes:
      'Demonstration moderation state: marked Corroborated in this synthetic dataset. No real moderator cross-check or pattern confirmation occurred.',
    lanes: lanesFor('a website mimicked an electricity provider and threatened disconnection', [
      'pay-verify-billing[.]net',
    ]),
  },
  {
    id: 'CR-2026-0802',
    title: 'Guaranteed weekly crypto yield group invite',
    category: 'Investment Scams',
    submissionType: 'Email',
    dateLabel: 'Dec 17, 2026',
    daysAgo: 7,
    status: 'Under Review',
    similarCount: 5,
    language: 'English',
    region: 'Tamil Nadu',
    description:
      'Synthetic submission: an email invited recipients to a private trading portal promising fixed 18% weekly returns.',
    evidence:
      'Synthetic evidence summary: recipient details would be removed; the portal host is shown defanged.',
    indicators: ['prime-yield-vault[.]xyz'],
    moderationNotes:
      'Demonstration moderation state: listed as Under Review in this synthetic dataset. No real review is in progress.',
    lanes: lanesFor('an email promised fixed 18% weekly returns on a private trading portal', [
      'prime-yield-vault[.]xyz',
    ]),
  },
  {
    id: 'CR-2026-0791',
    title: 'Promotional retail voucher survey link',
    category: 'Other',
    submissionType: 'Website / URL',
    dateLabel: 'Dec 12, 2026',
    daysAgo: 12,
    status: 'Rejected',
    similarCount: 1,
    language: 'English',
    region: 'National',
    description:
      'Synthetic submission: a visitor shared a promotional email link that they believed came from a retail loyalty campaign.',
    evidence:
      'Synthetic evidence summary: only the defanged host is present in this fixture. No domain ownership or campaign legitimacy was checked.',
    indicators: ['rewards-official-example[.]com'],
    moderationNotes:
      'Demonstration moderation state: marked Rejected in this synthetic dataset. No real assessment of any campaign was made.',
    lanes: lanesFor('a promotional retail voucher survey link was reported as unexpected', [
      'rewards-official-example[.]com',
    ]),
  },
  {
    id: 'CR-2026-0780',
    title: 'Tech support invoice renewal call',
    category: 'Impersonation',
    submissionType: 'Phone Call',
    dateLabel: 'Dec 08, 2026',
    daysAgo: 16,
    status: 'Unverified',
    similarCount: 3,
    language: 'English',
    region: 'Karnataka',
    description:
      'Synthetic submission: an automated call claimed an annual software subscription would auto-renew unless cancelled via a callback number.',
    evidence:
      'Synthetic evidence summary: the callback number is masked and no personal details are included.',
    indicators: ['+1-80*-***-**94'],
    moderationNotes: 'Awaiting synthetic moderator review in this demonstration dataset.',
    lanes: lanesFor('an automated call claimed a software subscription would auto-renew', [
      '+1-80*-***-**94',
    ]),
  },
];

export const communityReportsById = new Map(communityReports.map((report) => [report.id, report]));

export function getCommunityReport(id: string | null | undefined): CommunityReport | null {
  if (!id) return null;
  return communityReportsById.get(id.trim()) ?? null;
}

// ------------------------------------------------------------
// Options (Stitch layout)
// ------------------------------------------------------------

export interface ReportFilterOption {
  value: string;
  label: string;
}

export const categoryFilterOptions: ReportFilterOption[] = [
  { value: 'all', label: 'Category: All' },
  { value: 'Financial Fraud', label: 'Financial Fraud' },
  { value: 'Job Scams', label: 'Job Scams' },
  { value: 'Delivery Scams', label: 'Delivery Scams' },
  { value: 'Phishing', label: 'Phishing' },
  { value: 'Impersonation', label: 'Impersonation' },
  { value: 'Investment Scams', label: 'Investment Scams' },
  { value: 'Other', label: 'Other' },
];

export const submissionFilterOptions: ReportFilterOption[] = [
  { value: 'all', label: 'Type: All' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WhatsApp', label: 'WhatsApp' },
  { value: 'Email', label: 'Email' },
  { value: 'Phone Call', label: 'Phone Call' },
  { value: 'Website / URL', label: 'Website / URL' },
  { value: 'Other', label: 'Other' },
];

export const statusFilterOptions: ReportFilterOption[] = [
  { value: 'all', label: 'Status: All' },
  { value: 'Unverified', label: 'Unverified' },
  { value: 'Under Review', label: 'Under Review' },
  { value: 'Corroborated', label: 'Corroborated' },
  { value: 'Rejected', label: 'Rejected' },
];

export const dateFilterOptions: ReportFilterOption[] = [
  { value: 'all', label: 'Date: All time' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
];

export const languageFilterOptions: ReportFilterOption[] = [
  { value: 'all', label: 'Language: All' },
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'Hindi' },
  { value: 'Bilingual', label: 'Bilingual' },
];

export const regionFilterOptions: ReportFilterOption[] = [
  { value: 'all', label: 'Region: All' },
  { value: 'National', label: 'National' },
  { value: 'Maharashtra', label: 'Maharashtra' },
  { value: 'Karnataka', label: 'Karnataka' },
  { value: 'Delhi NCR', label: 'Delhi NCR' },
  { value: 'Tamil Nadu', label: 'Tamil Nadu' },
];

// ------------------------------------------------------------
// Filters, sorting, stats and URL parsing
// ------------------------------------------------------------

export interface CommunityReportFilters {
  q: string;
  category: string;
  type: string;
  status: string;
  date: string;
  language: string;
  region: string;
}

export const emptyCommunityReportFilters: CommunityReportFilters = {
  q: '',
  category: 'all',
  type: 'all',
  status: 'all',
  date: 'all',
  language: 'all',
  region: 'all',
};

export type ReportSortDirection = 'newest' | 'oldest';

function allowedValues(options: ReportFilterOption[]): Set<string> {
  return new Set(options.map((option) => option.value));
}

const categoryValues = allowedValues(categoryFilterOptions);
const typeValues = allowedValues(submissionFilterOptions);
const statusValues = allowedValues(statusFilterOptions);
const dateValues = allowedValues(dateFilterOptions);
const languageValues = allowedValues(languageFilterOptions);
const regionValues = allowedValues(regionFilterOptions);

function pick(value: string | null, allowed: Set<string>): string {
  return value && allowed.has(value) ? value : 'all';
}

export function readCommunityReportFilters(params: URLSearchParams): CommunityReportFilters {
  return {
    q: params.get('q') ?? '',
    category: pick(params.get('category'), categoryValues),
    type: pick(params.get('type'), typeValues),
    status: pick(params.get('status'), statusValues),
    date: pick(params.get('date'), dateValues),
    language: pick(params.get('language'), languageValues),
    region: pick(params.get('region'), regionValues),
  };
}

export function hasActiveCommunityReportFilters(filters: CommunityReportFilters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.category !== 'all' ||
    filters.type !== 'all' ||
    filters.status !== 'all' ||
    filters.date !== 'all' ||
    filters.language !== 'all' ||
    filters.region !== 'all'
  );
}

export function filterCommunityReports(
  items: CommunityReport[],
  filters: CommunityReportFilters,
): CommunityReport[] {
  const needle = filters.q.trim().toLowerCase();
  return items.filter((report) => {
    if (needle) {
      const haystack = [report.id, report.title, report.category, ...report.indicators]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    if (filters.category !== 'all' && report.category !== filters.category) return false;
    if (filters.type !== 'all' && report.submissionType !== filters.type) return false;
    if (filters.status !== 'all' && report.status !== filters.status) return false;
    if (filters.language !== 'all' && report.language !== filters.language) return false;
    if (filters.region !== 'all' && report.region !== filters.region) return false;
    if (filters.date !== 'all') {
      const days = Number(filters.date.replace('d', ''));
      if (!Number.isFinite(days) || report.daysAgo > days) return false;
    }
    return true;
  });
}

export function parseReportSort(value: string | null): ReportSortDirection {
  return value === 'oldest' ? 'oldest' : 'newest';
}

export function sortCommunityReports(
  items: CommunityReport[],
  direction: ReportSortDirection,
): CommunityReport[] {
  const sign = direction === 'oldest' ? -1 : 1;
  return [...items].sort((a, b) => {
    const difference = (a.daysAgo - b.daysAgo) * sign;
    if (difference !== 0) return difference;
    // Same-day fixtures: newest first uses the higher report ID first (Stitch default order).
    return direction === 'oldest' ? a.id.localeCompare(b.id) : b.id.localeCompare(a.id);
  });
}

export interface CommunityReportStats {
  total: number;
  awaitingReview: number;
  underVerification: number;
  reviewed: number;
  corroborated: number;
  rejected: number;
}

export function computeCommunityReportStats(items: CommunityReport[]): CommunityReportStats {
  const corroborated = items.filter((item) => item.status === 'Corroborated').length;
  const rejected = items.filter((item) => item.status === 'Rejected').length;
  return {
    total: items.length,
    awaitingReview: items.filter((item) => item.status === 'Unverified').length,
    underVerification: items.filter((item) => item.status === 'Under Review').length,
    reviewed: corroborated + rejected,
    corroborated,
    rejected,
  };
}

// ------------------------------------------------------------
// Emerging community patterns (Stitch Pattern Clusters)
// ------------------------------------------------------------

export interface CommunityPatternCluster {
  id: string;
  status: 'Under Review' | 'Corroborated' | 'Unverified';
  title: string;
  description: string;
  submissionCount: number;
  dateRange: string;
  /** Category filter applied when "View Cluster" is pressed. */
  category: ReportCategory;
}

export const communityPatternClusters: CommunityPatternCluster[] = [
  {
    id: 'PAT-C01',
    status: 'Under Review',
    title: 'Repeated fake recruitment fee requests',
    description:
      'Multiple synthetic submissions describe messaging outreach requesting refundable registration or equipment fees for remote roles.',
    submissionCount: 14,
    dateRange: 'Dec 02 – Dec 24, 2026',
    category: 'Job Scams',
  },
  {
    id: 'PAT-C02',
    status: 'Corroborated',
    title: 'Similar parcel delivery payment messages',
    description:
      'Synthetic SMS submissions claim a held package requires a small customs or redelivery fee via an external web link.',
    submissionCount: 11,
    dateRange: 'Dec 08 – Dec 24, 2026',
    category: 'Delivery Scams',
  },
  {
    id: 'PAT-C03',
    status: 'Under Review',
    title: 'Impersonation of financial institutions',
    description:
      'Synthetic call and SMS submissions claim urgent KYC expiry or card suspension unless verified externally.',
    submissionCount: 9,
    dateRange: 'Dec 05 – Dec 22, 2026',
    category: 'Impersonation',
  },
  {
    id: 'PAT-C04',
    status: 'Unverified',
    title: 'Suspicious QR-code refund requests',
    description:
      'Synthetic submissions describe buyers on peer-to-peer marketplaces asking sellers to scan a payment QR code and enter a PIN to receive a refund.',
    submissionCount: 6,
    dateRange: 'Dec 12 – Dec 23, 2026',
    category: 'Financial Fraud',
  },
];

// ------------------------------------------------------------
// Submission form options (Stitch modal fields)
// ------------------------------------------------------------

export const submissionCategoryOptions: ReportFilterOption[] = [
  { value: 'Phishing', label: 'Phishing' },
  { value: 'Financial Fraud', label: 'Financial Fraud' },
  { value: 'Job Scams', label: 'Job Scams' },
  { value: 'Delivery Scams', label: 'Delivery Scams' },
  { value: 'Impersonation', label: 'Impersonation' },
  { value: 'Investment Scams', label: 'Investment Scams' },
  { value: 'Other', label: 'Other' },
];

export const submissionTypeOptions: ReportFilterOption[] = [
  { value: 'SMS', label: 'SMS' },
  { value: 'WhatsApp', label: 'WhatsApp' },
  { value: 'Email', label: 'Email' },
  { value: 'Phone Call', label: 'Phone Call' },
  { value: 'Website / URL', label: 'Website / URL' },
  { value: 'Other', label: 'Other' },
];

export const submissionLanguageOptions: ReportFilterOption[] = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'Hindi' },
  { value: 'Bilingual', label: 'Bilingual' },
];

export const submissionRegionOptions: ReportFilterOption[] = [
  { value: 'National', label: 'National / Unspecified' },
  { value: 'Maharashtra', label: 'Maharashtra' },
  { value: 'Karnataka', label: 'Karnataka' },
  { value: 'Delhi NCR', label: 'Delhi NCR' },
  { value: 'Tamil Nadu', label: 'Tamil Nadu' },
];

// ------------------------------------------------------------
// Screen copy
// ------------------------------------------------------------

export const communityReportsCopy = {
  title: 'Community Reports',
  description:
    'Explore anonymously shared suspicious activities and help identify emerging scam patterns.',
  demoChip: 'Demonstration Data',
  demoNotice: {
    lead: 'Demonstration preview.',
    body: 'Every report, moderation status, pattern cluster, and count on this screen is a synthetic frontend fixture. No real user submissions exist, no moderator reviewed anything, and nothing here is verified threat intelligence or proof of fraud.',
  },
  header: {
    submissionsSuffix: ' community submissions (Demo)',
    snapshotPrefix: 'Demo snapshot: ',
    snapshotTime: 'Dec 24, 2026 · 14:40 UTC',
    submitLabel: 'Submit a Report',
  },
  overview: {
    ariaLabel: 'Community overview',
    total: { title: 'Total Reports', tag: 'Demo', caption: 'Anonymized community records' },
    awaiting: {
      title: 'Awaiting Review',
      tag: 'Unverified',
      caption: 'Not yet evaluated by moderators',
    },
    verification: {
      title: 'Under Verification',
      tag: 'In Review',
      caption: 'Being checked for corroboration',
    },
    reviewed: { title: 'Reviewed Reports', tag: 'Demo' },
  },
  filters: {
    ariaLabel: 'Search and filter community reports',
    searchAriaLabel: 'Search community reports',
    searchPlaceholder: 'Search report ID, pattern title, category, or redacted indicator...',
    selectAriaLabels: {
      category: 'Report Category',
      type: 'Submission Type',
      status: 'Review Status',
      date: 'Date Range',
      language: 'Language',
      region: 'Region',
    },
    notice:
      'Community-submitted reports only. Unverified submissions are not verified Threat Intelligence or Scam Alerts.',
    countPrefix: 'Showing ',
    countMiddle: ' of ',
    countSuffix: ' reports',
    clearFiltersLabel: 'Clear filters',
    sortLabel: 'Sort:',
    sortAriaLabel: 'Sort community reports',
    sortNewest: 'Newest first',
    sortOldest: 'Oldest first',
    emptyHeading: 'No matching community reports',
    emptyBody: 'Try adjusting your search terms or clearing active filters.',
    resetFiltersLabel: 'Reset filters',
  },
  records: {
    sectionAriaLabel: 'Community reports list',
    tableCaption: 'Synthetic community report demonstration records',
    cardsAriaLabel: 'Community report cards (synthetic demonstration)',
    columns: {
      id: 'Report ID',
      title: 'Report Title / Pattern',
      category: 'Category',
      type: 'Submission Type',
      date: 'Reported Date',
      status: 'Review Status',
      similar: 'Similar',
      action: 'Action',
    },
    sortDateAsc: 'Sort reported date ascending (oldest first)',
    sortDateDesc: 'Sort reported date descending (newest first)',
    viewLabel: 'View Report',
    viewingLabel: 'Viewing',
    viewAriaPrefix: 'View community report ',
    updatedPrefix: 'Reported ',
    similarSuffix: ' similar',
  },
  details: {
    ariaLabel: 'Community report detail',
    reportAbuseLabel: 'Report Abuse',
    abuseToast:
      'Demonstration preview: report flagged locally only — nothing was sent to moderators.',
    closeLabel: 'Close',
    metadataLabels: {
      category: 'Scam Category',
      type: 'Submission Type',
      date: 'Reported Date',
      similar: 'Similar Community Reports',
    },
    similarSuffix: ' anonymized reports (Demo)',
    descriptionHeading: 'Report Description (User-Submitted Claim)',
    evidenceHeading: 'Anonymized Evidence Summary',
    indicatorsHeading: 'Extracted Suspicious Indicators',
    moderationHeading: 'Moderation Notes (Independent Review)',
    lanesHeading: 'Evidence Lanes',
    laneLabels: {
      observedFacts: 'Observed Facts',
      analytical: 'Analytical Observations (Synthetic)',
      external: 'External Verified Intelligence',
      community: 'Unverified Community Claims',
    },
  },
  patterns: {
    ariaLabel: 'Emerging community patterns',
    heading: 'Emerging Community Patterns',
    subtitle:
      'Anonymized clusters of similar user submissions. Report volume alone does not prove fraud.',
    badge: 'Demonstration Pattern Clusters',
    submissionsSuffix: ' submissions (Demo) · ',
    viewLabel: 'View Cluster',
    viewAriaPrefix: 'View cluster for ',
  },
  privacy: {
    ariaLabel: 'Privacy and trust notice',
    heading: 'Privacy & Community Trust Standards',
    items: [
      'Personal information is redacted before public display.',
      'Reports remain Unverified until reviewed by moderators.',
      'Community reports are not automatically treated as confirmed threats.',
      'Corroborated reports do not automatically become verified external intelligence.',
      'Users can report incorrect or abusive submissions from any report detail view.',
    ],
  },
  submission: {
    modalTitle: 'Submit a Community Report',
    intro:
      'Synthetic community claims are marked Unverified. Do not describe a submission as a confirmed scam.',
    localOnlyNote:
      'Demonstration preview: this form is local-only. Submitting does not send, store, queue, or publish anything, and no moderator will see it.',
    fields: {
      category: 'Report Category',
      type: 'Incident Type',
      description: 'Suspicious Message or Activity Description',
      descriptionPlaceholder:
        'Describe the suspicious pattern without including your personal account numbers or private identifiers...',
      indicator: 'Optional URL / Phone / Email',
      indicatorPlaceholder: 'e.g., https://example[.]net or +91-98...',
      attachment: 'Optional Evidence Attachment',
      language: 'Preferred Language',
      region: 'Optional Region',
    },
    descriptionRequired: 'Enter a short description of the suspicious pattern.',
    anonymousTitle: 'Anonymous Submission',
    anonymousBody: 'Your name and workspace identity are never shown publicly.',
    consentLead: 'Privacy & Consent Notice:',
    consentBody:
      ' Only the anonymized scam pattern and redacted indicators are shared with the community. Submissions are marked ',
    consentBodyStrong: 'Unverified',
    consentBodyEnd: ' until reviewed.',
    consentCheckbox:
      'I confirm personal information has been removed and want to submit this report.',
    publicTitle: 'What will be shown publicly (redaction preview)',
    publicFields: [
      'Report category and incident type',
      'Redacted description (phone numbers, emails, links and account-like numbers masked)',
      'Defanged indicator (if provided)',
      'Preferred language and region',
      'Anonymous handle only — no reporter identity',
    ],
    publicDescriptionLabel: 'Redacted description preview',
    publicDescriptionEmpty:
      'Your description will appear here with phone numbers, emails, links and long numbers masked.',
    publicIndicatorLabel: 'Redacted indicator preview',
    publicIndicatorEmpty: 'No indicator supplied.',
    attachmentNote: 'Evidence file is listed by name only in this preview and is not uploaded.',
    attachmentSelectedPrefix: 'Selected locally (not uploaded): ',
    clearLabel: 'Clear Form',
    cancelLabel: 'Cancel',
    submitLabel: 'Submit Report',
    submitDisabledHint: 'Confirm the redaction statement to enable submission.',
    successTitle: 'Report draft not transmitted',
    successBody:
      'This is a local demonstration only. Nothing was sent, stored, queued, or shared with any moderation team. In the full product a report would be marked Unverified until reviewed.',
    successPreviewTitle: 'Redacted preview that would be shown',
    doneLabel: 'Close',
    successToast: 'Demonstration preview only — no report was sent, stored, or submitted.',
    clearedToast: 'Report form cleared locally.',
  },
} as const;
