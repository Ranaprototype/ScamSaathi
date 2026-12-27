/**
 * Typed synthetic demonstration data for the Scam Alerts screen.
 *
 * Every alert, priority, status, source, timestamp, and metric on this screen is a labelled
 * frontend demonstration fixture. No real-time feed, advisory catalog, official notice, or
 * verification service is connected, and nothing here is a real-world warning.
 *
 * Two scales stay deliberately separate:
 *   - Priority (`High` / `Medium` / `Informational`) is the approved Stitch alert-priority scale
 *     describing protective urgency.
 *   - Risk (`High Risk` / `Suspicious` / `Inconclusive` / `Low Evidence of Risk`) is the approved
 *     final risk vocabulary shown in the detail panel. `Safe`, `No Risk`, `Verified Safe` and
 *     `Low Risk` are never used.
 *
 * The four evidence lanes stay separate everywhere: Observed Facts, Analytical Observations
 * (Synthetic), External Verified Intelligence (not queried), Unverified Community Claims
 * (never confirmed and never treated as proof of fraud).
 */

import type { RiskClassification } from '@/data/demoOverview';

export type ScamAlertPriority = 'High' | 'Medium' | 'Informational';
export type ScamAlertStatus = 'Active' | 'Updated' | 'Resolved' | 'Expired';
export type ScamAlertCategory =
  | 'Financial Scams'
  | 'Job Scams'
  | 'Delivery Scams'
  | 'Phishing'
  | 'Impersonation'
  | 'Investment Scams'
  | 'Other Threats';
export type ScamAlertSource =
  | 'Synthetic Advisory Fixture'
  | 'Synthetic Pattern Fixture'
  | 'Synthetic Workspace Note';
export type ScamAlertRegion = 'India' | 'Global' | 'North America' | 'Europe';

export interface ScamAlertRelatedLink {
  label: string;
  href: string;
}

export interface ScamAlertRelatedInvestigation {
  id: string;
  note: string;
}

export interface ScamAlert {
  id: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  category: ScamAlertCategory;
  priority: ScamAlertPriority;
  /** Approved final risk classification shown in the alert detail panel. */
  risk: RiskClassification;
  source: ScamAlertSource;
  /** Honest provenance status replacing Stitch's verification-status labels. */
  sourceStatus: string;
  status: ScamAlertStatus;
  initialUnread: boolean;
  publishedLabel: string;
  updatedLabel: string;
  /** Synthetic fixture age used by the date filter, recency stats, and default sort. */
  daysAgo: number;
  region: ScamAlertRegion;
  observedFacts: string;
  analyticalObservations: string;
  externalIntelligence: string;
  communityClaims: string;
  evidence: string[];
  indicators: string[];
  protectiveActions: string[];
  relatedLinks: ScamAlertRelatedLink[];
  relatedInvestigation: ScamAlertRelatedInvestigation | null;
}

/** Live in-memory state for an alert row (read/saved flags are local to this preview only). */
export interface ScamAlertItem extends ScamAlert {
  unread: boolean;
  saved: boolean;
}

export const DEMO_SOURCE_STATUS = 'Demo Snapshot';

export const scamAlerts: ScamAlert[] = [
  {
    id: 'SA-2026-0118',
    title: 'Fake recruitment registration fee requests',
    shortDescription:
      'Reviewed synthetic submissions describe remote data-entry offers requesting upfront registration or equipment fees through messaging apps.',
    fullDescription:
      'Synthetic demonstration alert illustrating recurring reports of remote job offers that move applicants onto messaging apps and request refundable onboarding, training, or device-verification fees before any contract is issued. No real recruiter, employer, or message was observed.',
    category: 'Job Scams',
    priority: 'High',
    risk: 'High Risk',
    source: 'Synthetic Pattern Fixture',
    sourceStatus: DEMO_SOURCE_STATUS,
    status: 'Active',
    initialUnread: true,
    publishedLabel: 'Dec 22, 2026',
    updatedLabel: 'Dec 24, 2026',
    daysAgo: 0,
    region: 'India',
    observedFacts:
      'Fixture fields only: a synthetic community-pattern reference (PAT-C01) and a defanged job-portal sample. No real message, domain record, or payment rail was observed.',
    analyticalObservations:
      'Synthetic illustration only: upfront fee requests for remote roles can be a common fraud pretext. No automated or human analysis was performed.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or official notice was contacted or matched for this record.',
    communityClaims:
      'Unverified community-style claims: synthetic submissions describe follow-up pressure and fee tiers. These claims are unconfirmed and are not proof of fraud.',
    evidence: [
      'Synthetic pattern note: linked to demonstration cluster PAT-C01 in this dataset.',
      'Synthetic fixture note: sample text requests fees before any contract is described.',
    ],
    indicators: ['[redacted-job-portal].example', 'PAT-C01 (Synthetic Pattern Fixture)'],
    protectiveActions: [
      'Verify any recruiter through the official careers page you find yourself.',
      'Never pay registration, kit, or verification deposits for an employment offer.',
      'Submit suspicious recruiter messages via New Investigation before responding.',
    ],
    relatedLinks: [
      { label: 'Community Pattern PAT-C01 (Demo cluster)', href: '/community-reports?category=Job+Scams' },
      { label: 'Threat Intelligence catalog', href: '/threat-intelligence' },
    ],
    relatedInvestigation: null,
  },
  {
    id: 'SA-2026-0117',
    title: 'Parcel delivery payment verification messages',
    shortDescription:
      'SMS lures claiming a held shipment requires a small customs or redelivery fee through an external lookalike payment link.',
    fullDescription:
      'Synthetic demonstration alert illustrating SMS messages impersonating courier services, instructing recipients to pay a minor redelivery fee to prevent parcel return. No real courier, message, or link was contacted.',
    category: 'Delivery Scams',
    priority: 'High',
    risk: 'High Risk',
    source: 'Synthetic Advisory Fixture',
    sourceStatus: DEMO_SOURCE_STATUS,
    status: 'Updated',
    initialUnread: true,
    publishedLabel: 'Dec 20, 2026',
    updatedLabel: 'Dec 24, 2026',
    daysAgo: 0,
    region: 'Global',
    observedFacts:
      'Fixture fields only: a defanged lookalike tracking URL sample and a synthetic pattern reference. No page was opened, redirected, or inspected.',
    analyticalObservations:
      'Synthetic illustration only: a small fee request paired with a tracking-style link is a common delivery-lure pattern. No analysis was performed.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or official notice was contacted or matched for this record.',
    communityClaims:
      'Unverified community-style claims: synthetic submissions describe receiving the SMS without an active order. Unconfirmed and not proof of fraud.',
    evidence: [
      'Synthetic fixture note: sample URL uses a hyphenated tracking-style path.',
      'Synthetic fixture note: sample lure requests card details for a nominal fee. No form was retrieved.',
    ],
    indicators: ['track-parcel-[redacted].example', 'PAT-C02 (Synthetic Pattern Fixture)'],
    protectiveActions: [
      'Check shipment status directly inside the official merchant or courier app.',
      'Avoid entering card or OTP details from SMS links.',
    ],
    relatedLinks: [
      { label: 'Community Pattern PAT-C02 (Demo cluster)', href: '/community-reports?category=Delivery+Scams' },
      { label: 'Threat Intelligence catalog', href: '/threat-intelligence' },
    ],
    relatedInvestigation: {
      id: 'INV-2026-0394',
      note: 'Synthetic courier-fee demonstration record',
    },
  },
  {
    id: 'SA-2026-0115',
    title: 'Bank impersonation and credential collection attempts',
    shortDescription:
      'Phone calls and SMS alerts warning of urgent KYC expiry or card suspension unless verified via an external form.',
    fullDescription:
      'Synthetic demonstration alert illustrating urgent account-suspension lures that pressure recipients into sharing banking credentials, PINs, or one-time passcodes. No bank, caller, or phone number was contacted.',
    category: 'Impersonation',
    priority: 'Medium',
    risk: 'Suspicious',
    source: 'Synthetic Advisory Fixture',
    sourceStatus: DEMO_SOURCE_STATUS,
    status: 'Active',
    initialUnread: true,
    publishedLabel: 'Dec 19, 2026',
    updatedLabel: 'Dec 22, 2026',
    daysAgo: 2,
    region: 'India',
    observedFacts:
      'Fixture fields only: a defanged KYC-style host sample and a masked sender-number placeholder. No call record, bank record, or message was observed.',
    analyticalObservations:
      'Synthetic illustration only: callers citing partial account digits can appear credible. No analysis was performed.',
    externalIntelligence:
      'Not queried. No bank, regulator, advisory catalog, or official notice was contacted or matched for this record.',
    communityClaims:
      'Unverified community-style claims: synthetic submissions describe automated voice prompts before callbacks. Unconfirmed and not proof of fraud.',
    evidence: [
      'Synthetic fixture note: no real banking data is included in this demonstration record.',
      'Synthetic fixture note: the sample lure describes KYC re-verification only.',
    ],
    indicators: ['kyc-verify-[redacted].example', 'PAT-C03 (Synthetic Pattern Fixture)'],
    protectiveActions: [
      'Hang up and call the number printed on the back of your bank card.',
      'Complete KYC updates only through official banking apps or branch visits.',
    ],
    relatedLinks: [
      { label: 'Community Pattern PAT-C03 (Demo cluster)', href: '/community-reports?category=Impersonation' },
      { label: 'Threat Intelligence catalog', href: '/threat-intelligence' },
    ],
    relatedInvestigation: {
      id: 'INV-2026-0412',
      note: 'Synthetic domain-check demonstration record',
    },
  },
  {
    id: 'SA-2026-0112',
    title: 'QR-code refund impersonation schemes',
    shortDescription:
      'Marketplace buyers asked to scan a payment QR code and enter a UPI PIN under the pretense of receiving a refund.',
    fullDescription:
      'Synthetic demonstration alert illustrating reverse-payment QR schemes on peer-to-peer marketplaces where a collect-request QR code is presented as a refund receipt. No QR payload, marketplace account, or transaction was observed.',
    category: 'Financial Scams',
    priority: 'Medium',
    risk: 'Suspicious',
    source: 'Synthetic Pattern Fixture',
    sourceStatus: DEMO_SOURCE_STATUS,
    status: 'Updated',
    initialUnread: false,
    publishedLabel: 'Dec 15, 2026',
    updatedLabel: 'Dec 21, 2026',
    daysAgo: 3,
    region: 'India',
    observedFacts:
      'Fixture fields only: a synthetic QR-payload hash placeholder. No image, payload, or payment data was captured.',
    analyticalObservations:
      'Synthetic illustration only: entering a PIN authorizes an outgoing payment, not an incoming refund. No analysis was performed.',
    externalIntelligence:
      'Not queried. No external advisory catalog, registry, feed, or official notice was contacted or matched for this record.',
    communityClaims:
      'Unverified community-style claims: synthetic submissions describe buyers posing as military or relocated professionals. Unconfirmed and not proof of fraud.',
    evidence: [
      'Synthetic fixture note: sample frame describes an edited “receive refund” prompt.',
      'Synthetic fixture note: no screenshot, transaction, or payment was reviewed.',
    ],
    indicators: ['QR-Payload-Hash: 8f2a…91c4 (synthetic sample)', 'PAT-C04 (Synthetic Pattern Fixture)'],
    protectiveActions: [
      'Never scan a QR code or enter a PIN to receive money or a refund.',
      'Keep marketplace negotiations and payments within verified platform escrow.',
    ],
    relatedLinks: [
      { label: 'Community Pattern PAT-C04 (Demo cluster)', href: '/community-reports?category=Financial+Scams' },
    ],
    relatedInvestigation: null,
  },
  {
    id: 'SA-2026-0108',
    title: 'Suspicious investment return promises',
    shortDescription:
      'Messaging groups advertising guaranteed weekly returns through unverified digital asset or trading pools.',
    fullDescription:
      'Synthetic demonstration alert illustrating high-yield investment group invitations that show fabricated dashboard balances before requesting withdrawal taxes. No group, dashboard, or transaction was observed.',
    category: 'Investment Scams',
    priority: 'Informational',
    risk: 'Inconclusive',
    source: 'Synthetic Advisory Fixture',
    sourceStatus: DEMO_SOURCE_STATUS,
    status: 'Resolved',
    initialUnread: false,
    publishedLabel: 'Dec 08, 2026',
    updatedLabel: 'Dec 18, 2026',
    daysAgo: 6,
    region: 'North America',
    observedFacts:
      'Fixture fields only: a defanged investment-pool host sample. No site, balance page, or transaction was captured.',
    analyticalObservations:
      'Synthetic illustration only: guaranteed fixed returns are a common investment-fraud red flag. No analysis was performed.',
    externalIntelligence:
      'Not queried. No regulator, advisory catalog, registry, or official notice was contacted or matched for this record.',
    communityClaims:
      'Unverified community-style claims: synthetic submissions describe admins removing users who questioned withdrawal fees. Unconfirmed and not proof of fraud.',
    evidence: [
      'Synthetic fixture note: sample claims fixed weekly returns; no settlement proof exists in the fixture.',
      'Synthetic fixture note: marked Resolved in this demonstration dataset.',
    ],
    indicators: ['yield-pool-[redacted].example'],
    protectiveActions: [
      'Verify investment platforms with the relevant financial regulator before transferring funds.',
      'Be skeptical of unsolicited group invitations promising guaranteed returns.',
    ],
    relatedLinks: [{ label: 'Threat Intelligence catalog', href: '/threat-intelligence' }],
    relatedInvestigation: null,
  },
  {
    id: 'SA-2026-0094',
    title: 'Seasonal tax portal lookalike domain campaign',
    shortDescription:
      'Email notices referencing tax rebate deadlines that link to expired lookalike filing domains.',
    fullDescription:
      'Synthetic demonstration alert archived for reference after a seasonal filing window closed and the lookalike sample domain expired. No government portal, email, or domain was contacted.',
    category: 'Phishing',
    priority: 'Informational',
    risk: 'Low Evidence of Risk',
    source: 'Synthetic Workspace Note',
    sourceStatus: DEMO_SOURCE_STATUS,
    status: 'Expired',
    initialUnread: false,
    publishedLabel: 'Nov 28, 2026',
    updatedLabel: 'Dec 10, 2026',
    daysAgo: 14,
    region: 'Europe',
    observedFacts:
      'Fixture fields only: a defanged tax-portal host sample. No domain, email, or header was retrieved.',
    analyticalObservations:
      'Synthetic illustration only: seasonal filing deadlines are a recurring phishing theme. No analysis was performed. Limited fixture evidence is not a safety verdict.',
    externalIntelligence:
      'Not queried. No tax authority, advisory catalog, registry, or official notice was contacted or matched for this record.',
    communityClaims:
      'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.',
    evidence: [
      'Synthetic fixture note: sample header analysis is described but not real.',
      'Synthetic fixture note: marked Expired in this demonstration dataset.',
    ],
    indicators: ['tax-rebate-[redacted].example'],
    protectiveActions: [
      'Bookmark official government portals directly rather than following email links.',
    ],
    relatedLinks: [{ label: 'Threat Intelligence catalog', href: '/threat-intelligence' }],
    relatedInvestigation: null,
  },
];

export function createInitialScamAlerts(): ScamAlertItem[] {
  return scamAlerts.map((alert) => ({
    ...alert,
    evidence: [...alert.evidence],
    indicators: [...alert.indicators],
    protectiveActions: [...alert.protectiveActions],
    relatedLinks: alert.relatedLinks.map((link) => ({ ...link })),
    relatedInvestigation: alert.relatedInvestigation ? { ...alert.relatedInvestigation } : null,
    unread: alert.initialUnread,
    saved: false,
  }));
}

// ------------------------------------------------------------
// Category pills and filter selects (Stitch layout)
// ------------------------------------------------------------

export interface ScamAlertOption {
  value: string;
  label: string;
}

export const alertCategoryPills: ScamAlertOption[] = [
  { value: 'all', label: 'All Alerts' },
  { value: 'Financial Scams', label: 'Financial Scams' },
  { value: 'Job Scams', label: 'Job Scams' },
  { value: 'Delivery Scams', label: 'Delivery Scams' },
  { value: 'Phishing', label: 'Phishing' },
  { value: 'Impersonation', label: 'Impersonation' },
  { value: 'Investment Scams', label: 'Investment Scams' },
  { value: 'Other Threats', label: 'Other Threats' },
];

export const alertPriorityOptions: ScamAlertOption[] = [
  { value: 'all', label: 'Priority: All' },
  { value: 'High', label: 'High' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Informational', label: 'Informational' },
];

export const alertSourceOptions: ScamAlertOption[] = [
  { value: 'all', label: 'Source: All' },
  { value: 'Synthetic Advisory Fixture', label: 'Synthetic Advisory Fixture' },
  { value: 'Synthetic Pattern Fixture', label: 'Synthetic Pattern Fixture' },
  { value: 'Synthetic Workspace Note', label: 'Synthetic Workspace Note' },
];

export const alertReadOptions: ScamAlertOption[] = [
  { value: 'all', label: 'Read Status: All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
];

export const alertDateOptions: ScamAlertOption[] = [
  { value: 'all', label: 'Date: All time' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

export const alertRegionOptions: ScamAlertOption[] = [
  { value: 'all', label: 'Region: All' },
  { value: 'India', label: 'India' },
  { value: 'Global', label: 'Global' },
  { value: 'North America', label: 'North America' },
  { value: 'Europe', label: 'Europe' },
];

export const alertStatusOptions: ScamAlertOption[] = [
  { value: 'all', label: 'Status: All' },
  { value: 'Active', label: 'Active' },
  { value: 'Updated', label: 'Updated' },
  { value: 'Resolved', label: 'Resolved' },
  { value: 'Expired', label: 'Expired' },
];

export const alertSortOptions: ScamAlertOption[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

// ------------------------------------------------------------
// Filters, sorting, stats and URL parsing
// ------------------------------------------------------------

export interface ScamAlertFilters {
  q: string;
  category: string;
  priority: string;
  source: string;
  read: string;
  date: string;
  region: string;
  status: string;
}

export const emptyScamAlertFilters: ScamAlertFilters = {
  q: '',
  category: 'all',
  priority: 'all',
  source: 'all',
  read: 'all',
  date: 'all',
  region: 'all',
  status: 'all',
};

export type ScamAlertSortDirection = 'newest' | 'oldest';

function allowedValues(options: ScamAlertOption[]): Set<string> {
  return new Set(options.map((option) => option.value));
}

const categoryValues = allowedValues(alertCategoryPills);
const priorityValues = allowedValues(alertPriorityOptions);
const sourceValues = allowedValues(alertSourceOptions);
const readValues = allowedValues(alertReadOptions);
const dateValues = allowedValues(alertDateOptions);
const regionValues = allowedValues(alertRegionOptions);
const statusValues = allowedValues(alertStatusOptions);

function pick(value: string | null, allowed: Set<string>): string {
  return value && allowed.has(value) ? value : 'all';
}

export function readScamAlertFilters(params: URLSearchParams): ScamAlertFilters {
  return {
    q: params.get('q') ?? '',
    category: pick(params.get('category'), categoryValues),
    priority: pick(params.get('priority'), priorityValues),
    source: pick(params.get('source'), sourceValues),
    read: pick(params.get('read'), readValues),
    date: pick(params.get('date'), dateValues),
    region: pick(params.get('region'), regionValues),
    status: pick(params.get('status'), statusValues),
  };
}

export function hasActiveScamAlertFilters(filters: ScamAlertFilters): boolean {
  return (
    filters.q.trim() !== '' ||
    filters.category !== 'all' ||
    filters.priority !== 'all' ||
    filters.source !== 'all' ||
    filters.read !== 'all' ||
    filters.date !== 'all' ||
    filters.region !== 'all' ||
    filters.status !== 'all'
  );
}

export function filterScamAlerts(
  items: ScamAlertItem[],
  filters: ScamAlertFilters,
): ScamAlertItem[] {
  const needle = filters.q.trim().toLowerCase();
  return items.filter((alert) => {
    if (filters.category !== 'all' && alert.category !== filters.category) return false;
    if (filters.priority !== 'all' && alert.priority !== filters.priority) return false;
    if (filters.source !== 'all' && alert.source !== filters.source) return false;
    if (filters.read === 'unread' && !alert.unread) return false;
    if (filters.read === 'read' && alert.unread) return false;
    if (filters.region !== 'all' && alert.region !== filters.region) return false;
    if (filters.status !== 'all' && alert.status !== filters.status) return false;
    if (filters.date !== 'all') {
      const days = Number(filters.date.replace('d', ''));
      if (!Number.isFinite(days) || alert.daysAgo > days) return false;
    }
    if (needle) {
      const haystack = [
        alert.id,
        alert.title,
        alert.shortDescription,
        alert.category,
        alert.source,
        ...alert.indicators,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

export function parseScamAlertSort(value: string | null): ScamAlertSortDirection {
  return value === 'oldest' ? 'oldest' : 'newest';
}

export function sortScamAlerts(
  items: ScamAlertItem[],
  direction: ScamAlertSortDirection,
): ScamAlertItem[] {
  const sign = direction === 'oldest' ? -1 : 1;
  return [...items].sort((a, b) => {
    const difference = (a.daysAgo - b.daysAgo) * sign;
    if (difference !== 0) return difference;
    // Same-day fixtures: newest first uses the original curated order (Stitch default order).
    const originalA = scamAlerts.findIndex((alert) => alert.id === a.id);
    const originalB = scamAlerts.findIndex((alert) => alert.id === b.id);
    return direction === 'oldest' ? originalB - originalA : originalA - originalB;
  });
}

export interface ScamAlertStats {
  total: number;
  unread: number;
  highPriority: number;
  updated: number;
}

export function computeScamAlertStats(items: ScamAlertItem[]): ScamAlertStats {
  return {
    total: items.length,
    unread: items.filter((alert) => alert.unread).length,
    highPriority: items.filter((alert) => alert.priority === 'High').length,
    updated: items.filter((alert) => alert.status === 'Updated').length,
  };
}

// ------------------------------------------------------------
// Alert preferences (local-only demonstration state)
// ------------------------------------------------------------

export interface ScamAlertPreferences {
  enabled: boolean;
  high: boolean;
  medium: boolean;
  informational: boolean;
  categories: Record<string, boolean>;
  language: string;
  region: string;
  inApp: boolean;
  email: boolean;
}

export const defaultScamAlertPreferences: ScamAlertPreferences = {
  enabled: true,
  high: true,
  medium: true,
  informational: true,
  categories: {
    'Financial Scams': true,
    'Job Scams': true,
    'Delivery Scams': true,
    Phishing: true,
    Impersonation: true,
    'Investment Scams': true,
    'Other Threats': true,
  },
  language: 'English',
  region: 'India',
  inApp: true,
  email: false,
};

export const preferenceLanguageOptions: ScamAlertOption[] = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'Hindi' },
  { value: 'Marathi', label: 'Marathi' },
  { value: 'Tamil', label: 'Tamil' },
];

export const preferenceRegionOptions: ScamAlertOption[] = [
  { value: 'All Regions', label: 'All Regions' },
  { value: 'India', label: 'India' },
  { value: 'Global', label: 'Global' },
  { value: 'North America', label: 'North America' },
  { value: 'Europe', label: 'Europe' },
];

// ------------------------------------------------------------
// Screen copy
// ------------------------------------------------------------

export const scamAlertsCopy = {
  title: 'Scam Alerts',
  description:
    'Stay informed about important scam warnings, emerging fraud patterns, and protective security advisories.',
  demoChip: 'Demonstration Data',
  demoNotice: {
    lead: 'Demonstration preview.',
    body: 'Every alert, priority, status, source, and timestamp on this screen is a synthetic frontend fixture. No real-time feeds, government notices, or official advisories are connected, no verification or analysis was performed, and nothing here is a real-world warning.',
  },
  header: {
    snapshotPrefix: 'Demo snapshot: ',
    snapshotTime: 'Dec 24, 2026 · 14:45 UTC',
    preferencesLabel: 'Alert Preferences',
    markAllReadLabel: 'Mark All as Read',
  },
  overview: {
    ariaLabel: 'Alert overview',
    total: { title: 'Total Alerts', tag: 'Demo', caption: 'Synthetic demonstration alerts' },
    unread: { title: 'Unread Alerts', tag: 'Demo', caption: 'Unread in this preview' },
    high: {
      title: 'High Priority',
      tag: 'Demo',
      caption: 'High-priority fixture alerts',
    },
    updated: { title: 'Recently Updated', tag: 'Demo', caption: 'Marked Updated in this fixture' },
  },
  filters: {
    ariaLabel: 'Search and filter scam alerts',
    categoryGroupLabel: 'Alert categories',
    searchAriaLabel: 'Search scam alerts',
    searchPlaceholder: 'Search alert ID, warning title, indicator, or advisory...',
    selectAriaLabels: {
      priority: 'Filter by priority',
      source: 'Filter by source',
      read: 'Filter by read status',
      date: 'Filter by date range',
      region: 'Filter by region',
      status: 'Filter by alert status',
    },
    notice:
      'Synthetic demonstration alerts only — not real-time threat intelligence, government warnings, or official notices. Ordinary app updates appear in Notifications.',
    countPrefix: 'Showing ',
    countMiddle: ' of ',
    countSuffix: ' alerts',
    sortLabel: 'Sort:',
    sortAriaLabel: 'Sort scam alerts',
    clearFiltersLabel: 'Clear filters',
    emptyHeading: 'No scam alerts match your filters',
    emptyBody:
      'Try adjusting your category, priority, source, or alert status filters to view available demonstration advisories.',
    resetFiltersLabel: 'Reset All Filters',
  },
  feed: {
    ariaLabel: 'Scam alerts feed',
    demoBadge: 'Demo',
    spreadsheetText: 'Unread',
    unreadLabel: 'Unread',
    readLabel: 'Read',
    viewDetailsLabel: 'View Details',
    viewingLabel: 'Viewing',
    viewAriaPrefix: 'View details for alert ',
    markReadLabel: 'Mark Read',
    markUnreadLabel: 'Mark Unread',
    markReadAriaPrefix: 'Mark alert read: ',
    markUnreadAriaPrefix: 'Mark alert unread: ',
    dismissLabel: 'Dismiss',
    dismissAriaPrefix: 'Dismiss alert ',
    sourcePrefix: 'Source: ',
    publishedPrefix: 'Published: ',
    updatedPrefix: 'Updated: ',
  },
  details: {
    ariaLabel: 'Selected scam alert details',
    closeAriaLabel: 'Close alert detail panel',
    descriptionHeading: 'Alert Description',
    lanes: {
      observedFacts: 'Observed Facts',
      analytical: 'Analytical Observations (Synthetic)',
      external: 'External Verified Intelligence',
      community: 'Unverified Community Claims',
    },
    evidenceHeading: 'Supporting Evidence',
    indicatorsHeading: 'Related Indicators (Redacted Demo)',
    actionsHeading: 'Recommended Protective Actions',
    relatedHeading: 'Related Advisories & Patterns',
    managementHeading: 'Alert Management',
    markReadLabel: 'Mark as Read',
    markUnreadLabel: 'Mark as Unread',
    saveLabel: 'Save Alert',
    savedLabel: 'Saved',
    relatedCaseLabel: 'Related Case',
    relatedCaseAriaPrefix: 'Open related investigation ',
    dismissLabel: 'Dismiss Alert',
    noLinkedItems: 'No additional linked advisories for this archived record.',
    riskLabel: 'Risk classification: ',
  },
  preferences: {
    title: 'Alert Preferences',
    description: 'Configure which security warnings appear in your Scam Alerts workspace.',
    localOnlyNote:
      'Demonstration preview: preferences are kept in this view only. Nothing is sent, stored, or synced, and no email or push delivery takes place.',
    enabledTitle: 'Enable Security Alerts',
    enabledBody: 'Show synthetic demonstration advisories in this workspace.',
    priorityHeading: 'Priority Levels',
    priorityHigh: 'High Priority',
    priorityMedium: 'Medium Priority',
    priorityInfo: 'Informational',
    categoriesHeading: 'Scam Category Preferences',
    languageLabel: 'Language Preference',
    regionLabel: 'Region Preference',
    deliveryHeading: 'Delivery Channels',
    inAppTitle: 'In-app Notifications',
    inAppBody: 'Highlight unread advisories in the Scam Alerts feed (local preview only).',
    emailTitle: 'Email Notification Preference',
    emailBody:
      'Saved as a workspace preference only; external email delivery is not connected in this preview.',
    cancelLabel: 'Cancel',
    saveLabel: 'Save Preferences',
    savedToast: 'Alert preferences saved for this preview only — nothing is stored.',
  },
  dismiss: {
    title: 'Dismiss this scam alert?',
    body: 'Dismissing removes this warning from your active Scam Alerts feed. You can still review related advisories in Threat Intelligence.',
    localOnlyNote:
      'Demonstration preview: dismissing only hides the alert locally in this view — nothing is stored or deleted.',
    cancelLabel: 'Cancel',
    confirmLabel: 'Dismiss Alert',
  },
  standards: {
    ariaLabel: 'Alert verification and separation standards',
    heading: 'Alert Provenance & Separation Standards',
    items: [
      'Security warnings only — account activity and system updates stay in Notifications.',
      'Unverified Community Claims (Not confirmed, never proof of fraud).',
      'Priority indicates protective urgency in this fixture, separate from source provenance.',
      'Active, Updated, Resolved, and Expired states track each advisory lifecycle.',
    ],
  },
  toasts: {
    markedRead: (id: string) => `${id} marked as read in this preview.`,
    markedUnread: (id: string) => `${id} marked as unread in this preview.`,
    allMarkedRead: 'All scam alerts marked as read in this preview.',
    allAlreadyRead: 'All scam alerts in this preview are already marked as read.',
    saved: (id: string) => `${id} saved in this preview only — nothing is stored.`,
    unsaved: (id: string) => `${id} removed from saved alerts in this preview.`,
    dismissed: (id: string) => `${id} hidden from this preview only — nothing is stored.`,
  },
} as const;
