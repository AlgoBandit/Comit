import { formatDateOnly, localDate, localHour } from '@commit/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useMe } from '../../queries';
import { colors, minTouch, space } from '../../theme';
import { Screen, styles, T } from '../../ui';

export default function Home() {
  const { t } = useTranslation();
  const me = useMe().data; // the root layout only shows tabs once this has loaded
  if (!me) return null;

  const now = new Date();
  const hour = localHour(now, me.timezone);
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <T variant="title" role="header">
            {t(`home.${part}`, { name: me.displayName ?? '' })}
          </T>
          <T muted>
            {t('home.today', { date: formatDateOnly(localDate(now, me.timezone), me.dateFormat) })}
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.profile')}
          onPress={() => router.push('/profile')}
          style={{
            minWidth: minTouch,
            minHeight: minTouch,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="person-circle-outline" size={32} color={colors.accentSoft} />
        </Pressable>
      </View>

      {/* No commitments can exist yet (Phase 3), so this is the true state, not a placeholder. */}
      <View style={styles.card}>
        <T variant="heading">{t('home.emptyTitle')}</T>
        <T muted>{t('home.emptyBody')}</T>
      </View>
    </Screen>
  );
}
