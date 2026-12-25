export type DemoSearchCategory = 'Investigations' | 'Threat intelligence' | 'Community reports';

export interface DemoSearchRecord {
  id: string;
  title: string;
  detail: string;
  category: DemoSearchCategory;
  href: string;
}

export interface DemoSearchGroup {
  category: DemoSearchCategory;
  items: DemoSearchRecord[];
}

/**
 * Local synthetic records used by the shell search interface.
 * This is demonstration content only and does not represent live threat intelligence.
 * Replace this data source with the backend search endpoint in a later phase.
 */
export const demoSearchRecords: DemoSearchRecord[] = [
  {
    id: 'INV-2026-0418',
    title: 'Demo case INV-2026-0418',
    detail: 'Synthetic KYC phishing SMS cluster',
    category: 'Investigations',
    href: '/investigations/INV-2026-0418',
  },
  {
    id: 'INV-2026-0417',
    title: 'Demo case INV-2026-0417',
    detail: 'Synthetic courier-fee link shortener',
    category: 'Investigations',
    href: '/investigations/INV-2026-0417',
  },
  {
    id: 'ti-demo-01',
    title: 'Phishing URL pattern (synthetic demo)',
    detail: 'Demo indicator: example-verify-billing.net',
    category: 'Threat intelligence',
    href: '/threat-intelligence',
  },
  {
    id: 'ti-demo-02',
    title: 'Courier-fee SMS pattern (synthetic demo)',
    detail: 'Demo indicator phrase: delivery fee pending',
    category: 'Threat intelligence',
    href: '/threat-intelligence',
  },
  {
    id: 'cr-demo-1042',
    title: 'Community report #1042 (synthetic demo)',
    detail: 'Unverified courier-fee SMS pattern',
    category: 'Community reports',
    href: '/community-reports/demo-1042',
  },
  {
    id: 'cr-demo-1039',
    title: 'Community report #1039 (synthetic demo)',
    detail: 'Unverified job-offer link pattern',
    category: 'Community reports',
    href: '/community-reports/demo-1039',
  },
];

const categoryOrder: DemoSearchCategory[] = [
  'Investigations',
  'Threat intelligence',
  'Community reports',
];

/** Filters the local demonstration records and groups them by category. */
export function searchDemoRecords(query: string): DemoSearchGroup[] {
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? demoSearchRecords.filter((record) =>
        [record.id, record.title, record.detail, record.category].some((value) =>
          value.toLowerCase().includes(needle),
        ),
      )
    : demoSearchRecords;

  return categoryOrder
    .map((category) => ({
      category,
      items: matches.filter((record) => record.category === category),
    }))
    .filter((group) => group.items.length > 0);
}
