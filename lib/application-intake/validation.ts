import { APPLICATION_GROUPS, EXPERTISES, validateApplication, type ApplicationValues } from '@/lib/application';

const applicationKeys = new Set(['expertise','amount','repaymentMonths','currency', ...APPLICATION_GROUPS.flatMap(group => group.fields.map(field => field.key))]);
export function validateIntake(values: unknown, certified: unknown): values is ApplicationValues {
  if (certified !== true || !values || typeof values !== 'object' || Array.isArray(values)) return false;
  const input = values as Record<string, unknown>;
  if (Object.keys(input).some(key => !applicationKeys.has(key))) return false;
  if (Object.values(input).some(value => typeof value !== 'string')) return false;
  const normalized = input as ApplicationValues;
  if (!EXPERTISES.includes(normalized.expertise as typeof EXPERTISES[number])) return false;
  return Object.keys(validateApplication(normalized, true)).length === 0;
}
