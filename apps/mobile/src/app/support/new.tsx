import { createTicketSchema, SUPPORT_CATEGORIES } from '@commit/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useCreateTicket } from '../../queries';
import { space } from '../../theme';
import { Button, Chip, ErrorMessage, Field, Screen, T } from '../../ui';

export default function NewTicket() {
  const { t } = useTranslation();
  const create = useCreateTicket();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<(typeof SUPPORT_CATEGORIES)[number]>('other');
  const [message, setMessage] = useState('');
  const parsed = createTicketSchema.safeParse({ subject, category, message });
  return (
    <Screen>
      <Field
        label={t('support.subject')}
        value={subject}
        onChangeText={setSubject}
        maxLength={200}
      />
      <T variant="label">{t('support.category')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {SUPPORT_CATEGORIES.map((c) => (
          <Chip
            key={c}
            label={t(`support.categories.${c}`)}
            selected={category === c}
            onPress={() => setCategory(c)}
          />
        ))}
      </View>
      <Field
        label={t('support.message')}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={5000}
        style={{ minHeight: 140, textAlignVertical: 'top' }}
      />
      <T variant="caption" muted>
        {t('support.privacy')}
      </T>
      <ErrorMessage error={create.error} />
      <Button
        label={t('support.send')}
        disabled={!parsed.success}
        loading={create.isPending}
        onPress={() =>
          parsed.success &&
          create.mutate(parsed.data, { onSuccess: (tk) => router.replace(`/support/${tk.id}`) })
        }
      />
    </Screen>
  );
}
