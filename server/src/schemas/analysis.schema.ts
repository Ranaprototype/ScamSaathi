import { z } from 'zod';

/** Supported Sarvam 105B language inputs for Phase 19 message analysis. */
export const SUPPORTED_LANGUAGES = [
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

export type AnalysisLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function createAnalyzeMessageRequestSchema(maxMessageLength: number) {
  return z
    .object({
      message: z
        .string()
        .max(maxMessageLength)
        .refine((value) => value.trim().length > 0, {
          message: 'Message must not be empty.',
        }),
      language: z.enum(SUPPORTED_LANGUAGES),
      consent: z.literal(true),
    })
    .strict();
}

export type AnalyzeMessageRequest = z.infer<
  ReturnType<typeof createAnalyzeMessageRequestSchema>
>;

const observationSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    explanation: z.string().trim().min(1).max(600),
    evidence: z.string().trim().min(1).max(300),
  })
  .strict();

const potentialIndicatorSchema = z
  .object({
    label: z.string().trim().min(1).max(120),
    explanation: z.string().trim().min(1).max(500),
    message_excerpt: z.string().trim().max(300),
  })
  .strict();

/**
 * Strict validation of the model-produced analysis object.
 * `.strict()` rejects unexpected fields such as final risk classifications or confidence scores.
 */
export const aiModelAnalysisSchema = z
  .object({
    summary: z.string().trim().min(1).max(1000),
    observations: z.array(observationSchema).max(8),
    potential_indicators: z.array(potentialIndicatorSchema).max(10),
    recommended_precautions: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
    limitations: z.array(z.string().trim().min(1).max(300)).min(1).max(6),
  })
  .strict();

export type AiModelAnalysis = z.infer<typeof aiModelAnalysisSchema>;

/** Minimal upstream Sarvam V2 chat-completions response envelope check. */
export const sarvamChatCompletionResponseSchema = z
  .object({
    choices: z
      .array(
        z
          .object({
            message: z
              .object({
                content: z.string().nullable().optional(),
              })
              .passthrough(),
          })
          .passthrough(),
      )
      .min(1),
  })
  .passthrough();

/** JSON Schema sent to Sarvam's structured-output `response_format`. */
export const aiAnalysisJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'summary',
    'observations',
    'potential_indicators',
    'recommended_precautions',
    'limitations',
  ],
  properties: {
    summary: {
      type: 'string',
      description:
        'Plain-language summary of what the supplied message appears to be and what may be suspicious. Must not assign a final risk classification or declare the message harmless.',
    },
    observations: {
      type: 'array',
      description:
        'Analytical observations about the supplied message. Each item must explain a specific observation grounded in the message text.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'explanation', 'evidence'],
        properties: {
          title: { type: 'string', description: 'Short observation title.' },
          explanation: {
            type: 'string',
            description: 'Why this observation matters, without declaring definite fraud.',
          },
          evidence: {
            type: 'string',
            description:
              'Short quote or specific reference from the supplied message that supports this observation. Do not invent quotes.',
          },
        },
      },
    },
    potential_indicators: {
      type: 'array',
      description:
        'Potential scam indicators noticed in the message. May be empty when no specific indicator is present; never invent indicators.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'explanation', 'message_excerpt'],
        properties: {
          label: { type: 'string', description: 'Short indicator label.' },
          explanation: {
            type: 'string',
            description: 'Why this might indicate a scam pattern. Use cautious, non-definitive language.',
          },
          message_excerpt: {
            type: 'string',
            description:
              'Short excerpt from the supplied message, or an empty string when no excerpt applies.',
          },
        },
      },
    },
    recommended_precautions: {
      type: 'array',
      description: 'Practical precautions the user can take before responding or paying.',
      items: { type: 'string' },
    },
    limitations: {
      type: 'array',
      description:
        'What could not be verified from the message alone and why the AI output may be wrong or incomplete.',
      items: { type: 'string' },
    },
  },
} as const;
