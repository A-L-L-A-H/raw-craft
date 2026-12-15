/**
 * The categories a skill of the workspace can have.
 *
 * The list was written out again in four places — so a category that was
 * added to one of them was not in the others, and a skill of that
 * category was refused by the route and accepted by the store.
 */
export const SKILL_CATEGORIES = [
  'architecture',
  'security',
  'verification',
  'planning',
  'ui-craft',
] as const;

export type SkillCategory = (typeof SKILL_CATEGORIES)[number];
