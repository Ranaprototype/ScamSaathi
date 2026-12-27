import type { MouseEvent } from 'react';
import {
  Bell,
  Lock,
  Plug,
  Shield,
  SlidersHorizontal,
  User,
  type LucideIcon,
} from 'lucide-react';
import { Select } from '@/components/ui';
import { SETTINGS_SECTIONS, type SettingsSectionId } from '@/data/demoSettings';
import { cn } from '@/lib/cn';

export interface SettingsNavProps {
  activeSection: SettingsSectionId;
  onSelect: (section: SettingsSectionId) => void;
}

const SECTION_ICONS: Record<SettingsSectionId, LucideIcon> = {
  'sec-profile': User,
  'sec-account': SlidersHorizontal,
  'sec-security': Lock,
  'sec-privacy': Shield,
  'sec-notifications': Bell,
  'sec-services': Plug,
};

const linkBase =
  'flex items-center gap-2.5 whitespace-nowrap rounded px-3 py-2 font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/** Slightly tighter metrics so all six tabs fit the 768px tablet viewport without clipping. */
const tabLinkBase =
  'flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-2 font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

function linkTone(active: boolean): string {
  return active
    ? 'bg-primary-container text-on-surface'
    : 'text-on-surface-variant hover:bg-surface-elevated hover:text-on-surface';
}

/**
 * Internal Settings section navigation, responsive per the three approved Stitch references:
 * - Desktop (lg+): sticky vertical list on the left.
 * - Tablet (md–lg): horizontal scrollable tab strip above the sections.
 * - Mobile (<md): "Settings Section" select.
 */
export function SettingsNav({ activeSection, onSelect }: SettingsNavProps) {
  function handleAnchorClick(
    event: MouseEvent<HTMLAnchorElement>,
    sectionId: SettingsSectionId,
  ) {
    event.preventDefault();
    onSelect(sectionId);
  }

  return (
    <>
      {/* Mobile: Settings Section select */}
      <nav data-nav="mobile" aria-label="Settings sections" className="w-full md:hidden">
        <Select
          id="settings-section-select"
          label="Settings Section"
          options={SETTINGS_SECTIONS.map((section) => ({
            label: section.label,
            value: section.id,
          }))}
          value={activeSection}
          onChange={(event) => onSelect(event.target.value as SettingsSectionId)}
          className="max-lg:min-h-11"
        />
      </nav>

      {/* Tablet: horizontal tabs */}
      <nav data-nav="tablet" aria-label="Settings sections" className="hidden w-full md:block lg:hidden">
        <ul className="-mx-0.5 flex flex-row gap-1 overflow-x-auto px-0.5 pb-2">
          {SETTINGS_SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section.id];
            const active = activeSection === section.id;
            return (
              <li key={section.id} className="shrink-0">
                <a
                  href={`#${section.id}`}
                  data-sec={section.id}
                  onClick={(event) => handleAnchorClick(event, section.id)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(tabLinkBase, linkTone(active))}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{section.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Desktop: sticky left navigation */}
      <nav
        data-nav="desktop"
        aria-label="Settings sections"
        className="hidden w-60 shrink-0 lg:sticky lg:top-20 lg:block"
      >
        <ul className="flex flex-col gap-1">
          {SETTINGS_SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section.id];
            const active = activeSection === section.id;
            return (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  data-sec={section.id}
                  onClick={(event) => handleAnchorClick(event, section.id)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(linkBase, linkTone(active))}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{section.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
