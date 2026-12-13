/** Semantic design tokens. Components use these names, never raw values, so a light theme only adds a second palette. */
export const colors = {
  background: '#10101B',
  surface: '#211B36',
  surfaceRaised: '#2C2447',
  border: '#3A3158',
  accent: '#9270D9',
  accentSoft: '#C4A5FF',
  onAccent: '#FFFFFF',
  text: '#FFFFFF',
  textMuted: '#B8B2CC',
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#F87171',
} as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

export const type = {
  display: { fontSize: 40, fontWeight: '800', letterSpacing: 2 },
  title: { fontSize: 28, fontWeight: '700' },
  heading: { fontSize: 20, fontWeight: '600' },
  body: { fontSize: 16, fontWeight: '400', lineHeight: 22 },
  label: { fontSize: 14, fontWeight: '600' },
  caption: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
} as const;

/** Apple HIG / Material minimum touch target. */
export const minTouch = 44;
