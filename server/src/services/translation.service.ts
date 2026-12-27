import {
  MAYURA_MODEL,
  type MayuraLanguage,
  type TranslateMessageRequest,
} from '../schemas/translation.schema.js';
import type { SarvamService } from './sarvam.service.js';

export interface TranslateMessageSuccessBody {
  success: true;
  requestId: string;
  translation: {
    originalText: string;
    translatedText: string;
    sourceLanguage: MayuraLanguage;
    targetLanguage: MayuraLanguage;
  };
  metadata: {
    provider: 'Sarvam';
    model: typeof MAYURA_MODEL;
    aiGenerated: true;
  };
}

export class TranslationService {
  private readonly sarvam: SarvamService;

  constructor(sarvam: SarvamService) {
    this.sarvam = sarvam;
  }

  async translateMessage(
    request: TranslateMessageRequest,
    requestId: string,
  ): Promise<TranslateMessageSuccessBody> {
    const result = await this.sarvam.translateText(request, requestId);

    return {
      success: true,
      requestId,
      translation: {
        originalText: request.input,
        translatedText: result.translatedText,
        sourceLanguage: result.sourceLanguage,
        targetLanguage: request.targetLanguage,
      },
      metadata: {
        provider: 'Sarvam',
        model: MAYURA_MODEL,
        aiGenerated: true,
      },
    };
  }
}
