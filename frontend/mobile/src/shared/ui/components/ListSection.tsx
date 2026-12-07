import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { colors, MIN_TOUCH, radius, spacing, tones, type Tone } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Card } from './Card';
import { Divider } from './Divider';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';

/** Divisor alineado con el texto de las filas (tile sm 32 + gap md). */
const ROW_INSET = 32 + spacing.md;

interface SectionProps {
  title?: string;
  /** Nota bajo la tarjeta (contexto o advertencia breve). */
  footer?: string;
  children: ReactNode;
}

/**
 * Grupo de ajustes: título en overline + tarjeta con filas separadas por divisores.
 * Los hijos `null`/`false` se omiten, así que se pueden mostrar filas condicionales.
 */
export function ListSection({ title, footer, children }: SectionProps) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.section}>
      {title ? (
        <AppText variant="overline" tone="muted" accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
      ) : null}
      <Card style={styles.card}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 ? <Divider inset={ROW_INSET} /> : null}
            {row}
          </Fragment>
        ))}
      </Card>
      {footer ? (
        <AppText variant="caption" tone="muted" style={styles.footer}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

interface RowProps {
  icon: IconName;
  title: string;
  /** Texto secundario bajo el título. */
  description?: string | null;
  tone?: Tone;
  /** Elemento a la derecha (Badge, valor corto…). */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Abre algo fuera de la app (ajustes del sistema): icono de salida en vez de chevron. */
  external?: boolean;
  /** Muestra un indicador de carga a la derecha y desactiva la fila. */
  busy?: boolean;
  /** Descripción seleccionable (IDs, URLs). */
  selectable?: boolean;
  accessibilityHint?: string;
}

/** Fila de ajustes: icono + título fuerte + descripción, con acción opcional. */
export function SettingsRow({
  icon,
  title,
  description,
  tone = 'primary',
  trailing,
  onPress,
  external = false,
  busy = false,
  selectable = false,
  accessibilityHint,
}: RowProps) {
  const body = (
    <>
      <IconTile name={icon} tone={tone} size="sm" />
      <View style={styles.texts}>
        <AppText variant="bodyStrong" style={tone === 'danger' ? { color: colors.danger } : undefined}>
          {title}
        </AppText>
        {description ? (
          <AppText variant="caption" tone="muted" selectable={selectable}>
            {description}
          </AppText>
        ) : null}
      </View>
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : trailing}
      {onPress && !busy ? (
        <Icon
          name={external ? 'open-outline' : 'chevron-forward-outline'}
          size={external ? 'sm' : 'md'}
          color={colors.textSubtle}
        />
      ) : null}
    </>
  );

  const label = description ? `${title}. ${description}` : title;

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={busy}
        accessibilityRole={external ? 'link' : 'button'}
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ busy, disabled: busy }}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      {body}
    </View>
  );
}

/** Píldora compacta de estado: icono + texto (nunca solo color). */
export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const t = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size="sm" color={t.fg} /> : null}
      <AppText variant="label" style={{ color: t.fg }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  title: { paddingHorizontal: spacing.xs },
  card: { gap: 0, paddingVertical: spacing.xs },
  footer: { paddingHorizontal: spacing.xs },
  row: {
    minHeight: MIN_TOUCH + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, gap: 2 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
});
