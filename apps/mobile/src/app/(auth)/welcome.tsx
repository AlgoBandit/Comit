import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { colors, space } from '../../theme';
import { Button, Screen, T } from '../../ui';

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.md }}>
        <T variant="display" role="header">
          COMMIT
        </T>
        <T variant="heading" style={{ color: colors.accentSoft }}>
          {t('welcome.tagline')}
        </T>
        <T muted>{t('welcome.body')}</T>
      </View>
      <Button label={t('welcome.createAccount')} onPress={() => router.push('/register')} />
      <Button
        label={t('welcome.signIn')}
        variant="secondary"
        onPress={() => router.push('/login')}
      />
    </Screen>
  );
}
