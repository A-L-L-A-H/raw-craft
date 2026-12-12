import designTokensJson from '../../../contracts/design-tokens.json' with { type: 'json' };

export const CRAFT_COLORS = designTokensJson.colors;
export const CRAFT_IDENTITY = designTokensJson.identity;
export const CRAFT_SEMANTIC_TOKENS = designTokensJson.semantic;
export const CRAFT_TYPOGRAPHY = designTokensJson.typography;
export const CRAFT_ENFORCED_WEB_PACKAGES = designTokensJson.enforcedWebPackages;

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
