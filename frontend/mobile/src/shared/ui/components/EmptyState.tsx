import { StyleSheet, View } from 'react-native';

import type { Tone } from '@/shared/ui/theme';
import { spacing } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import type { IconName } from './Icon';
import { IconTile } from './IconTile';

interface Props {
  icon: IconName;
  title: string;
  text?: string;
  tone?: Tone;
  action?: { label: string; onPress: () => void; icon?: IconName };
}

/** Estado vacío / informativo centrado con IconTile grande. */
export function EmptyState({ icon, title, text, tone = 'primary', action }: Props) {
  return (
    <View style={styles.wrap}>
      <IconTile name={icon} tone={tone} size="xl" />
      <View style={styles.texts}>
        <AppText variant="headline" align="center">
          {title}
        </AppText>
        {text ? (
          <AppText variant="body" tone="muted" align="center">
            {text}
          </AppText>
        ) : null}
      </View>
      {action ? (
        <Button title={action.label} onPress={action.onPress} icon={action.icon} variant="secondary" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl, paddingHorizontal: spacing.md },
  texts: { gap: spacing.xs, alignItems: 'center' },
});
