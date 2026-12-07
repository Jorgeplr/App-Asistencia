import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import type { IconName } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { colors, type Tone } from '@/shared/ui/theme';

import { stageStyles as styles } from './styles';

/** Layout centrado común a las etapas sin cámara: IconTile + título + texto + acciones abajo. */
export function Stage({
  icon,
  tone = 'primary',
  title,
  text,
  busy = false,
  footer,
  children,
}: {
  icon: IconName;
  tone?: Tone;
  title: string;
  text?: string;
  busy?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Screen footer={footer} contentStyle={styles.stageContent}>
      <Animated.View entering={enterUp()} style={styles.stageHead} accessibilityLiveRegion="polite">
        <IconTile name={icon} tone={tone} size="xl" />
        <View style={styles.stageText}>
          <AppText variant="headline" align="center">
            {title}
          </AppText>
          {text ? (
            <AppText variant="body" tone="muted" align="center">
              {text}
            </AppText>
          ) : null}
        </View>
        {busy ? <ActivityIndicator size="large" color={colors.primary} /> : null}
      </Animated.View>
      {children}
    </Screen>
  );
}

export function Waiting({
  icon,
  text,
  caption,
  onCancel,
}: {
  icon: IconName;
  text: string;
  caption?: string;
  onCancel?: () => void;
}) {
  return (
    <Stage
      icon={icon}
      title={text}
      text={caption}
      busy
      footer={onCancel ? <Button title="Cancelar" variant="ghost" onPress={onCancel} /> : undefined}
    />
  );
}
