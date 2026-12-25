import { Tabs, type TabItem } from '@/components/ui';
import { investigationCopy } from '@/data/demoInvestigation';

export interface InvestigationModeSelectorProps {
  items: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
}

/**
 * Step 1 of the New Investigation form. Reuses the shared Tabs primitive (grid layout on
 * desktop, 2×2 on mobile, roving arrow-key focus) with a divider above the active panel.
 */
export function InvestigationModeSelector({
  items,
  value,
  onValueChange,
}: InvestigationModeSelectorProps) {
  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex flex-col justify-between gap-gutter-sm sm:flex-row sm:items-center">
        <h2
          id="artifact-type-heading"
          className="font-title text-title-md text-on-surface"
        >
          {investigationCopy.selector.heading}
        </h2>
        <span className="font-body text-body-sm text-on-surface-variant">
          {investigationCopy.selector.helper}
        </span>
      </div>

      <Tabs
        items={items}
        value={value}
        onValueChange={onValueChange}
        variant="segmented"
        ariaLabel={investigationCopy.selector.tablistLabel}
        listClassName="grid grid-cols-2 gap-gutter-sm sm:grid-cols-4"
        panelClassName="!mt-3 border-t border-outline-subtle pt-gutter-xl"
      />
    </div>
  );
}
