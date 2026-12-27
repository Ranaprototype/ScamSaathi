import type { KeyboardEvent, RefObject } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  FileSearch,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button, buttonClassName, useToast } from '@/components/ui';
import {
  threatIntelCopy,
  type ThreatAdvisory,
} from '@/data/demoThreatIntelligence';
import { SeverityBadge, StatusBadge } from '@/features/threat-intelligence/AdvisoryBadges';
import { copyToClipboard } from '@/lib/clipboard';

export interface AdvisoryDetailsPanelProps {
  advisory: ThreatAdvisory | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
}

/**
 * Expandable Advisory Details panel from the Stitch reference (opened by Inspect, closed by
 * Close or Escape). It keeps the four evidence lanes visibly separate, labels every timestamp
 * and source as synthetic demonstration data, and offers copy buttons with legacy fallback.
 */
export function AdvisoryDetailsPanel({
  advisory,
  headingRef,
  onClose,
}: AdvisoryDetailsPanelProps) {
  const { toast } = useToast();
  const copy = threatIntelCopy.detail;

  async function handleCopyIndicator(indicator: string) {
    const copied = await copyToClipboard(indicator);
    toast(
      copied ? copy.indicatorCopiedToast : copy.indicatorCopyFailedToast,
      copied ? undefined : { variant: 'error' },
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && advisory) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <section
      id="advisory-detail-panel"
      hidden={!advisory}
      aria-label={copy.ariaLabel}
      onKeyDown={handleKeyDown}
      className="overflow-hidden rounded-md border border-outline bg-surface"
    >
      {advisory ? (
        <>
          <div className="flex flex-col justify-between gap-3 border-b border-outline bg-surface-elevated px-6 py-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                id="detail-advisory-id"
                className="rounded-sm border border-outline bg-surface px-2.5 py-0.5 font-mono text-mono-sm font-medium text-on-surface"
              >
                {advisory.id}
              </span>
              <h2
                ref={headingRef}
                id="detail-threat-name"
                tabIndex={-1}
                className="rounded-sm font-title text-title-md font-semibold text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {advisory.name}
              </h2>
              <span id="detail-status-pill" className="inline-flex">
                <StatusBadge status={advisory.status} />
              </span>
            </div>
            <Button
              id="close-detail-btn"
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<X className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" aria-hidden="true" />}
              onClick={onClose}
              className="shrink-0 self-start !px-3 sm:self-auto"
            >
              {copy.closeLabel}
            </Button>
          </div>

          <div className="flex flex-col gap-6 p-6">
            {/* Key metadata */}
            <div className="grid grid-cols-2 gap-4 border-b border-outline-subtle pb-5 font-body text-body-sm sm:grid-cols-4">
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.category}
                </span>
                <p
                  id="detail-category"
                  className="mt-1 break-words font-medium text-on-surface"
                >
                  {advisory.category}
                </p>
              </div>
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.severity}
                </span>
                <p id="detail-severity" className="mt-1">
                  <SeverityBadge severity={advisory.severity} />
                </p>
              </div>
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.firstObserved}
                </span>
                <p
                  id="detail-first-observed"
                  className="mt-1 break-words tabular-nums text-on-surface"
                >
                  {advisory.firstObservedLabel}
                </p>
              </div>
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.referenceTime}
                </span>
                <p
                  id="detail-reference-time"
                  className="mt-1 break-words tabular-nums text-on-surface"
                >
                  {advisory.referenceTimeLabel}
                </p>
              </div>
            </div>

            {/* Description + affected indicators */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="flex flex-col gap-2 lg:col-span-7">
                <h3 className="font-label text-label-md font-semibold text-on-surface">
                  {copy.descriptionHeading}
                </h3>
                <p
                  id="detail-description"
                  className="font-body text-body-sm leading-relaxed text-on-surface-variant"
                >
                  {advisory.description}
                </p>
              </div>

              <div className="flex min-w-0 flex-col gap-2 lg:col-span-5">
                <h3 className="font-label text-label-md font-semibold text-on-surface">
                  {copy.indicatorsHeading}
                </h3>
                <ul
                  id="detail-indicators-list"
                  className="divide-y divide-outline-subtle overflow-hidden rounded border border-outline bg-surface-elevated"
                >
                  {advisory.indicators.map((indicator) => (
                    <li
                      key={indicator}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <code className="min-w-0 break-words font-mono text-mono-sm text-on-surface [overflow-wrap:anywhere]">
                        {indicator}
                      </code>
                      <button
                        type="button"
                        data-copy-indicator={indicator}
                        aria-label={`Copy indicator ${indicator}`}
                        onClick={() => handleCopyIndicator(indicator)}
                        className="shrink-0 rounded px-2 py-1 font-label text-label-sm text-on-surface-variant transition-colors duration-state-change hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center"
                      >
                        {copy.copyLabel}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Observed facts vs analytical observations */}
            <div className="grid grid-cols-1 gap-6 border-t border-outline-subtle pt-5 lg:grid-cols-2">
              <div className="flex flex-col gap-2 rounded border border-outline bg-surface p-4">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.observedFactsHeading}
                  </h3>
                </div>
                <p
                  id="detail-observed-facts"
                  className="font-body text-body-sm leading-relaxed text-on-surface-variant"
                >
                  {advisory.observedFacts}
                </p>
              </div>

              <div className="flex flex-col gap-2 rounded border border-outline bg-surface-elevated p-4">
                <div className="flex items-center gap-1.5">
                  <FileSearch
                    className="h-4 w-4 shrink-0 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.analyticalHeading}
                  </h3>
                </div>
                <p
                  id="detail-analytical-obs"
                  className="font-body text-body-sm leading-relaxed text-on-surface-variant"
                >
                  {advisory.analyticalObservations}
                </p>
              </div>
            </div>

            {/* Supporting evidence, remaining lanes, sources, related investigations, actions */}
            <div className="grid grid-cols-1 gap-6 border-t border-outline-subtle pt-5 lg:grid-cols-12">
              <div className="flex flex-col gap-4 lg:col-span-6">
                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.evidenceHeading}
                  </h3>
                  <p
                    id="detail-evidence"
                    className="mt-1 font-body text-body-sm leading-relaxed text-on-surface-variant"
                  >
                    {advisory.supportingEvidence}
                  </p>
                </div>

                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.externalHeading}
                  </h3>
                  <p
                    id="detail-external-intel"
                    className="mt-1 font-body text-body-sm leading-relaxed text-on-surface-variant"
                  >
                    {advisory.externalIntelligence}
                  </p>
                </div>

                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.communityHeading}
                  </h3>
                  <p
                    id="detail-community-claims"
                    className="mt-1 font-body text-body-sm leading-relaxed text-on-surface-variant"
                  >
                    {advisory.communityClaims}
                  </p>
                </div>

                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.sourcesHeading}
                  </h3>
                  <p
                    id="detail-sources"
                    className="mt-1 font-body text-body-sm leading-relaxed text-on-surface-variant"
                  >
                    {advisory.sourceReferences}
                  </p>
                </div>

                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.relatedHeading}
                  </h3>
                  {advisory.relatedInvestigations.length === 0 ? (
                    <p
                      id="detail-related-empty"
                      className="mt-1 font-body text-body-sm leading-relaxed text-on-surface-variant"
                    >
                      {copy.relatedEmpty}
                    </p>
                  ) : (
                    <ul
                      id="detail-related-list"
                      className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap"
                    >
                      {advisory.relatedInvestigations.map((related) => (
                        <li key={related.id}>
                          <Link
                            to={`/investigations/${related.id}`}
                            aria-label={`${copy.relatedAriaPrefix}${related.id}`}
                            className={buttonClassName({
                              variant: 'secondary',
                              size: 'sm',
                              className: '!px-3',
                            })}
                          >
                            <span>
                              {copy.relatedLinkPrefix}
                              {related.id}
                            </span>
                            <span className="font-mono text-mono-sm text-on-surface-variant">
                              {copy.relatedRiskPrefix}
                              {related.risk}
                            </span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5 shrink-0 text-on-surface-variant"
                              aria-hidden="true"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 lg:col-span-6">
                <h3 className="font-label text-label-md font-semibold text-on-surface">
                  {copy.actionsHeading}
                </h3>
                <ul
                  id="detail-actions-list"
                  className="flex flex-col gap-1.5 font-body text-body-sm text-on-surface"
                >
                  {advisory.actions.map((action) => (
                    <li key={action} className="flex items-start gap-2">
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                      <span className="leading-relaxed">{action}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
