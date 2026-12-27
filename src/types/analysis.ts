/** Shared frontend types for Phase 19 Sarvam 105B message analysis. */

export const ANALYSIS_LANGUAGES = [
  'auto',
  'hi-IN',
  'bn-IN',
  'ta-IN',
  'te-IN',
  'gu-IN',
  'kn-IN',
  'ml-IN',
  'mr-IN',
  'pa-IN',
  'od-IN',
  'en-IN',
] as const;

export type AnalysisLanguage = (typeof ANALYSIS_LANGUAGES)[number];

export interface AnalyzeMessageRequest {
  message: string;
  language: AnalysisLanguage;
  consent: true;
}

export interface AnalysisObservation {
  title: string;
  explanation: string;
  evidence: string;
}

export interface PotentialScamIndicator {
  label: string;
  explanation: string;
  message_excerpt: string;
}

export interface AiMessageAnalysis {
  summary: string;
  observations: AnalysisObservation[];
  potential_indicators: PotentialScamIndicator[];
  recommended_precautions: string[];
  limitations: string[];
}

export interface AnalysisProviderMetadata {
  provider: 'Sarvam';
  model: string;
  aiGenerated: true;
}

export interface AnalyzeMessageSuccessResponse {
  success: true;
  requestId: string;
  analysis: AiMessageAnalysis;
  metadata: AnalysisProviderMetadata;
}

export interface AnalysisApiErrorBody {
  success: false;
  requestId: string;
  error: {
    code: string;
    message: string;
  };
}

import type { StoredAnalysisTranslation } from '@/types/translation';
import type { StoredAudioTranscription } from '@/types/transcription';

export interface StoredAiMessageResult {
  id: string;
  /** Original user-provided message, preserved as Observed Facts. */
  message: string;
  /** Phase 20: which text Sarvam 105B analyzed. Undefined on legacy results means original. */
  analysisInput?: 'original' | 'translated';
  /** Present only when analysis used Sarvam Mayura translated text. */
  translation?: StoredAnalysisTranslation;
  /** Phase 21: present when analysis used a Sarvam Saaras v4 transcript. */
  audioTranscription?: StoredAudioTranscription;
  /** Phase 22: present when analysis used Sarvam Vision Document AI extracted text. */
  documentParse?: {
    jobId: string | null;
    status: string | null;
    parsedText: string;
  };
  requestId: string;
  analysis: AiMessageAnalysis;
  metadata: AnalysisProviderMetadata;
}
