/** Shared frontend types for Phase 22 Sarvam Vision Document AI document parsing. */

export const DOCUMENT_MODEL = 'sarvam-vision-v1';
export const DOCUMENT_MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_MAX_PAGES = 20;

export type DocumentContentType = 'printed' | 'handwritten' | 'mixed';

export type DocumentJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'partially_completed'
  | 'failed'
  | 'rejected';

export interface DocumentBlock {
  blockId: string;
  text: string | null;
  layoutTag: string | null;
  readingOrder: number | null;
  coordinates: { x1?: number; y1?: number; x2?: number; y2?: number } | null;
  bboxNorm: number[] | null;
}

export interface DocumentPage {
  pageNum: number | null;
  status: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  blocks: DocumentBlock[];
}

export interface DocumentResult {
  filename: string | null;
  pageCount: number | null;
  language: string | null;
  status: string | null;
  partial: boolean | null;
  warnings: unknown[] | null;
  pages: DocumentPage[];
}

/** In-memory-only document parse result kept in the New Investigation screen. */
export interface StoredDocumentParse {
  /** The file selected by the user (kept in memory only while the workflow is open). */
  file: File | null;
  /** The document job returned by the backend after submission. */
  jobId: string | null;
  /** Current job status. */
  status: DocumentJobStatus | null;
  /** Parsed document content, available after a terminal status. */
  parsed: DocumentResult | null;
  /** User-edited document text (may differ from raw machine-extracted text). */
  editedText: string | null;
  /** Whether the user has explicitly confirmed the text as investigation evidence. */
  textConfirmed: boolean;
  /** Whether the user has chosen to send the confirmed text to Sarvam 105B. */
  wantsTextAnalysis: boolean;
  /** Explicit 105B analysis consent for sending the confirmed text. */
  analysisConsent: boolean;
  /** Parse error state, if any. */
  error: { message: string; requestId?: string; retryable: boolean } | null;
  /** True while a document request (submit/status/results) is in flight. */
  parsing: boolean;
  /** True while the 105B analysis of the confirmed text is in flight. */
  analyzing: boolean;
}
