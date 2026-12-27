import type { AppConfig } from '../config/env.js';
import type {
  AiModelAnalysis,
  AnalyzeMessageRequest,
} from '../schemas/analysis.schema.js';
import type { SarvamService } from './sarvam.service.js';

export interface AnalyzeMessageSuccessBody {
  success: true;
  requestId: string;
  analysis: AiModelAnalysis;
  metadata: {
    provider: 'Sarvam';
    model: string;
    aiGenerated: true;
  };
}

export class AnalysisService {
  private readonly sarvam: SarvamService;
  private readonly config: AppConfig;

  constructor(sarvam: SarvamService, config: AppConfig) {
    this.sarvam = sarvam;
    this.config = config;
  }

  async analyzeMessage(
    request: AnalyzeMessageRequest,
    requestId: string,
  ): Promise<AnalyzeMessageSuccessBody> {
    const result = await this.sarvam.analyzeMessage(
      request.message,
      request.language,
      requestId,
    );

    return {
      success: true,
      requestId,
      analysis: result.analysis,
      metadata: {
        provider: 'Sarvam',
        model: result.model || this.config.sarvamModel,
        aiGenerated: true,
      },
    };
  }
}
