/**
 * Typed synthetic demonstration dataset for the Analytics screen (Phase 14).
 *
 * Every record here is a frontend fixture created for interface preview. No investigation was
 * actually submitted, no real workspace activity occurred, and no external advisory, registry,
 * or community source was queried. All metrics, charts, and percentages are derived from this
 * fixed synthetic dataset and are clearly labelled as demonstration data.
 *
 * The dataset is the single source of truth for all analytics visualisations. Aggregation
 * functions in @/lib/analyticsCalculations derive every displayed number from these records so
 * totals and percentages stay mathematically consistent across charts.
 *
 * Approved risk vocabulary (final risk classification only — never "Safe", "No Risk",
 * "Verified Safe", or "Low Risk"):
 *   High Risk, Suspicious, Inconclusive, Low Evidence of Risk.
 *
 * Evidence lanes are kept separate and are never merged into a single confirmed-threat narrative:
 *   - observed-fact
 *   - analytical-observation
 *   - external-verified-intelligence
 *   - unverified-community-claim
 */

export type RiskClassification =
  | 'High Risk'
  | 'Suspicious'
  | 'Inconclusive'
  | 'Low Evidence of Risk';

export type InvestigationType = 'URL' | 'Phone / SMS' | 'Email / Message' | 'Payment / QR';

export type ScamCategory =
  | 'Financial Fraud'
  | 'Phishing'
  | 'Job Scams'
  | 'Delivery Scams'
  | 'Impersonation'
  | 'Investment Scams'
  | 'Uncategorized';

export type InvestigationStatus = 'Completed' | 'Processing' | 'Failed';

export type EvidenceLane =
  | 'observed-fact'
  | 'analytical-observation'
  | 'external-verified-intelligence'
  | 'unverified-community-claim';

export interface AnalyticsRecord {
  /** Stable synthetic case identifier. */
  id: string;
  /** Synthetic submission date (ISO date string). */
  date: string;
  type: InvestigationType;
  category: ScamCategory;
  risk: RiskClassification;
  status: InvestigationStatus;
  lane: EvidenceLane;
}

/**
 * Synthetic demonstration investigations (48 records).
 *
 * Counts are intentionally consistent across distributions so every chart totals correctly:
 *   - Risk:     High Risk 11, Suspicious 16, Inconclusive 13, Low Evidence of Risk 8  (total 48)
 *   - Category: Financial Fraud 10, Phishing 10, Job Scams 8, Delivery Scams 6,
 *               Impersonation 5, Investment Scams 3, Uncategorized 6 (total 48)
 *   - Status:   Completed 44, Processing 3, Failed 1 (total 48)
 *   - Lane:     unverified-community-claim 8 (subset of the 48; does not change risk/category totals)
 *
 * Records span roughly the last 30 days (2026-11-25 to 2026-12-24) so the default "Last 30
 * days" window shows all records, "Last 7 days" shows the week ending 2026-12-24, and "Last 90
 * days"/"All time" show all records.
 */
export const analyticsRecords: AnalyticsRecord[] = [
  { id: 'INV-2026-0501', date: '2026-12-18', type: 'URL', category: 'Financial Fraud', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0502', date: '2026-12-15', type: 'Phone / SMS', category: 'Financial Fraud', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0503', date: '2026-12-20', type: 'Email / Message', category: 'Phishing', risk: 'Suspicious', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0504', date: '2026-12-12', type: 'Payment / QR', category: 'Financial Fraud', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0505', date: '2026-12-08', type: 'URL', category: 'Financial Fraud', risk: 'Suspicious', status: 'Processing', lane: 'observed-fact' },
  { id: 'INV-2026-0506', date: '2026-12-14', type: 'Phone / SMS', category: 'Financial Fraud', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0507', date: '2026-12-05', type: 'Email / Message', category: 'Financial Fraud', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0508', date: '2026-12-19', type: 'Payment / QR', category: 'Financial Fraud', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0509', date: '2026-12-09', type: 'URL', category: 'Financial Fraud', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0510', date: '2026-12-17', type: 'Phone / SMS', category: 'Financial Fraud', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0511', date: '2026-12-21', type: 'Email / Message', category: 'Financial Fraud', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },

  { id: 'INV-2026-0512', date: '2026-12-16', type: 'URL', category: 'Phishing', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0513', date: '2026-12-06', type: 'Phone / SMS', category: 'Phishing', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0514', date: '2026-12-18', type: 'Email / Message', category: 'Phishing', risk: 'Suspicious', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0515', date: '2026-12-03', type: 'Payment / QR', category: 'Phishing', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0516', date: '2026-12-11', type: 'URL', category: 'Phishing', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0517', date: '2026-12-22', type: 'Phone / SMS', category: 'Phishing', risk: 'Inconclusive', status: 'Processing', lane: 'observed-fact' },
  { id: 'INV-2026-0518', date: '2026-12-08', type: 'Email / Message', category: 'Phishing', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0519', date: '2026-12-14', type: 'Payment / QR', category: 'Phishing', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0520', date: '2026-12-02', type: 'URL', category: 'Phishing', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },

  { id: 'INV-2026-0521', date: '2026-12-19', type: 'URL', category: 'Job Scams', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0522', date: '2026-12-13', type: 'Phone / SMS', category: 'Job Scams', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0523', date: '2026-12-07', type: 'Email / Message', category: 'Job Scams', risk: 'Suspicious', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0524', date: '2026-12-16', type: 'Payment / QR', category: 'Job Scams', risk: 'Suspicious', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0525', date: '2026-12-10', type: 'URL', category: 'Job Scams', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0526', date: '2026-12-04', type: 'Phone / SMS', category: 'Job Scams', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0527', date: '2026-12-13', type: 'Email / Message', category: 'Job Scams', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0528', date: '2026-12-20', type: 'Payment / QR', category: 'Job Scams', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },

  { id: 'INV-2026-0529', date: '2026-12-21', type: 'URL', category: 'Delivery Scams', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0530', date: '2026-12-11', type: 'Phone / SMS', category: 'Delivery Scams', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0531', date: '2026-12-05', type: 'Email / Message', category: 'Delivery Scams', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0532', date: '2026-12-18', type: 'Payment / QR', category: 'Delivery Scams', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0533', date: '2026-12-03', type: 'URL', category: 'Delivery Scams', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0534', date: '2026-12-15', type: 'Phone / SMS', category: 'Delivery Scams', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },

  { id: 'INV-2026-0535', date: '2026-12-14', type: 'URL', category: 'Impersonation', risk: 'High Risk', status: 'Processing', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0536', date: '2026-12-18', type: 'Phone / SMS', category: 'Impersonation', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0537', date: '2026-12-06', type: 'Email / Message', category: 'Impersonation', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0538', date: '2026-12-23', type: 'Payment / QR', category: 'Impersonation', risk: 'Inconclusive', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0539', date: '2026-12-09', type: 'URL', category: 'Impersonation', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },

  { id: 'INV-2026-0540', date: '2026-12-12', type: 'Payment / QR', category: 'Investment Scams', risk: 'High Risk', status: 'Failed', lane: 'observed-fact' },
  { id: 'INV-2026-0541', date: '2026-12-07', type: 'URL', category: 'Investment Scams', risk: 'Suspicious', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0542', date: '2026-12-19', type: 'Email / Message', category: 'Investment Scams', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },

  { id: 'INV-2026-0543', date: '2026-12-10', type: 'URL', category: 'Uncategorized', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0544', date: '2026-12-24', type: 'Phone / SMS', category: 'Uncategorized', risk: 'High Risk', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0545', date: '2026-12-05', type: 'Email / Message', category: 'Uncategorized', risk: 'Suspicious', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0546', date: '2026-12-16', type: 'Payment / QR', category: 'Uncategorized', risk: 'Inconclusive', status: 'Completed', lane: 'observed-fact' },
  { id: 'INV-2026-0547', date: '2026-12-11', type: 'URL', category: 'Uncategorized', risk: 'Inconclusive', status: 'Completed', lane: 'unverified-community-claim' },
  { id: 'INV-2026-0548', date: '2026-12-08', type: 'Phone / SMS', category: 'Uncategorized', risk: 'Low Evidence of Risk', status: 'Completed', lane: 'observed-fact' },
] as const;

/** Approved risk vocabulary shared across the application. */
export const RISK_CLASSIFICATIONS: RiskClassification[] = [
  'High Risk',
  'Suspicious',
  'Inconclusive',
  'Low Evidence of Risk',
];

/** Investigation types offered by the analytics filter (matches Stitch reference). */
export const INVESTIGATION_TYPES: InvestigationType[] = [
  'URL',
  'Phone / SMS',
  'Email / Message',
  'Payment / QR',
];

/** Scam categories offered by the analytics filter (matches Stitch reference). */
export const SCAM_CATEGORIES: ScamCategory[] = [
  'Financial Fraud',
  'Phishing',
  'Job Scams',
  'Delivery Scams',
  'Impersonation',
  'Investment Scams',
  'Uncategorized',
];

/** Investigation statuses offered by the analytics filter. */
export const INVESTIGATION_STATUSES: InvestigationStatus[] = [
  'Completed',
  'Processing',
  'Failed',
];

/** Date-range presets offered by the analytics date filter (matches Stitch reference). */
export type DateRangePreset = '7d' | '30d' | '90d' | 'all';

export const DATE_RANGE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: '30d', label: 'Last 30 days' },
  { value: '7d', label: 'Last 7 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

export const DEFAULT_DATE_RANGE: DateRangePreset = '30d';

/**
 * Page-level notice shown next to the workspace demonstration chip. Every chart and metric on
 * this screen derives from synthetic demonstration data and does not represent real-world
 * scam activity or actual platform usage.
 */
export const ANALYTICS_DEMO_NOTICE =
  'These analytics use synthetic demonstration data and do not represent real-world scam ' +
  'activity or actual platform usage.';
