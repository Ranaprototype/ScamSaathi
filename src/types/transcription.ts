/** Shared frontend types for Phase 20 Sarvam Mayura message transcription. */

export interface StoredAudioTranscription {
  /** Machine-generated transcript returned by Sarvam Saaras v4. */
  transcript: string;
  /** Detected source language (may be null when auto-detected). */
  languageCode: string | null;
  /** Language-detection confidence (0 to 1), present only for auto-detection. */
  languageProbability: number | null;
  /** Sarvam provider request reference. */
  requestId: string | null;
  /** Model used for transcription. */
  model: string;
}

/** In-memory-only transcription result kept in the New Investigation screen. */
export interface StoredTranscriptionState {
  /** The file selected by the user (kept in memory only while the workflow is open). */
  file: File | null;
  /** Raw machine-generated transcript returned by Sarvam Saaras v4. */
  transcription: StoredAudioTranscription | null;
  /** User-confirmed transcript (may differ from the raw transcript after editing). */
  confirmedTranscript: string | null;
  /** Whether the user has explicitly confirmed the transcript. */
  transcriptConfirmed: boolean;
}
