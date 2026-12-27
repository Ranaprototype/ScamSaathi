import { z } from 'zod';

/**
 * Sarvam Saaras v4 speech-to-text transcription schema (Phase 21).
 *
 * Constants mirror the official Saaras v4 documentation (verified 2026-12-27):
 * - POST https://api.sarvam.ai/speech-to-text (multipart/form-data)
 * - model saaras:v4 (default, recommended)
 * - mode transcribe (default, the only mode implemented in this phase)
 * - REST limit: 30 seconds per request
 * - Supported formats: WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM
 * - Automatic language detection supported (language_code 'unknown' or omitted)
 *
 * Duration validation note: Node.js built-ins do not include an audio decoder, and no audio
 * decoding dependency was added to keep the dependency surface minimal. Reliable server-side
 * duration validation is therefore implemented only for WAV (via RIFF header parsing, no
 * dependency). For other formats the strongest reliable upload controls are enforced (file
 * size cap, MIME type, extension, magic bytes) and Sarvam itself rejects audio over 30s
 * with HTTP 400, which this backend maps to a safe transcription error.
 */

export const SAARAS_MODEL = 'saaras:v4';
export const SAARAS_MODE = 'transcribe';
export const SAARAS_MAX_DURATION_SECONDS = 30;

/**
 * Conservative upload size cap (25 MB). Well above any 30-second audio clip even at high
 * bitrates, but bounded so oversized uploads are rejected before buffering into memory.
 */
export const TRANSCRIPTION_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

/** MIME types accepted for upload, mapped to their file extensions and magic bytes. */
export interface AudioFormat {
  mime: string;
  extensions: string[];
  /** Magic-byte prefixes (hex, lowercase) used to validate file signature. */
  magicBytes: string[][];
}

export const SUPPORTED_AUDIO_FORMATS: AudioFormat[] = [
  {
    mime: 'audio/wav',
    extensions: ['.wav'],
    magicBytes: [['52', '49', '46', '46']], // RIFF
  },
  {
    mime: 'audio/mpeg',
    extensions: ['.mp3'],
    magicBytes: [['ff', 'fb'], ['ff', 'f3'], ['ff', 'f2']], // MPEG audio frame sync
  },
  {
    mime: 'audio/aac',
    extensions: ['.aac'],
    magicBytes: [['ff', 'f1'], ['ff', 'f9']], // ADTS sync word
  },
  {
    mime: 'audio/aiff',
    extensions: ['.aiff', '.aif'],
    magicBytes: [['46', '4f', '52', '4d']], // FORM
  },
  {
    mime: 'audio/ogg',
    extensions: ['.ogg'],
    magicBytes: [['4f', 'gg', '53', '00']], // OggS
  },
  {
    mime: 'audio/opus',
    extensions: ['.opus'],
    magicBytes: [['4f', 'gg', '53', '00']], // OggS (Opus in Ogg container)
  },
  {
    mime: 'audio/flac',
    extensions: ['.flac'],
    magicBytes: [['66', '4c', '61', '43']], // fLaC
  },
  {
    mime: 'audio/mp4',
    extensions: ['.mp4'],
    magicBytes: [['00', '00', '00', '18', '66', '74', '79', '70']], // ftyp box
  },
  {
    mime: 'audio/m4a',
    extensions: ['.m4a'],
    magicBytes: [['00', '00', '00', '18', '66', '74', '79', '70']], // ftyp box
  },
  {
    mime: 'audio/amr',
    extensions: ['.amr'],
    magicBytes: [['23', '21', '41,', '4d', '52']], // #AMR
  },
  {
    mime: 'audio/wma',
    extensions: ['.wma'],
    magicBytes: [['30', '26', 'b2', '75', '8e', '66', 'cf', '11']], // ASF GUID
  },
  {
    mime: 'audio/webm',
    extensions: ['.webm'],
    magicBytes: [['1a', '45', 'df', 'a3']], // EBML
  },
] as const;

export type SupportedAudioMime = (typeof SUPPORTED_AUDIO_FORMATS)[number]['mime'];

export function mimeToExtensions(mime: string): string[] | undefined {
  const format = SUPPORTED_AUDIO_FORMATS.find((f) => f.mime === mime);
  return format ? format.extensions : undefined;
}

export function extensionToMime(extension: string): SupportedAudioMime | undefined {
  const lower = extension.toLowerCase();
  const format = SUPPORTED_AUDIO_FORMATS.find((f) => f.extensions.includes(lower));
  return format ? format.mime : undefined;
}

export function isSupportedMime(mime: string): boolean {
  return SUPPORTED_AUDIO_FORMATS.some((f) => f.mime === mime);
}

export function isSupportedExtension(extension: string): boolean {
  return SUPPORTED_AUDIO_FORMATS.some((f) => f.extensions.includes(extension.toLowerCase()));
}

/**
 * Validates the file signature (magic bytes) against the declared MIME type.
 * Returns true when the file's leading bytes match one of the format's magic-byte prefixes.
 */
export function validateFileSignature(buffer: Buffer, mime: string): boolean {
  const format = SUPPORTED_AUDIO_FORMATS.find((f) => f.mime === mime);
  if (!format) return false;
  if (buffer.length < 4) return false;
  const header = buffer.slice(0, 4);
  const hex = Array.from(header)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return format.magicBytes.some((pattern) => {
    const patternHex = pattern.join('');
    return hex.startsWith(patternHex);
  });
}

/**
 * Parses a WAV RIFF header to estimate duration in seconds.
 * Returns null when the header is malformed or not a WAV file.
 * Structure: RIFF chunk (12 bytes) + fmt subchunk + data subchunk.
 * duration = dataChunkByteSize / (sampleRate * channels * bitsPerSample / 8)
 */
export function parseWavDurationSeconds(buffer: Buffer): number | null {
  if (buffer.length < 12) return null;
  const riff = buffer.slice(0, 4).toString('latin1');
  const wave = buffer.slice(8, 12).toString('latin1');
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.slice(offset, offset + 4).toString('latin1');
    const chunkSize = buffer.readUInt32LE(offset + 4);
    offset += 8;

    if (chunkId === 'data') {
      // data subchunk found; need fmt subchunk for sample rate/channels/bits.
      // Scan earlier for fmt (usually precedes data). Re-scan from 12.
      let fmtOffset = 12;
      let sampleRate = 0;
      let channels = 0;
      let bitsPerSample = 0;
      let fmtFound = false;
      while (fmtOffset + 8 <= buffer.length && fmtOffset < offset) {
        const id = buffer.slice(fmtOffset, fmtOffset + 4).toString('latin1');
        const size = buffer.readUInt32LE(fmtOffset + 4);
        if (id === 'fmt ') {
          if (size >= 16) {
            sampleRate = buffer.readUInt32LE(fmtOffset + 12);
            channels = buffer.readUInt16LE(fmtOffset + 10);
            bitsPerSample = buffer.readUInt16LE(fmtOffset + 22);
            fmtFound = true;
          }
          break;
        }
        fmtOffset += 8 + size;
      }
      if (!fmtFound || sampleRate === 0 || channels === 0 || bitsPerSample === 0) {
        return null;
      }
      const bytesPerSample = (bitsPerSample / 8) * channels;
      if (bytesPerSample === 0) return null;
      return chunkSize / sampleRate / channels / (bitsPerSample / 8);
    }
    offset += chunkSize;
    // Pad byte for odd chunk sizes.
    if (chunkSize % 2 !== 0) offset += 1;
  }
  return null;
}

/** Strict validation of the multipart transcription request fields. */
export const transcribeAudioRequestSchema = z
  .object({
    consent: z.literal(true),
  })
  .strict();

export type TranscribeAudioRequest = z.infer<typeof transcribeAudioRequestSchema>;

/**
 * Strict validation of the Sarvam Saaras v4 /speech-to-text response.
 * Only documented response fields are accepted; raw provider body is never returned.
 */
export const sarvamTranscriptionResponseSchema = z
  .object({
    request_id: z.union([z.string().trim().min(1).max(256), z.null()]),
    transcript: z.string().refine((value) => value.trim().length > 0, {
      message: 'Transcript must not be empty.',
    }),
    language_code: z.union([z.string().trim().min(1).max(16), z.null()]),
    language_probability: z.union([z.number().min(0).max(1), z.null()]).optional(),
  })
  .strict();

export type SarvamTranscriptionResponse = z.infer<typeof sarvamTranscriptionResponseSchema>;

export interface TranscriptionResult {
  transcript: string;
  languageCode: string | null;
  languageProbability: number | null;
  requestId: string | null;
}
