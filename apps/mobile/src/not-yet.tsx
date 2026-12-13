import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Screen, styles, T } from './ui';

/** Honest state for tabs whose feature is not built yet. No controls, nothing to press. */
export function NotYet({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <T variant="title" role="header">
        {title}
      </T>
      <View style={styles.card}>
        <T variant="heading">{t('notYet.title')}</T>
        <T muted>{t('notYet.body')}</T>
      </View>
    </Screen>
  );
}
