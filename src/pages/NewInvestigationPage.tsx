import { useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Info, Layers, Link as LinkIcon, Mail, MessageSquare, Phone } from 'lucide-react';
import { PageHeader, useToast, type TabItem } from '@/components/ui';
import { useDemoRequest } from '@/hooks/useDemoRequest';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  createSyntheticInvestigationId,
  DEMO_ANALYZE_DELAY_MS,
  emptyInvestigationValues,
  investigationCopy,
  investigationModes,
  isInvestigationMode,
  parseIncomingInvestigationState,
  valuesFromIncoming,
  type EvidenceAttachment,
  type InvestigationErrors,
  type InvestigationField,
  type InvestigationFormValues,
  type InvestigationMode,
  type InvestigationSubmissionState,
} from '@/data/demoInvestigation';
import { inspectEvidenceFiles } from '@/lib/evidenceAttachments';
import {
  buildSubmission,
  getFirstInvalidFieldId,
  validateInvestigation,
} from '@/lib/investigationValidation';
import { ArtifactInput } from '@/features/investigation/ArtifactInput';
import { EvidenceAttachments } from '@/features/investigation/EvidenceAttachments';
import { InvestigationActions } from '@/features/investigation/InvestigationActions';
import { InvestigationGuidance } from '@/features/investigation/InvestigationGuidance';
import { InvestigationModeSelector } from '@/features/investigation/InvestigationModeSelector';
import { PrivacyNotice } from '@/features/investigation/PrivacyNotice';

const chipClass =
  'inline-flex items-center gap-gutter-xs whitespace-nowrap rounded-sm border border-outline px-gutter-md py-gutter-xs font-label text-label-md';

const modeIcons: Record<InvestigationMode, typeof LinkIcon> = {
  url: LinkIcon,
  message: MessageSquare,
  phone: Phone,
  email: Mail,
};

const RESULTS_ROUTE_PREFIX = '/investigations/results/';

/**
 * New Investigation screen (Phase 06), built against the approved Stitch reference
 * (desktop, tablet, mobile).
 *
 * This is a frontend-only demonstration. It validates input format locally, lists attachment
 * metadata locally, shows the approved loading state for a simulated delay, and then opens the
 * existing `/investigations/results/:id` route with a synthetic identifier and clearly labelled
 * demonstration state. It makes no network requests, uploads nothing, and never claims that a
 * URL was visited, externally checked, or analyzed.
 */
export default function NewInvestigationPage() {
  usePageTitle(investigationCopy.page.title);

  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const demoRequest = useDemoRequest();

  // Route state from Overview Quick Actions is read once on mount and validated defensively.
  // Missing or malformed state simply opens the normal empty URL screen.
  const [incoming] = useState(() => parseIncomingInvestigationState(location.state));
  const [mode, setMode] = useState<InvestigationMode>(incoming?.artifactMode ?? 'url');
  const [values, setValues] = useState<InvestigationFormValues>(() =>
    incoming ? valuesFromIncoming(incoming) : { ...emptyInvestigationValues },
  );
  const [errors, setErrors] = useState<InvestigationErrors>({});
  const [attachments, setAttachments] = useState<EvidenceAttachment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [showDemoContext] = useState(Boolean(incoming?.syntheticDemo));
  const submissionRef = useRef<InvestigationSubmissionState | null>(null);

  const { page, demoContext } = investigationCopy;

  function handleModeChange(nextValue: string) {
    if (submitting || !isInvestigationMode(nextValue)) return;
    setMode(nextValue);
    setErrors({});
  }

  function handleFieldChange(field: InvestigationField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    // Errors only describe the active mode; any edit clears them until the next submit.
    setErrors((current) => (Object.keys(current).length > 0 ? {} : current));
  }

  function handleAddFiles(files: File[]) {
    const { accepted, skipped } = inspectEvidenceFiles(files);
    if (accepted.length > 0) {
      const stamp = Date.now();
      setAttachments((current) => [
        ...current,
        ...accepted.map((file, index) => ({
          ...file,
          id: `att-${stamp}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        })),
      ]);
      toast(investigationCopy.toasts.attachedLocally);
    }
    if (skipped.length > 0) {
      toast(investigationCopy.toasts.skippedFiles, { variant: 'error', duration: 5000 });
    }
  }

  function handleRemoveAttachment(id: string) {
    setAttachments((current) => current.filter((attachment) => attachment.id !== id));
    toast(investigationCopy.toasts.attachmentRemoved);
  }

  function handleClear() {
    if (submitting) return;
    demoRequest.cancel();
    submissionRef.current = null;
    setValues({ ...emptyInvestigationValues });
    setErrors({});
    setAttachments([]);
    toast(investigationCopy.toasts.formCleared);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = validateInvestigation(mode, values);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      document.getElementById(getFirstInvalidFieldId(mode))?.focus();
      return;
    }

    setErrors({});
    const built = buildSubmission(mode, values);
    const investigationId = createSyntheticInvestigationId();

    submissionRef.current = {
      investigationId,
      artifact: built.artifact,
      artifactMode: mode,
      syntheticDemo: true,
      ...(built.context ? { context: built.context } : {}),
      ...(attachments.length > 0
        ? {
            attachments: attachments.map(({ name, kind, size }) => ({ name, kind, size })),
          }
        : {}),
    };

    setSubmitting(true);
    demoRequest.run(DEMO_ANALYZE_DELAY_MS, () => {
      const submission = submissionRef.current;
      if (!submission) return;
      navigate(`${RESULTS_ROUTE_PREFIX}${encodeURIComponent(submission.investigationId)}`, {
        state: submission,
      });
    });
  }

  const modeTabItems: TabItem[] = investigationModes.map((item) => ({
    id: item.id,
    label: item.label,
    icon: modeIcons[item.id],
    // Keep the active tab readable while loading, but block switching modes mid-submit.
    disabled: submitting && item.id !== mode,
    content: <ArtifactInput mode={item.id} values={values} errors={errors} onChange={handleFieldChange} />,
  }));

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-gutter-xl">
      <PageHeader
        title={page.title}
        description={page.description}
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: page.title }]}
        actions={
          <>
            <span className={`${chipClass} bg-surface-elevated text-on-surface-variant`}>
              <Layers className="h-3.5 w-3.5 text-on-surface-variant" aria-hidden="true" />
              {page.workspaceChip}
            </span>
            <span
              className={`${chipClass} min-w-0 bg-primary-container text-on-primary-container`}
              title={page.demoChipDescription}
            >
              <span className="truncate">{page.demoChip}</span>
              <span className="sr-only"> — {page.demoChipDescription}</span>
            </span>
          </>
        }
      />

      {showDemoContext ? (
        <div
          id="demo-context-banner"
          role="status"
          className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
            <span className="font-medium text-on-surface">{demoContext.title}</span>{' '}
            {demoContext.body}
          </p>
        </div>
      ) : null}

      <form
        id="investigation-form"
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-gutter-xl"
      >
        <section
          aria-label="Investigation input workspace"
          className="flex flex-col gap-gutter-xl rounded-md border border-outline bg-surface p-gutter-xl lg:p-8"
        >
          <InvestigationModeSelector
            items={modeTabItems}
            value={mode}
            onValueChange={handleModeChange}
          />

          <div className="border-t border-outline-subtle" aria-hidden="true" />

          <EvidenceAttachments
            attachments={attachments}
            onAddFiles={handleAddFiles}
            onRemove={handleRemoveAttachment}
          />

          <PrivacyNotice />

          <InvestigationActions submitting={submitting} onClear={handleClear} />
        </section>
      </form>

      <InvestigationGuidance />
    </div>
  );
}
