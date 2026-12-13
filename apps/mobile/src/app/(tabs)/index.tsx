import { formatDateOnly, localDate, localHour } from '@commit/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { CommitmentRow, Section } from '../../commitment-ui';
import { formatMoney } from '../../format';
import { useDashboard, useInbox, useMe } from '../../queries';
import { colors, minTouch, space } from '../../theme';
import { Button, ErrorMessage, Screen, styles, T } from '../../ui';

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
        <Bell />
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

      <Dashboard />
    </Screen>
  );
}

function Bell() {
  const { t } = useTranslation();
  const unread = useInbox().data?.unread ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('inbox.open', { count: unread })}
      onPress={() => router.push('/inbox')}
      style={{
        minWidth: minTouch,
        minHeight: minTouch,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons
        name={unread ? 'notifications' : 'notifications-outline'}
        size={28}
        color={colors.accentSoft}
      />
      {unread ? (
        <View
          style={{
            position: 'absolute',
            top: 6,
            right: 4,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 4,
          }}
        >
          <T variant="caption" style={{ color: colors.onAccent }}>
            {unread > 99 ? '99+' : String(unread)}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

function Dashboard() {
  const { t } = useTranslation();
  const dash = useDashboard();
  if (dash.isPending) return <ActivityIndicator color={colors.accentSoft} />;
  if (dash.isError) return <ErrorMessage error={dash.error} />;
  const { counts, money } = dash.data;
  const add = (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <View style={{ flex: 1 }}>
        <Button label={t('form.newTitle')} onPress={() => router.push('/commitment/new')} />
      </View>
      <View style={{ flex: 1 }}>
        <Button
          variant="secondary"
          label={t('home.capture')}
          onPress={() => router.push('/capture')}
        />
      </View>
    </View>
  );

  if (counts.active === 0) {
    return (
      <View style={styles.card}>
        <T variant="heading">{t('home.emptyTitle')}</T>
        <T muted>{t('home.emptyBody')}</T>
        {add}
      </View>
    );
  }
  const totals = (list: typeof money.owedToMe) =>
    list.map((m) => formatMoney(m.minor, m.currency)).join(' · ');
  return (
    <>
      <View style={[styles.card, { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }]}>
        {(['active', 'overdue', 'dueToday', 'waiting', 'draft', 'disputed'] as const)
          .filter((k) => k === 'active' || counts[k] > 0)
          .map((k) => (
            <View key={k} accessible accessibilityLabel={`${t(`home.counts.${k}`)}: ${counts[k]}`}>
              <T variant="heading" style={k === 'overdue' ? { color: colors.error } : undefined}>
                {String(counts[k])}
              </T>
              <T variant="caption" muted>
                {t(`home.counts.${k}`)}
              </T>
            </View>
          ))}
      </View>
      {money.owedToMe.length || money.iOwe.length ? (
        <View style={styles.card}>
          {money.owedToMe.length ? (
            <T>{t('home.owedToMe', { amount: totals(money.owedToMe) })}</T>
          ) : null}
          {money.iOwe.length ? <T>{t('home.iOwe', { amount: totals(money.iOwe) })}</T> : null}
        </View>
      ) : null}
      {add}
      {(['overdue', 'dueToday', 'upcoming'] as const).map((k) =>
        dash.data[k].length ? (
          <Section key={k} title={t(`home.lists.${k}`)}>
            {dash.data[k].map((c) => (
              <CommitmentRow key={c.id} c={c} />
            ))}
          </Section>
        ) : null,
      )}
    </>
  );
}
