import { Fragment, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, MIN_TOUCH, spacing } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Card } from './Card';
import { Divider } from './Divider';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';
import { enterFade } from './motion';

export interface AccordionItem {
  title: string;
  body: string;
  icon?: IconName;
}

/** Lista de preguntas/secciones plegables; solo una abierta a la vez para no abrumar. */
export function Accordion({ items, initiallyOpen = null }: { items: AccordionItem[]; initiallyOpen?: number | null }) {
  const [open, setOpen] = useState<number | null>(initiallyOpen);
  return (
    <Card style={styles.card}>
      {items.map((item, i) => {
        const expanded = open === i;
        return (
          <Fragment key={item.title}>
            {i > 0 ? <Divider /> : null}
            <Pressable
              onPress={() => setOpen(expanded ? null : i)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              accessibilityState={{ expanded }}
              style={({ pressed }) => [styles.head, pressed && styles.pressed]}
            >
              {item.icon ? <IconTile name={item.icon} size="sm" /> : null}
              <AppText variant="bodyStrong" style={styles.title}>
                {item.title}
              </AppText>
              <Icon
                name={expanded ? 'chevron-up-outline' : 'chevron-down-outline'}
                size="md"
                color={colors.textSubtle}
              />
            </Pressable>
            {expanded ? (
              <Animated.View entering={enterFade()} style={[styles.body, item.icon && styles.bodyInset]}>
                <AppText variant="body" tone="muted">
                  {item.body}
                </AppText>
              </Animated.View>
            ) : null}
          </Fragment>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0, paddingVertical: spacing.xs },
  head: {
    minHeight: MIN_TOUCH + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  title: { flex: 1 },
  body: { paddingBottom: spacing.md },
  bodyInset: { paddingLeft: 32 + spacing.md },
});
