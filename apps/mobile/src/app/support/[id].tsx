import { formatDateOnly, localDate } from '@commit/core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { formatTime } from '../../format';
import { useMe, useReplyTicket, useTicket } from '../../queries';
import { colors, space } from '../../theme';
import { Button, ErrorMessage, Field, Loading, Screen, styles, T } from '../../ui';

export default function Ticket() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe().data!;
  const ticket = useTicket(id);
  const reply = useReplyTicket(id);
  const [body, setBody] = useState('');
  if (ticket.isPending) return <Loading />;
  if (ticket.isError)
    return (
      <Screen>
        <ErrorMessage error={ticket.error} />
      </Screen>
    );
  const tk = ticket.data;
  return (
    <Screen>
      <T variant="title">{tk.subject}</T>
      <T muted>{t(`support.status.${tk.status}`)}</T>
      {tk.messages.map((m) => {
        const at = new Date(m.createdAt);
        return (
          <View
            key={m.id}
            style={[
              styles.card,
              m.fromSupport && { borderWidth: 1, borderColor: colors.accentSoft },
            ]}
          >
            <T variant="label">
              {m.fromSupport
                ? t('support.fromSupport', { name: m.authorName ?? '' })
                : t('support.fromYou')}
            </T>
            {/* Plain text only: messages are never rendered as markup. */}
            <T>{m.body}</T>
            <T variant="caption" muted>
              {`${formatDateOnly(localDate(at, me.timezone), me.dateFormat)} ${formatTime(at, me.timezone)}`}
            </T>
          </View>
        );
      })}
      <View style={{ gap: space.sm }}>
        <Field
          label={tk.status === 'closed' ? t('support.reopen') : t('support.reply')}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={5000}
          style={{ minHeight: 90, textAlignVertical: 'top' }}
        />
        <ErrorMessage error={reply.error} />
        <Button
          label={t('support.send')}
          disabled={!body.trim()}
          loading={reply.isPending}
          onPress={() => reply.mutate(body.trim(), { onSuccess: () => setBody('') })}
        />
      </View>
    </Screen>
  );
}
