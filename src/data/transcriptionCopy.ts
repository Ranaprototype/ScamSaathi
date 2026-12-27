/**
 * Copy and helper constants for Phase 21 Sarvam Saaras v4 message transcription.
 *
 * Transcription is optional and deliberately separate from Sarvam 105B analysis.
 * Saaras v4 converts speech to text; it does not detect scams or assign risk.
 */

import { type StoredAudioTranscription } from '@/types/transcription';

export interface TranscriptionFileInfo {
  name: string;
  size: number;
  type: string;
}

/** Supported audio file extensions for the voice transcription workflow. */
export const SUPPORTED_AUDIO_EXTENSIONS = [
  '.wav',
  '.mp3',
  '.aac',
  '.aiff',
  '.ogg',
  '.opus',
  '.flac',
  '.mp4',
  '.m4a',
  '.amr',
  '.wma',
  '.webm',
];

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const transcriptionCopy = {
  panel: {
    heading: 'Voice Transcription',
    tag: 'Optional · Sarvam Saaras v4',
    description:
      'Optionally transcribe an audio recording with Sarvam Saaras v4 to help understand its contents. Transcription is separate from AI analysis and never replaces your original recording.',
    fileLabel: 'Select audio recording',
    fileHint:
      'Supported formats: WAV, MP3, AAC, AIFF, OGG, Opus, FLAC, MP4/M4A, AMR, WMA and WebM. Recordings up to 30 seconds are supported.',
    fileSelected: 'Selected recording',
    sizeLabel: 'Size',
    durationLabel: 'Duration',
    removeLabel: 'Remove recording',
    replaceLabel: 'Replace recording',
    consentLabel: 'Transcribe audio',
    transcribingLabel: 'Transcribing audio with Sarvam Saaras v4...',
    transcribingAnnouncement:
      'Sending your audio recording to Sarvam Saaras v4 through the ScamSaathi backend for transcription.',
    localTooLongError:
      "This recording is longer than the 30-second transcription limit. Use a shorter recording.",
    genericError: 'Transcription could not be completed. Please try again.',
  },
  consent: {
    paragraphs: [
      'Your audio recording will be sent to Sarvam Saaras v4 through the ScamSaathi backend for speech-to-text transcription. The recording may contain personal or sensitive information.',
      'Sarvam Saaras v4 is an external service and processes the recording under its own terms and data-retention settings. No automatic redaction is applied before sending; this is not an anonymisation guarantee. Transcription uses the recording exactly as submitted.',
      'ScamSaathi does not store your recording or transcript. Transcription results stay in this browser tab memory only and are cleared when you change the recording, clear the form, or leave the page.',
      'Transcription only converts speech to text. It does not determine whether a recording is fraudulent, verify a speaker, check a link, or assign a risk classification.',
    ],
    checkboxLabel:
      'I understand and consent to sending this audio recording to Sarvam Saaras v4 for transcription',
    requiredError:
      'Confirm your consent before sending the audio recording for transcription.',
  },
  result: {
    heading: 'Transcription Result',
    tag: 'Sarvam Saaras v4 · automated transcription',
    transcriptLabel: 'Transcript',
    transcriptBadge: 'Machine-generated',
    originalLabel: 'ORIGINAL TRANSCRIPT',
    confirmedLabel: 'Confirmed transcript',
    copyLabel: 'Copy transcript',
    copiedToast: 'Transcript copied to clipboard.',
    copyFailedToast: 'Copy failed — select the transcript text shown above instead.',
    editLabel: 'Edit transcript',
    confirmLabel: 'Confirm transcript',
    reTranscribeLabel: 'Re-transcribe',
    removeRecordingLabel: 'Remove recording',
    sourceLabel: 'Detected source language',
    modelLabel: 'Model',
    disclaimer:
      'This transcript was generated automatically and may contain recognition errors. Review and correct it before using it for scam analysis.',
    confirmationNotice:
      'The transcript below is confirmed as your analysis input. It will be treated as user-provided evidence and preserved as Observed Facts.',
    analysisChoiceLegend: 'What to do with the confirmed transcript',
    analysisChoiceAnalyzeLabel: 'Analyze transcript for scam indicators',
    analysisChoiceAnalyzeDescription:
      'Sends the confirmed transcript to Sarvam 105B through the ScamSaathi backend for AI analysis. A separate consent is required.',
    analysisChoiceKeepLabel: 'Keep transcript without analysis',
    analysisChoiceKeepDescription:
      'Keeps the confirmed transcript in this screen without sending it for AI analysis.',
    analysisInputNoteLabel: 'Analysis input: Confirmed transcript (Sarvam Saaras v4).',
    analysisInputNoteBody:
      'The AI analysis will be based on the confirmed transcript above, not the original recording. Your confirmed transcript is preserved as user-provided evidence.',
  },
  error: {
    heading: 'Transcription could not be completed',
    referencePrefix: 'Reference: ',
    noFallbackNote:
      'Your recording was not changed and no demonstration transcript was substituted. You can re-record or retry manually.',
    retryLabel: 'Try Again',
    retryingLabel: 'Retrying...',
  },
} as const;

export function transcriptionLanguageLabel(
  transcription: StoredAudioTranscription | null,
): string {
  if (!transcription) return '';
  const code = transcription.languageCode ?? 'undetermined';
  const prob =
    transcription.languageProbability != null
      ? ` (${(transcription.languageProbability * 100).toFixed(0)}% detection confidence)`
      : '';
  return `${code}${prob}`;
}
