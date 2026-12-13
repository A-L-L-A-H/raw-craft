import designTokensJson from '../../../contracts/design-tokens.json' with { type: 'json' };

export const CRAFT_COLORS = designTokensJson.colors;
export const CRAFT_IDENTITY = designTokensJson.identity;
export const CRAFT_SEMANTIC_TOKENS = designTokensJson.semantic;
export const CRAFT_TYPOGRAPHY = designTokensJson.typography;
export const CRAFT_ENFORCED_WEB_PACKAGES = designTokensJson.enforcedWebPackages;

/**
 * What each colour of the palette is for.
 *
 * The palette is the contract, and the purpose of each colour belongs to it
 * as well, so a surface that shows the palette says the same thing wherever
 * it is shown.
 */
export const CRAFT_TOKEN_DESCRIPTIONS: Record<string, string> =
  designTokensJson.tokenDescriptions;

/**
 * The names of the colours, as they are called in the workspace.
 *
 * The keys of the palette are the names of the tokens, so the names are
 * derived from the palette rather than written down beside it.
 */
export const CRAFT_TOKEN_LABELS: Record<string, string> = Object.fromEntries(
  Object.keys(CRAFT_COLORS).map((key) => [
    key,
    key
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (c) => c.toUpperCase())
      .trim(),
  ])
);

export const CRAFT_CSS_VARS = {
  canvas: 'var(--craft-canvas)',
  surface: 'var(--craft-surface)',
  surfaceAlt: 'var(--craft-surface-alt)',
  text: 'var(--craft-text)',
  muted: 'var(--craft-muted)',
  border: 'var(--craft-border)',
  hairline: 'var(--craft-hairline)',
  accent: 'var(--craft-accent)',
  accentInk: 'var(--craft-accent-ink)',
  highlight: 'var(--craft-highlight)',
  ink: 'var(--craft-ink)',
  paper: 'var(--craft-paper)',
  statusPass: 'var(--craft-status-pass)',
  statusWarn: 'var(--craft-status-warn)',
  statusFail: 'var(--craft-status-fail)',
  statusInfo: 'var(--craft-status-info)',
  statusPassBg: 'var(--craft-status-pass-bg)',
  statusWarnBg: 'var(--craft-status-warn-bg)',
  statusFailBg: 'var(--craft-status-fail-bg)',
  statusInfoBg: 'var(--craft-status-info-bg)',
  codeBg: 'var(--craft-code-bg)',
  codeText: 'var(--craft-code-text)',
} as const;
