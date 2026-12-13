import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { formatTime } from '../format';
import { useInbox, useMarkRead, useMe } from '../queries';
import { colors, space } from '../theme';
import { Button, ErrorMessage, Loading, Screen, styles, T } from '../ui';
import { formatDateOnly, localDate } from '@commit/core';

export default function Inbox() {
  const { t } = useTranslation();
  const me = useMe().data!;
  const inbox = useInbox();
  const read = useMarkRead();
  if (inbox.isPending) return <Loading />;
  if (inbox.isError)
    return (
      <Screen>
        <ErrorMessage error={inbox.error} />
      </Screen>
    );
  const { items, unread } = inbox.data;
  return (
    <Screen>
      {unread ? (
        <Button variant="link" label={t('inbox.readAll')} onPress={() => read.mutate(undefined)} />
      ) : null}
      {items.length === 0 ? <T muted>{t('inbox.empty')}</T> : null}
      {items.map((n) => {
        const at = new Date(n.createdAt);
        return (
          <Pressable
            key={n.id}
            accessibilityRole="button"
            accessibilityState={{ selected: !n.readAt }}
            onPress={() => {
              if (!n.readAt) read.mutate(n.id);
              if (n.commitmentId) router.push(`/commitment/${n.commitmentId}`);
              else if (n.type === 'support_reply') router.push('/support');
              else if (n.type === 'export_ready') router.push('/privacy');
            }}
            style={[styles.card, !n.readAt && { borderWidth: 1, borderColor: colors.accentSoft }]}
          >
            <View style={{ gap: space.xs }}>
              <T variant="label">{n.title}</T>
              <T>{n.body}</T>
              <T variant="caption" muted>
                {`${formatDateOnly(localDate(at, me.timezone), me.dateFormat)} ${formatTime(at, me.timezone)}`}
              </T>
            </View>
          </Pressable>
        );
      })}
      <ErrorMessage error={read.error} />
    </Screen>
  );
}
