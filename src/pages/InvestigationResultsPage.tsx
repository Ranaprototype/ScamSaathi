import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CircleAlert, Info, RefreshCw } from 'lucide-react';
import { buttonClassName } from '@/components/ui';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  parseInvestigationResultState,
  resultProfiles,
  resultsCopy,
} from '@/data/demoResults';
import {
  DetectedWarningIndicators,
  WhyThisAssessment,
} from '@/features/investigation-results/AnalysisBreakdown';
import {
  InvestigatedArtifact,
  ThreatIntelligenceMatches,
} from '@/features/investigation-results/EvidenceSummary';
import { InvestigationMetadata } from '@/features/investigation-results/InvestigationMetadata';
import { RecommendationsPanel } from '@/features/investigation-results/RecommendationsPanel';
import { ResultsActions } from '@/features/investigation-results/ResultsActions';
import { ResultsHeader } from '@/features/investigation-results/ResultsHeader';
import { RiskAssessment } from '@/features/investigation-results/RiskAssessment';

/**
 * Investigation Results screen (Phase 07), built against the approved Stitch reference
 * (desktop, tablet, mobile).
 *
 * The page renders a clearly labelled synthetic demonstration report for the artifact submitted
 * through the New Investigation flow. No external requests, verification, or analysis happen
 * here: every classification, indicator, intelligence lane, and metadata value states that it is
 * demonstration content. Missing or malformed route state opens an honest unavailable state
 * rather than fabricating a report.
 */
export default function InvestigationResultsPage() {
  usePageTitle(resultsCopy.title);

  const { id: routeId } = useParams<{ id: string }>();
  const location = useLocation();
  const [result] = useState(() =>
    parseInvestigationResultState(location.state, routeId ?? ''),
  );

  const profile = result ? resultProfiles[result.artifactMode] : null;
  const displayId = (routeId ?? '').trim() || 'Unknown';
  const copy = resultsCopy;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8">
      <ResultsHeader
        investigationId={displayId}
        mode={result?.artifactMode ?? null}
        modeLabel={profile?.modeLabel ?? null}
        actions={result ? <ResultsActions investigationId={result.investigationId} /> : undefined}
      />

      {result && profile ? (
        <>
          <div
            id="results-demo-notice"
            role="note"
            className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
            <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
              <span className="font-medium text-on-surface">{copy.demoNotice.lead}</span>{' '}
              {copy.demoNotice.body}
            </p>
          </div>

          <div id="results-report-body" className="flex flex-col gap-9">
            <RiskAssessment profile={profile} />

            <InvestigatedArtifact result={result} />

            <DetectedWarningIndicators profile={profile} />

            <ThreatIntelligenceMatches />

            <div className="grid grid-cols-1 gap-8 border-t border-outline-subtle pt-8 lg:grid-cols-12">
              <WhyThisAssessment result={result} profile={profile} />
              <RecommendationsPanel />
            </div>

            <InvestigationMetadata result={result} profile={profile} />
          </div>
        </>
      ) : (
        <section
          aria-label={copy.missing.ariaLabel}
          className="flex flex-col items-center justify-center gap-gutter-sm rounded-md border border-outline px-6 py-14 text-center"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-outline bg-surface-elevated text-on-surface">
            <CircleAlert className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="font-title text-title-md text-on-surface">{copy.missing.heading}</h2>
          <p className="max-w-lg font-body text-body-sm leading-relaxed text-on-surface-variant">
            {copy.missing.body}
          </p>
          <Link
            to="/investigations/new"
            className={buttonClassName({
              variant: 'primary',
              size: 'md',
              className: 'mt-gutter-xs !px-gutter-md',
            })}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.missing.cta}</span>
          </Link>
        </section>
      )}
    </div>
  );
}
