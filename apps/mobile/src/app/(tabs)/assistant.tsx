import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { useAiUsage, useAssistant } from '../../queries';
import { colors, radius, space } from '../../theme';
import { Button, ErrorMessage, Field, Notice, Screen, T } from '../../ui';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

/** Answers questions about the user's own commitments. Read-only; each question is one AI operation. */
export default function Assistant() {
  const { t } = useTranslation();
  const usage = useAiUsage();
  const ask = useAssistant();
  const [messages, setMessages] = useState<Message[]>([]); // kept only on the phone, for this session
  const [draft, setDraft] = useState('');

  function send() {
    const content = draft.trim();
    if (!content || ask.isPending) return;
    const next = [...messages, { role: 'user' as const, content }].slice(-20); // server accepts the last 20
    setMessages(next);
    setDraft('');
    ask.mutate(
      { messages: next },
      {
        onSuccess: ({ reply }) => setMessages((m) => [...m, { role: 'assistant', content: reply }]),
      },
    );
  }

  return (
    <Screen>
      <T variant="title" role="header">
        {t('tabs.assistant')}
      </T>
      <T muted>{t('assistant.intro')}</T>
      {usage.data && !usage.data.available ? <Notice>{t('errors.AI_UNAVAILABLE')}</Notice> : null}
      {messages.map((m, i) => (
        <View
          key={i}
          style={{
            alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
            maxWidth: '85%',
            backgroundColor: m.role === 'user' ? colors.accent : colors.surface,
            borderRadius: radius.md,
            padding: space.md,
          }}
        >
          <T>{m.content}</T>
        </View>
      ))}
      {ask.isPending ? <ActivityIndicator color={colors.accentSoft} /> : null}
      <ErrorMessage error={ask.error} />
      <Field
        label={t('assistant.question')}
        value={draft}
        onChangeText={setDraft}
        multiline
        maxLength={4000}
        placeholder={t('assistant.hint')}
      />
      <Button label={t('assistant.send')} onPress={send} loading={ask.isPending} />
      {messages.length ? (
        <Button variant="secondary" label={t('assistant.clear')} onPress={() => setMessages([])} />
      ) : null}
      {usage.data ? (
        <T variant="caption" muted>
          {t('capture.usage', { used: usage.data.used, limit: usage.data.limit })}
        </T>
      ) : null}
    </Screen>
  );
}
