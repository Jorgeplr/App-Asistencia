export const colors = {
  primary: '#1F4E79',
  primaryDark: '#163A5A',
  primaryText: '#FFFFFF',
  background: '#F5F7FA',
  surface: '#FFFFFF',
  text: '#1B1F24',
  textMuted: '#5B6470',
  border: '#D9DEE5',
  success: '#1E7F4F',
  successBg: '#E3F4EA',
  warning: '#9A6200',
  warningBg: '#FFF3D6',
  danger: '#B3261E',
  dangerBg: '#FCE4E2',
  info: '#1F4E79',
  infoBg: '#E2ECF6',
  neutralBg: '#ECEFF3',
  overlay: 'rgba(0,0,0,0.55)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  pill: 999,
} as const;

export const font = {
  small: 13,
  body: 16,
  large: 18,
  title: 22,
  hero: 28,
} as const;

/** Área táctil mínima accesible (dp). */
export const MIN_TOUCH = 48;
