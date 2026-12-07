/**
 * Tokens de diseño. Fuente de verdad: design-system/MASTER.md.
 * Las pantallas NO usan hex, fontSize ni fontFamily sueltos: solo estos tokens vía componentes.
 */
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  primary: '#0369A1',
  primaryPressed: '#075985',
  primaryDeep: '#0B3A5B',
  primarySoft: '#E0F2FE',
  primarySoftPressed: '#CDE9FB',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: '#BFDDF0',
  /** Relleno translúcido sobre fondos oscuros (avatar, píldoras y botones en héroe/cámara). */
  onPrimarySoft: 'rgba(255, 255, 255, 0.14)',
  onPrimarySoftPressed: 'rgba(255, 255, 255, 0.26)',

  background: '#F3F6F9',
  surface: '#FFFFFF',
  surfaceMuted: '#EAF0F5',

  text: '#0C1D2E',
  textMuted: '#4F5E6F',
  textSubtle: '#7B8898',

  border: '#D5DEE7',
  borderStrong: '#B4C1CF',

  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  info: '#0369A1',
  infoSoft: '#E0F2FE',
  neutral: '#4F5E6F',
  neutralSoft: '#E9EEF3',

  /** Cámara */
  scrim: 'rgba(6, 18, 30, 0.72)',
  cameraBg: '#06121E',
  ringIdle: '#FFFFFF',
  ringActive: '#4ADE80',

} as const;

/** Tonos semánticos reutilizados por Notice, StatusChip, IconTile, Button… */
export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export const tones: Record<Tone, { fg: string; bg: string }> = {
  primary: { fg: colors.primary, bg: colors.primarySoft },
  success: { fg: colors.success, bg: colors.successSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
  neutral: { fg: colors.neutral, bg: colors.neutralSoft },
};

export const fonts = {
  headingMedium: 'Lexend_500Medium',
  heading: 'Lexend_600SemiBold',
  headingBold: 'Lexend_700Bold',
  body: 'SourceSans3_400Regular',
  bodySemi: 'SourceSans3_600SemiBold',
} as const;

export type TypeVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'button'
  | 'caption'
  | 'overline'
  | 'clock';

export const type: Record<TypeVariant, TextStyle> = {
  display: { fontFamily: fonts.headingBold, fontSize: 32, lineHeight: 38, letterSpacing: -0.4 },
  title: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, letterSpacing: -0.2 },
  headline: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.headingMedium, fontSize: 14, lineHeight: 20 },
  button: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  overline: {
    fontFamily: fonts.heading,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  clock: {
    fontFamily: fonts.heading,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
};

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
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const icon = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
  hero: 44,
} as const;

export const motion = {
  fast: 150,
  normal: 220,
  slow: 300,
} as const;

const shadow = (opacity: number, radiusPx: number, offsetY: number, androidElevation: number): ViewStyle =>
  Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#0C1D2E',
      shadowOpacity: opacity,
      shadowRadius: radiusPx,
      shadowOffset: { width: 0, height: offsetY },
    },
    default: { elevation: androidElevation, shadowColor: '#0C1D2E' },
  });

export const elevation = {
  card: shadow(0.06, 12, 4, 2),
  raised: shadow(0.14, 20, 8, 6),
} as const;

/** Área táctil mínima accesible (dp). */
export const MIN_TOUCH = 48;

/** Barra de pestañas inferior (expo-router Tabs). */
export const tabBar = {
  label: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 16 } satisfies TextStyle,
  badge: { fontFamily: fonts.heading, fontSize: 11, lineHeight: 16 } satisfies TextStyle,
  /** Alto sin contar el inset inferior del sistema. */
  height: 60,
} as const;
