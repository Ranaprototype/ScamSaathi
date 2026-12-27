/**
 * Typed synthetic demonstration data for the Threat Intelligence screen.
 *
 * Every advisory, indicator, severity, status, source, and timestamp here is a frontend
 * demonstration fixture. No external advisory catalog, registry, threat feed, or verification
 * service is connected. Evidence lanes stay separate:
 *   - Observed Facts: masked fixture fields only
 *   - Analytical Observations: clearly labelled synthetic illustrations
 *   - External Verified Intelligence: not queried; no external source is cited
 *   - Unverified Community Claims: unverified; never treated as confirmed or as proof of fraud
 *
 * Final risk classifications (where shown elsewhere in the product) are limited to High Risk,
 * Suspicious, Inconclusive, and Low Evidence of Risk. The High/Elevated/Moderate/Low values on
 * this screen are the approved Stitch indicator-severity scale, not final risk classifications.
 */

import type { RiskClassification } from '@/data/demoOverview';

export type ThreatSeverity = 'High' | 'Elevated' | 'Moderate' | 'Low';
export type ThreatStatus = 'Active' | 'Pending Verification' | 'Outdated';
export type ThreatSource =
  | 'Synthetic Advisory Fixture'
  | 'Synthetic Indicator Fixture'
  | 'Synthetic Workspace Note'
  | 'Unverified Community Claim';
export type ThreatCategory =
  | 'Phishing'
  | 'Financial Fraud'
  | 'Impersonation'
  | 'Job Scams'
  | 'Delivery Scams'
  | 'Credential Theft';
export type IndicatorType = 'Domain' | 'URL' | 'Phone Number' | 'Email' | 'IP Address';

export interface RelatedInvestigationRef {
  id: string;
  label: string;
  /** Only approved final risk classifications may be attached to related-record references. */
  risk: RiskClassification;
}

export interface ThreatAdvisory {
  id: string;
  name: string;
  category: ThreatCategory;
  indicator: string;
  indicatorType: IndicatorType;
  severity: ThreatSeverity;
  source: ThreatSource;
  status: ThreatStatus;
  /** Synthetic fixture age used for date filters, recency stats, and Updated sorting. */
  ageHours: number;
  lastUpdatedLabel: string;
  firstObservedLabel: string;
  referenceTimeLabel: string;
  description: string;
  indicators: string[];
  observedFacts: string;
  analyticalObservations: string;
  supportingEvidence: string;
  externalIntelligence: string;
  communityClaims: string;
  sourceReferences: string;
  actions: string[];
  relatedInvestigations: RelatedInvestigationRef[];
}

export const threatAdvisories: ThreatAdvisory[] = [
  {
    id: 'ADV-2026-0412',
    name: 'Utility Disconnection Billing Phishing',
    category: 'Phishing',
    indicator: 'pay-verify-billing[.]net',
    indicatorType: 'Domain',
    severity: 'High',
    source: 'Synthetic Indicator Fixture',
    status: 'Active',
    ageHours: 0.3,
    lastUpdatedLabel: '18m ago',
    firstObservedLabel: 'Dec 18, 2026 (Demo)',
    referenceTimeLabel: 'Dec 24, 2026 · 14:12 UTC (Demo)',
    description:
      'Synthetic demonstration advisory illustrating lookalike utility billing domains paired with SMS disconnection pressure that asks for card and PIN entry. No live page, domain, or campaign was observed.',
    indicators: ['pay-verify-billing[.]net', 'https://pay-verify-billing[.]net/login'],
    observedFacts:
      'Observed fixture fields: a masked domain indicator, a related login URL sample, and a submitted-artifact reference. No registration date, page content, or DNS record was collected.',
    analyticalObservations:
      'Illustrative pattern only: urgency messaging combined with a billing-themed hostname is a common phishing template. No automated or human analysis was performed.',
    supportingEvidence:
      'Synthetic fixture note only. No page capture, registrar lookup, or signature match exists for this demonstration record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Indicator Fixture. No real advisory source or reference identifier is cited.',
    actions: [
      'Block or avoid navigating to lookalike billing domains.',
      'Verify utility account balances only through official provider apps or portals.',
      'Do not enter card PINs or OTPs on third-party payment pages.',
    ],
    relatedInvestigations: [
      { id: 'INV-2026-0418', label: 'Utility portal demo record', risk: 'High Risk' },
    ],
  },
  {
    id: 'ADV-2026-0409',
    name: 'Fake Courier Customs Clearance Link',
    category: 'Delivery Scams',
    indicator: 'https://parcel-fee-redelivery[.]com/track',
    indicatorType: 'URL',
    severity: 'High',
    source: 'Synthetic Advisory Fixture',
    status: 'Active',
    ageHours: 2,
    lastUpdatedLabel: '2h ago',
    firstObservedLabel: 'Dec 15, 2026 (Demo)',
    referenceTimeLabel: 'Dec 24, 2026 · 12:30 UTC (Demo)',
    description:
      'Synthetic demonstration advisory illustrating SMS notices that claim a parcel is held pending a small redelivery fee and lead to a credential-harvesting checkout page. No real message, URL, or courier was contacted.',
    indicators: ['https://parcel-fee-redelivery[.]com/track', 'parcel-fee-redelivery[.]com'],
    observedFacts:
      'Observed fixture fields: a masked courier-fee URL sample and its public host placeholder. No page was opened, redirected, or inspected.',
    analyticalObservations:
      'Illustrative pattern only: small fee amounts can act as a low-friction pretext for payment-card entry. Demonstration content, not a finding.',
    supportingEvidence:
      'Synthetic fixture note only. No advisory bulletin, URL capture, or isolated inspection exists for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Advisory Fixture. No real advisory source or reference identifier is cited.',
    actions: [
      'Check tracking numbers directly on the official courier website.',
      'Never pay redelivery fees through unsolicited SMS links.',
    ],
    relatedInvestigations: [
      { id: 'INV-2026-0394', label: 'Courier fee redelivery record', risk: 'High Risk' },
      { id: 'INV-2026-0361', label: 'Earlier parcel-fee record', risk: 'High Risk' },
    ],
  },
  {
    id: 'ADV-2026-0405',
    name: 'Executive Wire Transfer Impersonation',
    category: 'Impersonation',
    indicator: 'accounts-payable-desk[@]corp-verify-mail[.]org',
    indicatorType: 'Email',
    severity: 'Elevated',
    source: 'Synthetic Workspace Note',
    status: 'Active',
    ageHours: 5,
    lastUpdatedLabel: '5h ago',
    firstObservedLabel: 'Dec 11, 2026 (Demo)',
    referenceTimeLabel: 'Dec 24, 2026 · 09:45 UTC (Demo)',
    description:
      'Synthetic demonstration advisory illustrating lookalike corporate finance email addresses used to request urgent vendor bank-detail changes or wire transfers. No real mailbox, domain, or message was accessed.',
    indicators: [
      'accounts-payable-desk[@]corp-verify-mail[.]org',
      'corp-verify-mail[.]org',
    ],
    observedFacts:
      'Observed fixture fields: a masked sender address sample and a lookalike domain placeholder. No email headers or authentication results were retrieved.',
    analyticalObservations:
      'Illustrative pattern only: confidentiality and urgency wording can pressure staff to bypass dual-approval finance workflows. Demonstration content only.',
    supportingEvidence:
      'Synthetic fixture note only. No header analysis, sender-authentication check, or registration lookup exists for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Workspace Note. No real advisory source or reference identifier is cited.',
    actions: [
      'Confirm any bank-account change request via an out-of-band phone call.',
      'Flag external lookalike domains in mail gateway rules.',
    ],
    relatedInvestigations: [
      { id: 'INV-2026-0415', label: 'Spoofed email demo record', risk: 'High Risk' },
    ],
  },
  {
    id: 'ADV-2026-0398',
    name: 'Prepaid Task & Remote Job Deposit Fraud',
    category: 'Job Scams',
    indicator: '+91-98200-****2',
    indicatorType: 'Phone Number',
    severity: 'Elevated',
    source: 'Synthetic Advisory Fixture',
    status: 'Active',
    ageHours: 25,
    lastUpdatedLabel: '1d ago',
    firstObservedLabel: 'Dec 04, 2026 (Demo)',
    referenceTimeLabel: 'Dec 23, 2026 · 16:00 UTC (Demo)',
    description:
      'Synthetic demonstration advisory illustrating unsolicited job outreach that promises daily payouts for simple tasks, then asks for escalating deposits before earnings can be withdrawn. No real phone number, message thread, or payment flow was accessed.',
    indicators: ['+91-98200-****2'],
    observedFacts:
      'Observed fixture fields: a masked phone-number placeholder. No call records, messages, or complaints were collected.',
    analyticalObservations:
      'Illustrative pattern only: small initial payouts can be used to build false trust before larger deposit requests. Demonstration content only.',
    supportingEvidence:
      'Synthetic fixture note only. No consumer complaint records or payment documentation exist for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Advisory Fixture. No real advisory source or reference identifier is cited.',
    actions: [
      'Legitimate employers do not require upfront deposits to release wages.',
      'Stop contact and preserve message logs if funds were requested.',
    ],
    relatedInvestigations: [
      { id: 'INV-2026-0318', label: 'Masked sender number record', risk: 'Suspicious' },
      { id: 'INV-2026-0417', label: 'Callback demo record', risk: 'Suspicious' },
    ],
  },
  {
    id: 'ADV-2026-0391',
    name: 'Credential Harvesting Reverse-Proxy Host',
    category: 'Credential Theft',
    indicator: '198.51.100[.]42',
    indicatorType: 'IP Address',
    severity: 'High',
    source: 'Synthetic Indicator Fixture',
    status: 'Active',
    ageHours: 72,
    lastUpdatedLabel: '3d ago',
    firstObservedLabel: 'Nov 29, 2026 (Demo)',
    referenceTimeLabel: 'Dec 21, 2026 · 11:20 UTC (Demo)',
    description:
      'Synthetic demonstration advisory illustrating a documentation-range IP placeholder (RFC 5737) used to represent a reverse-proxy login page concept. No host was contacted, scanned, or observed.',
    indicators: ['198.51.100[.]42'],
    observedFacts:
      'Observed fixture fields: an RFC 5737 documentation IP placeholder. No network traffic, TLS certificate, or HTTP behavior was observed.',
    analyticalObservations:
      'Illustrative pattern only: a relay that proxies a spoofed sign-in page could intercept session cookies or one-time passwords. Demonstration content only.',
    supportingEvidence:
      'Synthetic fixture note only. No certificate fingerprinting, relay capture, or host telemetry exists for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Indicator Fixture. No real advisory source or reference identifier is cited.',
    actions: [
      'Use phishing-resistant passkeys/FIDO2 authentication where supported.',
      'Revoke active sessions immediately if credentials were entered on a lookalike page.',
    ],
    relatedInvestigations: [],
  },
  {
    id: 'ADV-2026-0384',
    name: 'High-Yield Crypto Doubling Portal',
    category: 'Financial Fraud',
    indicator: 'prime-yield-vault[.]xyz',
    indicatorType: 'Domain',
    severity: 'Elevated',
    source: 'Synthetic Workspace Note',
    status: 'Pending Verification',
    ageHours: 144,
    lastUpdatedLabel: '6d ago',
    firstObservedLabel: 'Dec 17, 2026 (Demo)',
    referenceTimeLabel: 'Pending verification (Demo)',
    description:
      'Synthetic demonstration advisory illustrating an investment portal that promises guaranteed weekly returns on digital-asset deposits. No portal was visited, and no return logs or transactions were reviewed.',
    indicators: ['prime-yield-vault[.]xyz'],
    observedFacts:
      'Observed fixture fields: a masked domain placeholder. No registration data, website content, or transaction records were collected.',
    analyticalObservations:
      'Illustrative pattern only: guaranteed-return claims are a common investment-fraud lure. This synthetic record is marked Pending Verification in the fixture.',
    supportingEvidence:
      'Synthetic fixture note only. No page capture, infrastructure link, or secondary confirmation exists for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved; this fixture is pending verification and is not presented as confirmed.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Workspace Note. No real advisory source or reference identifier is cited.',
    actions: [
      'Treat guaranteed-return investment offers as risky until independently verified.',
      'Avoid connecting self-custody wallets to unverified portals.',
    ],
    relatedInvestigations: [],
  },
  {
    id: 'ADV-2026-0372',
    name: 'KYC Expiry Bank Account Suspension SMS',
    category: 'Phishing',
    indicator: 'https://kyc-update-alert[.]info/verify',
    indicatorType: 'URL',
    severity: 'Moderate',
    source: 'Unverified Community Claim',
    status: 'Pending Verification',
    ageHours: 288,
    lastUpdatedLabel: '12d ago',
    firstObservedLabel: 'Dec 10, 2026 (Demo)',
    referenceTimeLabel: 'Pending verification (Demo)',
    description:
      'Synthetic demonstration advisory illustrating a bank-KYC suspension SMS lure that directs recipients to an external web form. Seeded from an unverified community-style claim; no message, bank, or endpoint was contacted.',
    indicators: ['https://kyc-update-alert[.]info/verify'],
    observedFacts:
      'Observed fixture fields: a masked URL placeholder and an unverified community-style source label. No sender, bank relationship, or URL metadata was checked.',
    analyticalObservations:
      'Illustrative pattern only: account-suspension warnings can pressure recipients to re-submit identity details quickly. This claim remains unconfirmed.',
    supportingEvidence:
      'Synthetic fixture note only. No archived URL metadata, feed synchronization, or external evidence exists for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'Seeded from an unverified synthetic community-style claim. It is not confirmed, has not been reviewed, and is never treated as proof of fraud or used as a volume signal.',
    sourceReferences:
      'Synthetic demonstration origin: Unverified Community Claim. No real advisory source or reference identifier is cited.',
    actions: [
      'Update KYC details only inside official banking apps or branch offices.',
      'Do not open links in unexpected account-suspension messages.',
    ],
    relatedInvestigations: [],
  },
  {
    id: 'ADV-2026-0340',
    name: 'Legacy Tax Refund Portal Spoof',
    category: 'Impersonation',
    indicator: 'tax-refund-claim-2025[.]org',
    indicatorType: 'Domain',
    severity: 'Low',
    source: 'Synthetic Advisory Fixture',
    status: 'Outdated',
    ageHours: 1152,
    lastUpdatedLabel: '48d ago',
    firstObservedLabel: 'Oct 14, 2026 (Demo)',
    referenceTimeLabel: 'Nov 06, 2026 · 08:15 UTC (Demo)',
    description:
      'Synthetic demonstration advisory illustrating a seasonal tax-refund impersonation domain concept. No domain was resolved, and no historic DNS or sinkhole data exists for this record.',
    indicators: ['tax-refund-claim-2025[.]org'],
    observedFacts:
      'Observed fixture fields: a masked domain placeholder marked Outdated in the fixture. No DNS lookup, archive record, or historical capture was performed.',
    analyticalObservations:
      'Illustrative pattern only: seasonal tax-refund themes can recur even when a sample is marked Outdated. Demonstration content only.',
    supportingEvidence:
      'Synthetic fixture note only. No sinkhole confirmation or historical DNS evidence exists for this record.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    sourceReferences:
      'Synthetic demonstration origin: Synthetic Advisory Fixture. No real advisory source or reference identifier is cited.',
    actions: ['Reference only for historical investigation correlation in this demonstration.'],
    relatedInvestigations: [],
  },
];

export const advisoriesById = new Map(threatAdvisories.map((item) => [item.id, item]));

export function getAdvisoryById(id: string | null | undefined): ThreatAdvisory | null {
  if (!id) return null;
  return advisoriesById.get(id.trim()) ?? null;
}

// ------------------------------------------------------------
// Filter options (Stitch layout, honest synthetic source labels)
// ------------------------------------------------------------

export interface FilterOption {
  value: string;
  label: string;
}

export const categoryOptions: FilterOption[] = [
  { value: 'all', label: 'Category: All' },
  { value: 'Phishing', label: 'Phishing' },
  { value: 'Financial Fraud', label: 'Financial Fraud' },
  { value: 'Impersonation', label: 'Impersonation' },
  { value: 'Job Scams', label: 'Job Scams' },
  { value: 'Delivery Scams', label: 'Delivery Scams' },
  { value: 'Credential Theft', label: 'Credential Theft' },
];

export const indicatorTypeOptions: FilterOption[] = [
  { value: 'all', label: 'Indicator: All' },
  { value: 'Domain', label: 'Domain' },
  { value: 'URL', label: 'URL' },
  { value: 'Phone Number', label: 'Phone Number' },
  { value: 'Email', label: 'Email' },
  { value: 'IP Address', label: 'IP Address' },
];

export const severityFilterOptions: FilterOption[] = [
  { value: 'all', label: 'Severity: All' },
  { value: 'High', label: 'High' },
  { value: 'Elevated', label: 'Elevated' },
  { value: 'Moderate', label: 'Moderate' },
  { value: 'Low', label: 'Low' },
];

export const statusFilterOptions: FilterOption[] = [
  { value: 'all', label: 'Status: All' },
  { value: 'Active', label: 'Active' },
  { value: 'Pending Verification', label: 'Pending Verification' },
  { value: 'Outdated', label: 'Outdated' },
];

export const sourceFilterOptions: FilterOption[] = [
  { value: 'all', label: 'Source: All' },
  { value: 'Synthetic Advisory Fixture', label: 'Synthetic Advisory Fixture' },
  { value: 'Synthetic Indicator Fixture', label: 'Synthetic Indicator Fixture' },
  { value: 'Synthetic Workspace Note', label: 'Synthetic Workspace Note' },
  { value: 'Unverified Community Claim', label: 'Unverified Community Claim' },
];

export const dateFilterOptions: FilterOption[] = [
  { value: 'all', label: 'Date: All time' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
];

// ------------------------------------------------------------
// Filtering, sorting, stats, URL-state parsing
// ------------------------------------------------------------

export interface ThreatFilters {
  q: string;
  category: string;
  type: string;
  severity: string;
  status: string;
  source: string;
  date: string;
}

export const emptyThreatFilters: ThreatFilters = {
  q: '',
  category: 'all',
  type: 'all',
  severity: 'all',
  status: 'all',
  source: 'all',
  date: 'all',
};

export type ThreatSortKey = 'id' | 'name' | 'severity' | 'updated';
export type SortDirection = 'asc' | 'desc';

export interface ThreatSort {
  key: ThreatSortKey;
  dir: SortDirection;
}

function optionValues(options: FilterOption[]): Set<string> {
  return new Set(options.map((option) => option.value));
}

const categoryValues = optionValues(categoryOptions);
const indicatorTypeValues = optionValues(indicatorTypeOptions);
const severityValues = optionValues(severityFilterOptions);
const statusValues = optionValues(statusFilterOptions);
const sourceValues = optionValues(sourceFilterOptions);
const dateValues = optionValues(dateFilterOptions);

function pickOption(value: string | null, allowed: Set<string>): string {
  return value && allowed.has(value) ? value : 'all';
}

/** Reads search params defensively; invalid values fall back to their "all" defaults. */
export function readThreatFilters(params: URLSearchParams): ThreatFilters {
  return {
    q: params.get('q') ?? '',
    category: pickOption(params.get('category'), categoryValues),
    type: pickOption(params.get('type'), indicatorTypeValues),
    severity: pickOption(params.get('severity'), severityValues),
    status: pickOption(params.get('status'), statusValues),
    source: pickOption(params.get('source'), sourceValues),
    date: pickOption(params.get('date'), dateValues),
  };
}

export function hasActiveThreatFilters(filters: ThreatFilters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.category !== 'all' ||
    filters.type !== 'all' ||
    filters.severity !== 'all' ||
    filters.status !== 'all' ||
    filters.source !== 'all' ||
    filters.date !== 'all'
  );
}

export function filterThreatAdvisories(
  items: ThreatAdvisory[],
  filters: ThreatFilters,
): ThreatAdvisory[] {
  const needle = filters.q.trim().toLowerCase();
  return items.filter((item) => {
    if (needle) {
      const haystack = [
        item.id,
        item.name,
        item.indicator,
        item.indicatorType,
        item.category,
        item.source,
        ...item.indicators,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    if (filters.category !== 'all' && item.category !== filters.category) return false;
    if (filters.type !== 'all' && item.indicatorType !== filters.type) return false;
    if (filters.severity !== 'all' && item.severity !== filters.severity) return false;
    if (filters.status !== 'all' && item.status !== filters.status) return false;
    if (filters.source !== 'all' && item.source !== filters.source) return false;
    if (filters.date !== 'all') {
      const days = Number(filters.date.replace('d', ''));
      if (!Number.isFinite(days) || item.ageHours > days * 24) return false;
    }
    return true;
  });
}

const severityRank: Record<ThreatSeverity, number> = {
  Low: 1,
  Moderate: 2,
  Elevated: 3,
  High: 4,
};

export function parseThreatSort(value: string | null): ThreatSort | null {
  if (!value) return null;
  const match = /^(id|name|severity|updated)_(asc|desc)$/.exec(value);
  if (!match) return null;
  return { key: match[1] as ThreatSortKey, dir: match[2] as SortDirection };
}

export function formatThreatSort(sort: ThreatSort | null): string | null {
  return sort ? `${sort.key}_${sort.dir}` : null;
}

export function sortThreatAdvisories(
  items: ThreatAdvisory[],
  sort: ThreatSort | null,
): ThreatAdvisory[] {
  if (!sort) return items;
  const direction = sort.dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    let difference = 0;
    if (sort.key === 'id') difference = a.id.localeCompare(b.id);
    else if (sort.key === 'name') difference = a.name.localeCompare(b.name);
    else if (sort.key === 'severity') difference = severityRank[a.severity] - severityRank[b.severity];
    else {
      // Updated: ascending means oldest first; descending means newest first.
      difference = b.ageHours - a.ageHours;
    }
    if (difference === 0) difference = a.id.localeCompare(b.id);
    return difference * direction;
  });
}

export interface IntelligenceStats {
  total: number;
  active: number;
  recentlyUpdated: number;
  pendingVerification: number;
}

export function computeIntelligenceStats(items: ThreatAdvisory[]): IntelligenceStats {
  return {
    total: items.length,
    active: items.filter((item) => item.status === 'Active').length,
    recentlyUpdated: items.filter((item) => item.ageHours < 24).length,
    pendingVerification: items.filter((item) => item.status === 'Pending Verification').length,
  };
}

// ------------------------------------------------------------
// Intelligence source/lane status rows (honest unavailable external lane)
// ------------------------------------------------------------

export interface IntelligenceSourceRow {
  id: string;
  title: string;
  badge: string;
  description: string;
  status: string;
  statusTone: 'demo' | 'muted';
  syncLabel: string;
}

export const intelligenceSourceRows: IntelligenceSourceRow[] = [
  {
    id: 'observed-facts',
    title: 'Observed Facts',
    badge: 'Synthetic Workspace Records',
    description:
      'Submitted artifact fields and masked metadata shown in these demonstration advisories; nothing was collected or observed from a live system.',
    status: 'Demo Snapshot',
    statusTone: 'demo',
    syncLabel: 'Last sync: —',
  },
  {
    id: 'analytical-observations',
    title: 'Analytical Observations',
    badge: 'Synthetic Illustration',
    description:
      'Illustrative indicators and classifications generated for this frontend demo; no automated or human analysis was performed.',
    status: 'Demo Snapshot',
    statusTone: 'demo',
    syncLabel: 'Last sync: —',
  },
  {
    id: 'external-verified-intelligence',
    title: 'External Verified Intelligence',
    badge: 'External Advisory Lane',
    description:
      'No external advisory catalog, registry, or threat feed is connected in this demo. No external verification was performed.',
    status: 'Not Connected',
    statusTone: 'muted',
    syncLabel: 'Last sync: —',
  },
  {
    id: 'unverified-community-claims',
    title: 'Unverified Community Claims',
    badge: 'Community Reports Lane',
    description:
      'Unverified community submissions remain on Community Reports and are never mixed with or treated as confirmed threats here.',
    status: 'Not Connected',
    statusTone: 'muted',
    syncLabel: 'Last sync: —',
  },
];

// ------------------------------------------------------------
// Screen copy
// ------------------------------------------------------------

export const threatIntelCopy = {
  title: 'Threat Intelligence',
  description:
    'Explore synthetic demonstration advisories, masked indicators, and documented scam-pattern examples.',
  demoChip: 'Demonstration Data',
  demoNotice: {
    lead: 'Demonstration preview.',
    body: 'Every advisory, indicator, severity, status, and source on this screen is a synthetic frontend fixture. No external feeds or advisory catalogs are connected, no verification or analysis was performed, and nothing here is a real-world threat finding.',
  },
  header: {
    ariaLabel: 'Threat Intelligence header',
    snapshotPrefix: 'Demo snapshot: ',
    snapshotTime: 'Dec 24, 2026 · 14:30 UTC',
    refreshLabel: 'Refresh',
    exportLabel: 'Export',
    refreshToast:
      'Demonstration preview: the catalog is a static synthetic snapshot, so nothing was refreshed.',
    exportToast: 'Demonstration preview: export is unavailable, so no file was generated.',
  },
  overview: {
    ariaLabel: 'Intelligence overview',
    cells: {
      total: {
        title: 'Total Advisories',
        tag: 'Demo',
        caption: 'Synthetic advisory & indicator records',
      },
      active: {
        title: 'Active Advisories',
        tag: 'Fixture',
        caption: 'Marked Active in this demo dataset',
      },
      recent: {
        title: 'Recently Updated',
        tag: 'Last 24h',
        caption: 'Fixture updates within 24 hours',
      },
      pending: {
        title: 'Indicators Under Review',
        tag: 'Pending',
        caption: 'Pending verification in this fixture',
      },
    },
  },
  filters: {
    ariaLabel: 'Search and filter threat intelligence',
    searchAriaLabel: 'Search domains, URLs, phone numbers, IP addresses, and advisory IDs',
    searchPlaceholder: 'Search domains, URLs, phone numbers, IP addresses, or advisory IDs...',
    selectAriaLabels: {
      category: 'Threat Category',
      type: 'Indicator Type',
      severity: 'Severity',
      status: 'Advisory Status',
      source: 'Source',
      date: 'Date Range',
    },
    notice:
      'Synthetic demonstration records only. External feeds are not connected, and unverified community claims are never treated as confirmed.',
    countPrefix: 'Showing ',
    countMiddle: ' of ',
    countSuffix: ' advisories',
    clearFiltersLabel: 'Clear filters',
    emptyHeading: 'No matching advisories found',
    emptyBody: 'Try broadening your search query or resetting one or more intelligence filters.',
    resetFiltersLabel: 'Reset filters',
  },
  records: {
    sectionAriaLabel: 'Threat intelligence records',
    tableCaption: 'Synthetic threat intelligence demonstration records',
    cardsAriaLabel: 'Threat intelligence advisory cards (synthetic demonstration)',
    columns: {
      id: 'Advisory ID',
      name: 'Threat Name',
      category: 'Category',
      indicator: 'Indicator',
      severity: 'Severity',
      source: 'Source',
      status: 'Status',
      updated: 'Updated',
      action: 'Action',
    },
    sortLabels: {
      id: 'Sort by Advisory ID',
      name: 'Sort by Threat Name',
      severity: 'Sort by Severity',
      updated: 'Sort by Updated',
    },
    inspectLabel: 'Inspect',
    inspectingLabel: 'Inspecting',
    inspectAriaPrefix: 'Inspect advisory ',
    updatedPrefix: 'Updated ',
  },
  detail: {
    ariaLabel: 'Advisory details',
    closeLabel: 'Close',
    metadataLabels: {
      category: 'Threat Category',
      severity: 'Severity',
      firstObserved: 'First Observed',
      referenceTime: 'Demo Reference Time',
    },
    descriptionHeading: 'Threat Description',
    indicatorsHeading: 'Affected Indicators',
    observedFactsHeading: 'Observed Facts',
    analyticalHeading: 'Analytical Observations (Synthetic)',
    evidenceHeading: 'Supporting Evidence',
    externalHeading: 'External Verified Intelligence',
    communityHeading: 'Unverified Community Claims',
    sourcesHeading: 'Source References',
    relatedHeading: 'Related Investigations',
    relatedEmpty: 'No related synthetic investigation is linked to this record.',
    relatedLinkPrefix: 'View ',
    relatedAriaPrefix: 'View related investigation ',
    actionsHeading: 'Recommended Protective Actions',
    copyLabel: 'Copy',
    indicatorCopiedToast: 'Masked indicator copied to clipboard.',
    indicatorCopyFailedToast: 'Copy failed — select the masked indicator text instead.',
    relatedRiskPrefix: ' · ',
  },
  sources: {
    ariaLabel: 'Intelligence sources',
    heading: 'Intelligence Sources',
    subtitle: 'Provenance status for the four evidence lanes in this demonstration preview.',
    helper: 'External live feeds disabled in demo mode',
  },
} as const;
