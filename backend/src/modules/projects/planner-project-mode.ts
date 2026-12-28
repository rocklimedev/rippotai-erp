export type PlannerProjectMode = 'DESIGN' | 'BUILD';

/** Only explicit engagement types count; building categories are not service modes. */
export function normalizePlannerProjectMode(value: unknown): PlannerProjectMode | null {
  const key = String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (['DESIGN', 'DESIGN_ONLY', 'DESIGN_BASED', 'DESIGN_CONSULTANCY', 'CONSULTANCY'].includes(key)) return 'DESIGN';
  if (['BUILD', 'BUILD_ONLY', 'BUILD_BASED', 'DESIGN_BUILD', 'DESIGN_AND_BUILD', 'TURNKEY', 'PMC'].includes(key)) return 'BUILD';
  return null;
}
