export type PasswordRequirementKey = 'length' | 'uppercase' | 'number' | 'special';

export interface PasswordRequirement {
  key: PasswordRequirementKey;
  label: string;
  test: (password: string) => boolean;
}

/** Password policy taken from the approved Stitch registration and reset screens. */
export const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
  { key: 'length', label: '12+ characters', test: (value) => value.length >= 12 },
  { key: 'uppercase', label: 'Uppercase letter', test: (value) => /[A-Z]/.test(value) },
  { key: 'number', label: 'Number (0-9)', test: (value) => /[0-9]/.test(value) },
  { key: 'special', label: 'Special character', test: (value) => /[^A-Za-z0-9]/.test(value) },
];

export type PasswordStrengthLabel =
  | 'Strength: —'
  | 'Strength: Weak'
  | 'Strength: Moderate'
  | 'Strength: Strong';

export interface PasswordEvaluation {
  results: Record<PasswordRequirementKey, boolean>;
  score: number;
  isStrong: boolean;
  empty: boolean;
  label: PasswordStrengthLabel;
}

/** Evaluates the four approved password requirements and returns the strength label. */
export function evaluatePassword(password: string): PasswordEvaluation {
  const results = PASSWORD_REQUIREMENTS.reduce(
    (accumulator, requirement) => {
      accumulator[requirement.key] = requirement.test(password);
      return accumulator;
    },
    {} as Record<PasswordRequirementKey, boolean>,
  );

  const score = PASSWORD_REQUIREMENTS.filter((requirement) => results[requirement.key]).length;
  const empty = password.length === 0;

  const label: PasswordStrengthLabel = empty
    ? 'Strength: —'
    : score <= 1
      ? 'Strength: Weak'
      : score <= 3
        ? 'Strength: Moderate'
        : 'Strength: Strong';

  return { results, score, isStrong: score === PASSWORD_REQUIREMENTS.length, empty, label };
}
