import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  computeIntelligenceStats,
  filterThreatAdvisories,
  formatThreatSort,
  getAdvisoryById,
  parseThreatSort,
  readThreatFilters,
  sortThreatAdvisories,
  threatAdvisories,
  threatIntelCopy,
  type ThreatFilters,
  type ThreatSortKey,
} from '@/data/demoThreatIntelligence';
import { AdvisoryDetailsPanel } from '@/features/threat-intelligence/AdvisoryDetailsPanel';
import { IntelligenceFilters } from '@/features/threat-intelligence/IntelligenceFilters';
import { IntelligenceOverview } from '@/features/threat-intelligence/IntelligenceOverview';
import { IntelligenceRecords } from '@/features/threat-intelligence/IntelligenceRecords';
import { IntelligenceSources } from '@/features/threat-intelligence/IntelligenceSources';
import { ThreatIntelligenceHeader } from '@/features/threat-intelligence/ThreatIntelligenceHeader';

/**
 * Threat Intelligence screen (Phase 09), built against the approved Stitch reference
 * (desktop, tablet, mobile).
 *
 * Every advisory, indicator, severity, status, and source on this screen is a labelled synthetic
 * demonstration fixture. Search, filters, sorting, and the Inspect details panel operate on the
 * local dataset (and mirror into URL query parameters so deep links and browser Back/Forward
 * restore the view). The Stitch prototype's dev-only view-state switcher is omitted; real empty
 * states come from filtering, and unavailable external intelligence is shown explicitly in the
 * details panel and Intelligence Sources rows.
 */
export default function ThreatIntelligencePage() {
  usePageTitle(threatIntelCopy.title);

  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readThreatFilters(searchParams);
  const sort = parseThreatSort(searchParams.get('sort'));
  const selectedAdvisory = getAdvisoryById(searchParams.get('advisory'));

  const stats = useMemo(() => computeIntelligenceStats(threatAdvisories), []);
  const filtered = filterThreatAdvisories(threatAdvisories, filters);
  const visibleAdvisories = sortThreatAdvisories(filtered, sort);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);
  const returnFocusIdRef = useRef<string | null>(null);

  function applyParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  }

  function handleFilterChange(patch: Partial<ThreatFilters>) {
    const nextPatch: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (key === 'q') nextPatch.q = value === '' ? null : value;
      else nextPatch[key] = value === 'all' ? null : value;
    }
    applyParams(nextPatch);
  }

  function handleClearFilters() {
    applyParams({
      q: null,
      category: null,
      type: null,
      severity: null,
      status: null,
      source: null,
      date: null,
    });
  }

  function handleSort(key: ThreatSortKey) {
    const dir = sort?.key === key && sort.dir === 'asc' ? 'desc' : 'asc';
    applyParams({ sort: formatThreatSort({ key, dir }) });
  }

  function handleInspect(id: string) {
    pendingFocusIdRef.current = id;
    applyParams({ advisory: id });
  }

  function handleCloseDetails() {
    if (selectedAdvisory) returnFocusIdRef.current = selectedAdvisory.id;
    applyParams({ advisory: null });
  }

  // Focus moves to the details heading when Inspect opens the panel, and returns to the visible
  // Inspect trigger (or the search field as a fallback) when the panel closes.
  useEffect(() => {
    if (selectedAdvisory && pendingFocusIdRef.current === selectedAdvisory.id) {
      pendingFocusIdRef.current = null;
      headingRef.current?.focus();
    }
    if (!selectedAdvisory && returnFocusIdRef.current) {
      const id = returnFocusIdRef.current;
      returnFocusIdRef.current = null;
      const buttons = Array.from(
        document.querySelectorAll<HTMLButtonElement>(`[data-inspect-id="${id}"]`),
      );
      const visibleButton = buttons.find((button) => button.getClientRects().length > 0);
      if (visibleButton) visibleButton.focus();
      else document.getElementById('intel-search')?.focus();
    }
  }, [selectedAdvisory]);

  const { demoNotice } = threatIntelCopy;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 pb-12">
      <ThreatIntelligenceHeader />

      <div
        id="threat-demo-notice"
        role="note"
        className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
          <span className="font-medium text-on-surface">{demoNotice.lead}</span>{' '}
          {demoNotice.body}
        </p>
      </div>

      <IntelligenceOverview stats={stats} />

      <IntelligenceFilters
        filters={filters}
        onChange={handleFilterChange}
        onClear={handleClearFilters}
        resultCount={visibleAdvisories.length}
        totalCount={threatAdvisories.length}
      />

      <IntelligenceRecords
        advisories={visibleAdvisories}
        selectedId={selectedAdvisory?.id ?? null}
        sort={sort}
        onSort={handleSort}
        onInspect={handleInspect}
        onResetFilters={handleClearFilters}
      />

      <AdvisoryDetailsPanel
        advisory={selectedAdvisory}
        headingRef={headingRef}
        onClose={handleCloseDetails}
      />

      <IntelligenceSources />
    </div>
  );
}
