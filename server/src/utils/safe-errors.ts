/** Safe, consistent error types and response envelopes. */

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'CONSENT_REQUIRED'
  | 'TRANSCRIPTION_INVALID_INPUT'
  | 'TRANSCRIPTION_CONSENT_REQUIRED'
  | 'TRANSCRIPTION_UNSUPPORTED_FORMAT'
  | 'TRANSCRIPTION_TOO_LONG'
  | 'TRANSCRIPTION_TOO_LARGE'
  | 'DOCUMENT_INVALID_INPUT'
  | 'DOCUMENT_CONSENT_REQUIRED'
  | 'DOCUMENT_UNSUPPORTED_FORMAT'
  | 'DOCUMENT_TOO_LONG'
  | 'DOCUMENT_TOO_LARGE'
  | 'TRANSLATION_INVALID_INPUT'
  | 'TRANSLATION_CONSENT_REQUIRED'
  | 'TRANSLATION_UNSUPPORTED_LANGUAGE'
  | 'TRANSLATION_TOO_LONG'
  | 'PAYLOAD_TOO_LARGE'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'MISSING_API_CONFIGURATION'
  | 'RATE_LIMIT_EXCEEDED'
  | 'PROVIDER_AUTHENTICATION_FAILED'
  | 'INSUFFICIENT_PROVIDER_CREDITS'
  | 'PROVIDER_TIMEOUT'
  | 'INVALID_PROVIDER_RESPONSE'
  | 'PROVIDER_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface ErrorEnvelope {
  success: false;
  requestId: string;
  error: {
    code: ErrorCode;
    message: string;
  };
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;

  constructor(code: ErrorCode, statusCode: number, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function toErrorEnvelope(
  requestId: string,
  code: ErrorCode,
  message: string,
): ErrorEnvelope {
  return {
    success: false,
    requestId,
    error: { code, message },
  };
}
