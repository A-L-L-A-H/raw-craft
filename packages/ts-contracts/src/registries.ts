import { z } from 'zod';
import type {
  AgentGlyphVariant,
  AvatarRegistryEntry,
  CharacterRegistryEntry,
} from '@craft/ts-types';
import characterRegistryJson from '../../../contracts/character-registry.json' with { type: 'json' };
import avatarRegistryJson from '../../../contracts/avatar-registry.json' with { type: 'json' };
import universe99Json from '../../../contracts/universe-99.json' with { type: 'json' };

export const PrimaryWorldRegistrySchema = z.object({
  number: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  continent: z.enum(['operations', 'commerce-revenue', 'tech-systems']),
});

export const ExpansionWorldRegistrySchema = z.object({
  number: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  parentWorldSlug: z.string().min(1),
  continent: z.enum(['operations', 'commerce-revenue', 'tech-systems']),
  archetype: z.string().min(1),
});

export const WorldRegistryContractSchema = z.object({
  version: z.string().min(1),
  primaryWorlds: z.array(PrimaryWorldRegistrySchema).min(27),
  expansionWorlds: z.array(ExpansionWorldRegistrySchema).min(72),
});

export const CharacterRegistryEntrySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  displayName: z.string().min(1),
  role: z.string().min(1),
  archetype: z.enum(['commander', 'strategist', 'builder', 'dispatcher', 'courier']),
  biography: z.string().min(1),
  homeWorldSlug: z.string().min(1),
  svgAssetPath: z.string().startsWith('/assets/'),
  pngAssetPath: z.string().startsWith('/assets/'),
  accentToken: z.string().min(1),
  selectableAsOperatorAvatar: z.boolean(),
  active: z.boolean(),
});

export const CharacterRegistryContractSchema = z.object({
  version: z.string().min(1),
  owner: z.string().min(1),
  description: z.string().min(1),
  characters: z.array(CharacterRegistryEntrySchema).min(1),
});

export const AvatarRegistryEntrySchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['operator-portrait', 'agent-glyph']),
  label: z.string().min(1),
  description: z.string().min(1),
  characterSlug: z.string().min(1).optional(),
  assetPath: z.string().startsWith('/assets/').optional(),
  glyphVariant: z.enum(['crt-bot', 'owl-router', 'wrench-rig', 'ink-cat']).optional(),
  defaultForRole: z.enum(['Admin', 'Director', 'Engineer', 'Operator']).optional(),
  active: z.boolean(),
});

export const AvatarRegistryContractSchema = z.object({
  version: z.string().min(1),
  owner: z.string().min(1),
  description: z.string().min(1),
  avatars: z.array(AvatarRegistryEntrySchema).min(1),
});

export const WORLD_REGISTRY_CONTRACT = WorldRegistryContractSchema.parse(universe99Json);
export const CHARACTER_REGISTRY_CONTRACT = CharacterRegistryContractSchema.parse(characterRegistryJson);
export const AVATAR_REGISTRY_CONTRACT = AvatarRegistryContractSchema.parse(avatarRegistryJson);

export const CANONICAL_CHARACTERS: readonly CharacterRegistryEntry[] =
  CHARACTER_REGISTRY_CONTRACT.characters;

export const CANONICAL_AVATARS: readonly AvatarRegistryEntry[] =
  AVATAR_REGISTRY_CONTRACT.avatars;

export function getCharacterBySlug(slug: string): CharacterRegistryEntry | undefined {
  return CANONICAL_CHARACTERS.find((c) => c.slug === slug);
}

export function getAllCharacters(): readonly CharacterRegistryEntry[] {
  return CANONICAL_CHARACTERS;
}

export function getAllAvatars(): readonly AvatarRegistryEntry[] {
  return CANONICAL_AVATARS;
}

export function isValidCharacterSlug(slug: string): boolean {
  return CANONICAL_CHARACTERS.some((c) => c.slug === slug && c.active);
}

export function getOperatorAvatarOptions(): readonly AvatarRegistryEntry[] {
  return CANONICAL_AVATARS.filter((a) => a.kind === 'operator-portrait' && a.active && Boolean(a.assetPath));
}

export function getAgentGlyphOptions(): readonly AvatarRegistryEntry[] {
  return CANONICAL_AVATARS.filter((a) => a.kind === 'agent-glyph' && a.active && Boolean(a.glyphVariant));
}

export function isValidAvatarAssetPath(assetPath: string): boolean {
  return CANONICAL_AVATARS.some(
    (a) => a.active && (a.assetPath === assetPath || a.id === assetPath || a.glyphVariant === assetPath)
  );
}

export function isValidAgentGlyph(variant: string): variant is AgentGlyphVariant {
  return CANONICAL_AVATARS.some((a) => a.kind === 'agent-glyph' && a.glyphVariant === variant && a.active);
}
