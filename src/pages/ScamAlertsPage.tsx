import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useToast } from '@/components/ui';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  computeScamAlertStats,
  createInitialScamAlerts,
  defaultScamAlertPreferences,
  filterScamAlerts,
  parseScamAlertSort,
  readScamAlertFilters,
  scamAlertsCopy,
  sortScamAlerts,
  type ScamAlertFilters,
  type ScamAlertItem,
  type ScamAlertPreferences,
  type ScamAlertSortDirection,
} from '@/data/demoScamAlerts';
import { ScamAlertDetails } from '@/features/scam-alerts/ScamAlertDetails';
import { ScamAlertDismissModal } from '@/features/scam-alerts/ScamAlertDismissModal';
import { ScamAlertFilters as ScamAlertFiltersPanel } from '@/features/scam-alerts/ScamAlertFilters';
import { ScamAlertList } from '@/features/scam-alerts/ScamAlertList';
import { ScamAlertOverview } from '@/features/scam-alerts/ScamAlertOverview';
import { ScamAlertPreferencesModal } from '@/features/scam-alerts/ScamAlertPreferencesModal';
import { ScamAlertStandards } from '@/features/scam-alerts/ScamAlertStandards';
import { ScamAlertsHeader } from '@/features/scam-alerts/ScamAlertsHeader';

/**
 * Scam Alerts screen (Phase 11), built against the approved Stitch reference
 * (desktop, tablet, mobile).
 *
 * Every alert, priority, status, source, and timestamp on this screen is a labelled synthetic
 * demonstration fixture. Read state, saved state, dismissal, and alert preferences are local to
 * this preview (no network requests, no storage, no real feed, and no official notices). Filters,
 * sort, and the selected alert are mirrored into the URL query so deep links and browser
 * Back/Forward restore the view.
 */
export default function ScamAlertsPage() {
  usePageTitle(scamAlertsCopy.title);

  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readScamAlertFilters(searchParams);
  const sort = parseScamAlertSort(searchParams.get('sort'));
  const alertParam = searchParams.get('alert');

  const [items, setItems] = useState<ScamAlertItem[]>(() => createInitialScamAlerts());
  const [preferences, setPreferences] = useState<ScamAlertPreferences>(defaultScamAlertPreferences);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [pendingDismissId, setPendingDismissId] = useState<string | null>(null);

  const selectedAlert = items.find((item) => item.id === alertParam) ?? null;
  const pendingDismissAlert = pendingDismissId
    ? (items.find((item) => item.id === pendingDismissId) ?? null)
    : null;

  const stats = useMemo(() => computeScamAlertStats(items), [items]);
  const filtered = filterScamAlerts(items, filters);
  const visibleAlerts = sortScamAlerts(filtered, sort);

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

  function handleFilterChange(patch: Partial<ScamAlertFilters>) {
    const nextPatch: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (key === 'q') nextPatch.q = value === '' ? null : value;
      else nextPatch[key] = value === 'all' ? null : value;
    }
    applyParams(nextPatch);
  }

  function clearFilters() {
    applyParams({
      q: null,
      category: null,
      priority: null,
      source: null,
      read: null,
      date: null,
      region: null,
      status: null,
    });
  }

  function handleSortChange(direction: ScamAlertSortDirection) {
    applyParams({ sort: direction === 'oldest' ? 'oldest' : null });
  }

  function handleView(id: string) {
    pendingFocusIdRef.current = id;
    setItems((current) =>
      current.map((item) => (item.id === id && item.unread ? { ...item, unread: false } : item)),
    );
    applyParams({ alert: id });
  }

  function handleCloseDetails() {
    if (selectedAlert) returnFocusIdRef.current = selectedAlert.id;
    applyParams({ alert: null });
  }

  function handleToggleRead(id: string) {
    let nextUnread = false;
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        nextUnread = !item.unread;
        return { ...item, unread: nextUnread };
      }),
    );
    toast(
      nextUnread
        ? scamAlertsCopy.toasts.markedUnread(id)
        : scamAlertsCopy.toasts.markedRead(id),
    );
  }

  function handleMarkAllRead() {
    if (stats.unread === 0) {
      toast(scamAlertsCopy.toasts.allAlreadyRead);
      return;
    }
    setItems((current) => current.map((item) => (item.unread ? { ...item, unread: false } : item)));
    toast(scamAlertsCopy.toasts.allMarkedRead);
  }

  function handleToggleSaved() {
    if (!selectedAlert) return;
    const nextSaved = !selectedAlert.saved;
    setItems((current) =>
      current.map((item) => (item.id === selectedAlert.id ? { ...item, saved: nextSaved } : item)),
    );
    toast(
      nextSaved
        ? scamAlertsCopy.toasts.saved(selectedAlert.id)
        : scamAlertsCopy.toasts.unsaved(selectedAlert.id),
    );
  }

  function handleRequestDismiss(id: string) {
    setPendingDismissId(id);
  }

  function handleConfirmDismiss() {
    if (!pendingDismissId) return;
    const dismissedId = pendingDismissId;
    const wasSelected = selectedAlert?.id === dismissedId;
    setItems((current) => current.filter((item) => item.id !== dismissedId));
    setPendingDismissId(null);
    if (wasSelected) {
      returnFocusIdRef.current = null;
      applyParams({ alert: null });
    }
    toast(scamAlertsCopy.toasts.dismissed(dismissedId));
  }

  function handleSavePreferences(next: ScamAlertPreferences) {
    setPreferences(next);
    setPreferencesOpen(false);
    toast(scamAlertsCopy.preferences.savedToast);
  }

  // Focus moves to the detail heading when the panel opens, and returns to the visible
  // "View Details" trigger (or the search field as a fallback) when the panel closes.
  useEffect(() => {
    if (selectedAlert && pendingFocusIdRef.current === selectedAlert.id) {
      pendingFocusIdRef.current = null;
      headingRef.current?.focus();
    }
    if (!selectedAlert && returnFocusIdRef.current) {
      const id = returnFocusIdRef.current;
      returnFocusIdRef.current = null;
      const buttons = Array.from(
        document.querySelectorAll<HTMLButtonElement>(`[data-action="details"][data-id="${id}"]`),
      );
      const visibleButton = buttons.find((button) => button.getClientRects().length > 0);
      if (visibleButton) visibleButton.focus();
      else document.getElementById('alert-search')?.focus();
    }
  }, [selectedAlert]);

  const { demoNotice } = scamAlertsCopy;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 pb-12">
      <ScamAlertsHeader
        onOpenPreferences={() => setPreferencesOpen(true)}
        onMarkAllRead={handleMarkAllRead}
      />

      <div
        id="alerts-demo-notice"
        role="note"
        className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
          <span className="font-medium text-on-surface">{demoNotice.lead}</span>{' '}
          {demoNotice.body}
        </p>
      </div>

      <ScamAlertOverview stats={stats} />

      <ScamAlertFiltersPanel
        filters={filters}
        sort={sort}
        resultCount={visibleAlerts.length}
        totalCount={items.length}
        onChange={handleFilterChange}
        onSortChange={handleSortChange}
        onClear={clearFilters}
      />

      <ScamAlertList
        alerts={visibleAlerts}
        selectedId={selectedAlert?.id ?? null}
        onView={handleView}
        onToggleRead={handleToggleRead}
        onDismiss={handleRequestDismiss}
        onResetFilters={clearFilters}
      />

      <ScamAlertDetails
        alert={selectedAlert}
        headingRef={headingRef}
        onClose={handleCloseDetails}
        onToggleRead={() => selectedAlert && handleToggleRead(selectedAlert.id)}
        onToggleSave={handleToggleSaved}
        onDismiss={() => selectedAlert && handleRequestDismiss(selectedAlert.id)}
      />

      <ScamAlertStandards />

      <ScamAlertPreferencesModal
        open={preferencesOpen}
        preferences={preferences}
        onCancel={() => setPreferencesOpen(false)}
        onSave={handleSavePreferences}
      />

      <ScamAlertDismissModal
        alertId={pendingDismissAlert?.id ?? null}
        alertTitle={pendingDismissAlert?.title ?? ''}
        onCancel={() => setPendingDismissId(null)}
        onConfirm={handleConfirmDismiss}
      />
    </div>
  );
}
