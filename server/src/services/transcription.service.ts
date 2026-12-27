import type { SarvamService } from './sarvam.service.js';
import { SAARAS_MODEL } from '../schemas/transcription.schema.js';

export interface TranscribeAudioResult {
  transcript: string;
  languageCode: string | null;
  languageProbability: number | null;
  requestId: string | null;
  model: string;
}

export class TranscriptionService {
  private readonly sarvam: SarvamService;

  constructor(sarvam: SarvamService) {
    this.sarvam = sarvam;
  }

  async transcribeAudio(
    filePath: string,
    requestId: string,
  ): Promise<TranscribeAudioResult> {
    const result = await this.sarvam.transcribeAudio(filePath, requestId);

    return {
      transcript: result.transcript,
      languageCode: result.languageCode,
      languageProbability: result.languageProbability,
      requestId: result.requestId,
      model: SAARAS_MODEL,
    };
  }
}
