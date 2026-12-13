import { formatDateOnly, localDate } from '@commit/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useMe, useTickets } from '../../queries';
import { space } from '../../theme';
import { Button, ErrorMessage, Loading, Screen, styles, T } from '../../ui';

export default function Support() {
  const { t } = useTranslation();
  const me = useMe().data!;
  const tickets = useTickets();
  if (tickets.isPending) return <Loading />;
  return (
    <Screen>
      <T muted>{t('support.intro')}</T>
      <Button label={t('support.new')} onPress={() => router.push('/support/new')} />
      <ErrorMessage error={tickets.error} />
      {tickets.data?.items.length === 0 ? <T muted>{t('support.none')}</T> : null}
      {tickets.data?.items.map((tk) => (
        <Pressable
          key={tk.id}
          accessibilityRole="button"
          onPress={() => router.push(`/support/${tk.id}`)}
          style={styles.card}
        >
          <View style={{ gap: space.xs }}>
            <T variant="label">{tk.subject}</T>
            <T muted>
              {`${t(`support.status.${tk.status}`)} · ${formatDateOnly(localDate(new Date(tk.lastMessageAt), me.timezone), me.dateFormat)}`}
            </T>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}
