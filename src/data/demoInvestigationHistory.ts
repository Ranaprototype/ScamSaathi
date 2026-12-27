/**
 * Typed synthetic demonstration records for the Investigation History screen.
 *
 * Every record here is a frontend fixture created for interface preview. No investigation was
 * performed, no artifact was inspected, and no external advisory, registry, or community source
 * was queried. Final risk classifications are limited to the approved vocabulary. Identifiers and
 * artifacts in fixtures are masked samples, and community/complaint evidence is never presented
 * as a confirmed finding.
 *
 * Layout and labels mirror the approved Stitch Investigation History reference
 * (scamsaathi_investigation_history / _tablet / _mobile). Do not edit the Stitch export.
 */

import type { RiskClassification } from '@/data/demoOverview';

export type InvestigationType = 'URL' | 'Message' | 'SMS' | 'Email' | 'Phone Number';

export type InvestigationStatus = 'Completed' | 'Processing' | 'Failed';

export interface InvestigationHistoryRecord {
  id: string;
  title: string;
  /** Masked / defanged indicator shown in the record row. Never a live link. */
  artifact: string;
  type: InvestigationType;
  risk: RiskClassification;
  status: InvestigationStatus;
  dateLabel: string;
  /** Synthetic fixture age used by the date filter and recency stats. */
  daysAgo: number;
  summary: string;
}

export interface InvestigationHistoryCopy {
  title: string;
  description: string;
  demoBadge: string;
  feed: {
    ariaLabel: string;
    caseIdHeader: string;
    investigatedItemHeader: string;
    typeHeader: string;
    riskHeader: string;
    statusHeader: string;
    dateHeader: string;
    actionHeader: string;
    viewLabel: string;
    viewAriaPrefix: string;
    reopenLabel: string;
    copyLabel: string;
    deleteLabel: string;
    deleteAriaPrefix: string;
    rowMenuAriaPrefix: string;
  };
  filters: {
    sectionAriaLabel: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    typeLabel: string;
    typeAll: string;
    riskLabel: string;
    riskAll: string;
    statusLabel: string;
    statusAll: string;
    dateLabel: string;
    dateAll: string;
    reset: string;
    feedback: (showing: string, total: string) => string;
  };
  pagination: {
    ariaLabel: string;
    rowsPerPageLabel: string;
    summary: (from: number, to: number, total: number) => string;
    previous: string;
    next: string;
  };
  empty: {
    noMatchesHeading: string;
    noMatchesBody: string;
    noMatchesClear: string;
    noHistoryHeading: string;
    noHistoryBody: string;
    noHistoryAction: string;
  };
  error: {
    heading: string;
    body: string;
    retry: string;
  };
  detail: {
    modalTitle: string;
    closeAria: string;
    artifactLabel: string;
    typeLabel: string;
    riskLabel: string;
    statusLabel: string;
    dateLabel: string;
    summaryPrefix: string;
    doneLabel: string;
    syntheticNote: string;
  };
  delete: {
    title: string;
    body: (id: string, title: string) => string;
    cancel: string;
    confirm: string;
    removedToast: (id: string) => string;
  };
  toasts: {
    copied: (id: string) => string;
    reopened: (id: string) => string;
    exportCsv: string;
    exportJson: string;
  };
  standards: {
    ariaLabel: string;
    heading: string;
    items: string[];
  };
}

export const investigationHistoryCopy: InvestigationHistoryCopy = {
  title: 'Investigation History',
  description: 'Review, search and manage your previous security investigations.',
  demoBadge: 'Demonstration Data',
  feed: {
    ariaLabel: 'Investigation history records',
    caseIdHeader: 'Case ID',
    investigatedItemHeader: 'Investigated Item',
    typeHeader: 'Investigation Type',
    riskHeader: 'Risk Assessment',
    statusHeader: 'Investigation Status',
    dateHeader: 'Date',
    actionHeader: 'Action',
    viewLabel: 'View investigation',
    viewAriaPrefix: 'View investigation ',
    reopenLabel: 'Reopen report',
    copyLabel: 'Copy case ID',
    deleteLabel: 'Delete history entry',
    deleteAriaPrefix: 'Delete history entry ',
    rowMenuAriaPrefix: 'Actions for ',
  },
  filters: {
    sectionAriaLabel: 'Search and filter investigations',
    searchLabel: 'Search by case ID, URL, phone number or keyword',
    searchPlaceholder: 'Search by case ID, URL, phone number or keyword...',
    clearSearch: 'Clear search',
    typeLabel: 'Type:',
    typeAll: 'All Types',
    riskLabel: 'Risk:',
    riskAll: 'All Risk Levels',
    statusLabel: 'Status:',
    statusAll: 'All Statuses',
    dateLabel: 'Period:',
    dateAll: 'All time',
    reset: 'Reset',
    feedback: (showing, total) => `Showing ${showing} of ${total} demonstration records`,
  },
  pagination: {
    ariaLabel: 'Investigation history pagination',
    rowsPerPageLabel: 'Rows per page',
    summary: (from, to, total) => `Showing ${from}–${to} of ${total} results`,
    previous: 'Previous',
    next: 'Next',
  },
  empty: {
    noMatchesHeading: 'No matching investigations',
    noMatchesBody:
      'No records match your current search query or selected filters. Try broadening the date range or clearing active filters.',
    noMatchesClear: 'Clear all filters',
    noHistoryHeading: 'No investigation history yet',
    noHistoryBody:
      'Investigated URLs, messages, emails, and phone numbers will appear here once you run your first check.',
    noHistoryAction: 'Start New Investigation',
  },
  error: {
    heading: 'Failed to load investigation history',
    body:
      'We could not retrieve your investigation records right now. This is a local preview — no backend history service is connected.',
    retry: 'Retry',
  },
  detail: {
    modalTitle: 'Investigation details',
    closeAria: 'Close details',
    artifactLabel: 'Investigated artifact',
    typeLabel: 'Investigation type',
    riskLabel: 'Risk assessment',
    statusLabel: 'Status',
    dateLabel: 'Recorded date',
    summaryPrefix: 'Demonstration summary:',
    doneLabel: 'Done',
    syntheticNote: '(Demonstration record — not a real-world guarantee of safety.)',
  },
  delete: {
    title: 'Delete history entry?',
    body: (id, title) =>
      `Are you sure you want to remove ${id} (${title}) from your investigation history?`,
    cancel: 'Cancel',
    confirm: 'Delete entry',
    removedToast: (id) => `Removed ${id} from investigation history.`,
  },
  toasts: {
    copied: (id) => `Copied ${id} to clipboard.`,
    reopened: (id) => `Reopened report ${id} in workspace.`,
    exportCsv: 'Prepared CSV export of current demonstration history.',
    exportJson: 'Prepared JSON export of current demonstration history.',
  },
  standards: {
    ariaLabel: 'Investigation history verification and separation standards',
    heading: 'Investigation History Verification & Separation Standards',
    items: [
      'Every record is labelled demonstration data — no real investigation was performed.',
      'Risk classification (High Risk, Suspicious, Inconclusive, Low Evidence of Risk) is separate from investigation status (Completed, Processing, Failed).',
      'Indicator severity is not a final risk classification and is shown only as context.',
      'Masked artifacts are samples only — no live links, real phone numbers, or email addresses are exposed.',
    ],
  },
};

export const DEMO_SOURCE_STATUS = 'Demo Snapshot';

export const investigationHistoryRecords: InvestigationHistoryRecord[] = [
  {
    id: 'INV-2026-0418',
    title: 'Suspicious payment verification URL',
    artifact: 'https://pay-verify-billing[.]net/login',
    type: 'URL',
    risk: 'High Risk',
    status: 'Completed',
    dateLabel: 'Dec 24, 2026 · 14:12',
    daysAgo: 0,
    summary:
      'Lookalike utility billing domain requesting credential entry and card verification under an artificial disconnection deadline.',
  },
  {
    id: 'INV-2026-0417',
    title: 'Job recruitment message',
    artifact: '"Remote payroll coordinator — $48/hr, reply on Telegram"',
    type: 'Message',
    risk: 'Suspicious',
    status: 'Completed',
    dateLabel: 'Dec 24, 2026 · 11:40',
    daysAgo: 0,
    summary:
      'Unsolicited messaging app outreach requesting upfront equipment deposit via instant transfer.',
  },
  {
    id: 'INV-2026-0416',
    title: 'Unknown delivery payment SMS',
    artifact: '"Parcel #4821 held at customs. Pay $2.95 redelivery fee..."',
    type: 'SMS',
    risk: 'High Risk',
    status: 'Completed',
    dateLabel: 'Dec 23, 2026 · 18:05',
    daysAgo: 1,
    summary:
      'Shortened SMS link redirects to an unverified courier payment form harvesting card details.',
  },
  {
    id: 'INV-2026-0415',
    title: 'Bank impersonation email',
    artifact: 'support@secure-alert-verify[.]com · "Unusual wire hold"',
    type: 'Email',
    risk: 'High Risk',
    status: 'Completed',
    dateLabel: 'Dec 22, 2026 · 09:27',
    daysAgo: 2,
    summary:
      'Failed SPF/DKIM alignment against claimed financial institution; reply-to routed to external free webmail.',
  },
  {
    id: 'INV-2026-0414',
    title: 'Suspicious customer support phone number',
    artifact: '+1-800-555-0194 · "Account recovery desk"',
    type: 'Phone Number',
    risk: 'Suspicious',
    status: 'Processing',
    dateLabel: 'Dec 21, 2026 · 16:50',
    daysAgo: 3,
    summary:
      'Number appears in multiple anonymized community callback reports; carrier reputation check in progress.',
  },
  {
    id: 'INV-2026-0413',
    title: 'Cloud storage shared document link',
    artifact: 'https://docs-portal-share[.]org/invoice-q4',
    type: 'URL',
    risk: 'Inconclusive',
    status: 'Failed',
    dateLabel: 'Dec 19, 2026 · 13:15',
    daysAgo: 5,
    summary:
      'Remote host timed out during isolated sandbox fetch; insufficient response headers to complete assessment.',
  },
  {
    id: 'INV-2026-0412',
    title: 'Verified financial portal domain check',
    artifact: 'https://accounts.legit-bank[.]in/signin',
    type: 'URL',
    risk: 'Low Evidence of Risk',
    status: 'Completed',
    dateLabel: 'Dec 16, 2026 · 10:04',
    daysAgo: 8,
    summary:
      'Certificate chain and domain registration align with known institution metadata. Low evidence of risk observed at time of check.',
  },
  {
    id: 'INV-2026-0411',
    title: 'Marketplace QR refund request message',
    artifact: '"Scan this QR code to receive your $140 buyer refund"',
    type: 'Message',
    risk: 'High Risk',
    status: 'Completed',
    dateLabel: 'Dec 10, 2026 · 15:32',
    daysAgo: 14,
    summary:
      'QR payload initiates an outbound payment authorization rather than a refund credit.',
  },
  {
    id: 'INV-2026-0409',
    title: 'Tax authority SMS notice',
    artifact: '"Final notice: verify bank routing for rebate #9041"',
    type: 'SMS',
    risk: 'Suspicious',
    status: 'Completed',
    dateLabel: 'Nov 28, 2026 · 08:45',
    daysAgo: 26,
    summary:
      'Sender ID does not match official government shortcodes; linked domain registered within the past 14 days.',
  },
  {
    id: 'INV-2026-0404',
    title: 'Vendor invoice update email',
    artifact: 'billing@northstar-supply[.]co · "Updated ACH details"',
    type: 'Email',
    risk: 'Low Evidence of Risk',
    status: 'Completed',
    dateLabel: 'Oct 18, 2026 · 17:19',
    daysAgo: 67,
    summary:
      'DKIM signature valid for claimed sender domain; no anomalous redirect links detected in body.',
  },
];

/** Live in-memory state for the history preview (deleted records are local to this preview only). */
export interface InvestigationHistoryItem extends InvestigationHistoryRecord {
  deleted: boolean;
}

export function createInitialInvestigationHistoryItems(): InvestigationHistoryItem[] {
  return investigationHistoryRecords.map((record) => ({
    ...record,
    deleted: false,
  }));
}
