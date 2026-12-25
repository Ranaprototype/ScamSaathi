/**
 * Synthetic demonstration copy, mode definitions, and fixtures for the New Investigation screen.
 *
 * The screen is a frontend-only demonstration: no network requests are made, no files are
 * uploaded or read, and submitting only opens a clearly labelled synthetic results placeholder.
 * Labels, identifiers, and copy mirror the approved Stitch New Investigation reference
 * (desktop / tablet / mobile).
 */

import type { ArtifactModeId } from '@/data/demoOverview';

/** Modes offered on the New Investigation screen. URL, Message, and Phone match Overview. */
export type InvestigationMode = ArtifactModeId | 'email';

export interface InvestigationModeMeta {
  id: InvestigationMode;
  label: string;
}

export const investigationModes: InvestigationModeMeta[] = [
  { id: 'url', label: 'URL' },
  { id: 'message', label: 'Message' },
  { id: 'phone', label: 'Phone Number' },
  { id: 'email', label: 'Email' },
];

export function isInvestigationMode(value: unknown): value is InvestigationMode {
  return (
    typeof value === 'string' && investigationModes.some((mode) => mode.id === value)
  );
}

export const DEFAULT_PHONE_COUNTRY = '+1';

export interface PhoneCountryOption {
  value: string;
  label: string;
}

/** Country codes offered in the Stitch reference. The default mirrors the reference. */
export const phoneCountryOptions: PhoneCountryOption[] = [
  { value: '+1', label: '+1 (US / CA)' },
  { value: '+91', label: '+91 (IN)' },
  { value: '+44', label: '+44 (UK)' },
  { value: '+61', label: '+61 (AU)' },
  { value: '+65', label: '+65 (SG)' },
  { value: '+49', label: '+49 (DE)' },
];

export interface InvestigationFormValues {
  url: string;
  message: string;
  phone: string;
  phoneCountry: string;
  phoneContext: string;
  emailSender: string;
  emailSubject: string;
  emailBody: string;
}

export const emptyInvestigationValues: InvestigationFormValues = {
  url: '',
  message: '',
  phone: '',
  phoneCountry: DEFAULT_PHONE_COUNTRY,
  phoneContext: '',
  emailSender: '',
  emailSubject: '',
  emailBody: '',
};

export type InvestigationField = keyof InvestigationFormValues;
export type InvestigationErrors = Partial<Record<InvestigationField, string>>;

export type AttachmentKind = 'Screenshot' | 'Document' | 'Audio recording';

export interface EvidenceAttachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  size: string;
}

/** Route state emitted by the Overview Quick Actions panel and consumed on this screen. */
export interface IncomingInvestigationState {
  artifact: string;
  artifactMode: InvestigationMode;
  syntheticDemo: boolean;
}

/**
 * Parses arbitrary history state defensively. Invalid or missing state is ignored (the screen
 * opens empty in the default URL mode) rather than being coerced into a guessed mode.
 */
export function parseIncomingInvestigationState(state: unknown): IncomingInvestigationState | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = state as Record<string, unknown>;
  if (!isInvestigationMode(candidate.artifactMode)) return null;

  return {
    artifact: typeof candidate.artifact === 'string' ? candidate.artifact : '',
    artifactMode: candidate.artifactMode,
    syntheticDemo: candidate.syntheticDemo === true,
  };
}

/** Maps validated incoming state onto the matching mode's field. */
export function valuesFromIncoming(
  incoming: IncomingInvestigationState,
): InvestigationFormValues {
  const values: InvestigationFormValues = { ...emptyInvestigationValues };
  const { artifact, artifactMode } = incoming;

  if (artifactMode === 'url') {
    values.url = artifact;
  } else if (artifactMode === 'message') {
    values.message = artifact;
  } else if (artifactMode === 'phone') {
    values.phone = artifact;
    const matchedCountry = phoneCountryOptions.find(
      (option) =>
        artifact.startsWith(option.value) &&
        /^(?:\D|$)/.test(artifact.slice(option.value.length, option.value.length + 1)),
    );
    if (matchedCountry) values.phoneCountry = matchedCountry.value;
  } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(artifact.trim())) {
    values.emailSender = artifact;
  } else {
    values.emailBody = artifact;
  }

  return values;
}

/** State handed to the existing `/investigations/results/:id` route. Always synthetic. */
export interface InvestigationSubmissionState {
  investigationId: string;
  artifact: string;
  artifactMode: InvestigationMode;
  syntheticDemo: true;
  context?: string;
  attachments?: Array<{ name: string; kind: AttachmentKind; size: string }>;
}

/** Short simulated loading delay matching the Stitch interaction state. */
export const DEMO_ANALYZE_DELAY_MS = 1000;

/** Synthetic investigation identifier, clearly distinguishable from fixture IDs. */
export function createSyntheticInvestigationId(): string {
  const suffix = Date.now().toString(36).toUpperCase().slice(-6);
  return `INV-DEMO-${suffix}`;
}

export const ATTACHMENT_ACCEPT = '.png,.jpg,.jpeg,.webp,.pdf,.txt,.eml,.mp3,.wav,.m4a';
export const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;

export const investigationCopy = {
  page: {
    title: 'New Investigation',
    description:
      'Analyze suspicious URLs, messages, emails, and phone numbers using evidence-based threat intelligence.',
    workspaceChip: 'Personal Workspace',
    demoChip: 'Demonstration Mode',
    demoChipDescription:
      'Demonstration preview only. Nothing is sent to a server and no real analysis is performed.',
  },
  demoContext: {
    title: 'Demonstration context.',
    body: 'Opened from Overview Quick Actions with synthetic demonstration data. Submitting runs a simulated frontend preview only — no external lookup, upload, or real analysis is performed.',
  },
  selector: {
    heading: '1. Select Artifact Type',
    helper: 'Choose the format of the suspicious content',
    tablistLabel: 'Artifact input modes',
  },
  url: {
    label: 'Suspicious URL or Domain',
    badgeIdle: 'Include http:// or https://',
    badgeValid: 'Valid URL format',
    badgeInvalid: 'Enter a complete URL (e.g. https://example.com)',
    placeholder: 'https://example.com',
    helper:
      'In the full product, ScamSaathi inspects domain registration metadata, redirect chains, and known indicator patterns without visiting the link from your browser. This demonstration preview checks URL format only.',
    errorRequired: 'Enter a suspicious URL or domain to investigate.',
    errorInvalid:
      'Enter a complete URL starting with http:// or https:// (e.g. https://example.com).',
  },
  message: {
    label: 'SMS or WhatsApp Message Content',
    placeholder: 'Paste suspicious SMS or WhatsApp message here.',
    helper:
      'Remove personal account numbers, OTPs, or private addresses if they are not needed for analysis.',
    maxLength: 2000,
    counterSuffix: ' / 2,000 characters',
    errorRequired: 'Enter or paste the suspicious message content.',
  },
  phone: {
    label: 'Phone Number',
    countryLabel: 'Country code',
    placeholder: '555-0194',
    contextLabel: 'Optional Context',
    contextPlaceholder: 'e.g., Unsolicited bank fraud desk call requesting remote screen access',
    errorRequired: 'Enter the phone number you want to investigate.',
    errorInvalid:
      'Enter a valid phone number using 6–15 digits (spaces, dashes, parentheses, or + country code are allowed).',
  },
  email: {
    senderLabel: 'Sender Email Address',
    senderPlaceholder: 'support@example-verify.com',
    subjectLabel: 'Subject',
    subjectPlaceholder: 'e.g., Action required: Unusual account sign-in',
    bodyLabel: 'Email Content',
    bodyPlaceholder: 'Paste the email body, links, or raw authentication headers here...',
    errorRequired: 'Enter a sender email address or paste the email content.',
    errorInvalidSender: 'Enter a valid sender email address (e.g. support@example.com).',
  },
  attachments: {
    heading: '2. Evidence Attachments',
    optionalBadge: 'Optional',
    helper: 'Screenshots, documents, or voice recordings',
    dropTitle: 'Drag and drop files here, or browse from your device',
    formats:
      'Screenshots (PNG, JPG, WebP), Documents (PDF, TXT, EML), Audio (MP3, WAV, M4A) · Max 25 MB each',
    browseLabel: 'Browse files',
    listLabel: 'Attached evidence files',
    removeLabel: 'Remove',
    demoNote:
      'Demonstration preview: attached files stay in this browser tab and are not uploaded, stored, or analyzed.',
  },
  privacy: {
    title: 'Privacy & Data Handling',
    bullets: [
      'Personal information is handled carefully and isolated to your workspace.',
      'Sensitive identifiers should be removed before any community sharing.',
      'Submitting an investigation does not automatically publish a community report.',
    ],
    actionLabel: 'Privacy details',
    modalTitle: 'Privacy & Data Handling',
    modalParagraphs: [
      'Investigations you submit remain private to your Personal Workspace by default. Nothing is shared with the Community Protection Network unless you explicitly submit an anonymized report.',
      'Before any optional community sharing, ScamSaathi prompts you to redact personal names, phone digits, account numbers, and private addresses.',
    ],
    modalDemoNote:
      'Demonstration preview: this screen does not send, store, or analyze anything you enter. Submitting only opens a synthetic, clearly labelled demonstration results screen.',
    understoodLabel: 'Understood',
  },
  actions: {
    disclaimer:
      'Investigation results are evidence-based assessments, not guarantees of safety or fraud.',
    clearLabel: 'Clear Form',
    submitLabel: 'Investigate Artifact',
    loadingLabel: 'Analyzing artifact...',
    loadingAnnouncement: 'Analyzing artifact. Preparing a demonstration investigation preview.',
  },
  guidelines: {
    sectionLabel: 'Investigation guidelines and supported formats',
    typesTitle: 'Supported Investigation Types',
    typesBody:
      'Submit suspicious web URLs, SMS or WhatsApp messages, email sender addresses and headers, or unknown phone numbers for structured analysis.',
    formatsTitle: 'Accepted File Formats',
    formatsBefore: 'Attach screenshots (',
    formatsScreenshot: 'PNG, JPG, WebP',
    formatsBetweenScreenshot: '), documents (',
    formatsDocument: 'PDF, TXT, EML',
    formatsBetweenDocument: '), or voice recordings (',
    formatsAudio: 'MP3, WAV, M4A',
    formatsAfter: ') up to 25 MB.',
    worksTitle: 'How Investigation Works',
    worksBody:
      'In the full product, artifacts are inspected in an isolated environment to extract technical indicators, check verified intelligence references, and summarize observable risk signals. This demonstration preview performs no external checks.',
  },
  toasts: {
    formCleared: 'Investigation form cleared.',
    attachmentRemoved: 'Attachment removed.',
    attachedLocally: 'Attached locally (demonstration only).',
    skippedFiles:
      'Some files were not attached. Use PNG, JPG, WebP, PDF, TXT, EML, MP3, WAV, or M4A files up to 25 MB each.',
  },
} as const;
