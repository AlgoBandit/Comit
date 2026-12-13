import { type Contact, RELATIONSHIPS } from '@commit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSaveContact } from './queries';
import { space } from './theme';
import { Button, Chip, ErrorMessage, Field } from './ui';

export function ContactForm({
  initial,
  onDone,
}: {
  initial?: Contact;
  onDone: (c: Contact) => void;
}) {
  const { t } = useTranslation();
  const save = useSaveContact(initial?.id);
  const [displayName, setName] = useState(initial?.displayName ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [relationship, setRelationship] = useState(initial?.relationship ?? null);
  const submit = () =>
    save.mutate(
      {
        displayName: displayName.trim(),
        email: email.trim() || null,
        phone: phone.replace(/[\s()-]/g, '') || null,
        notes: notes.trim() || null,
        relationship,
      },
      { onSuccess: onDone },
    );
  return (
    <>
      <Field label={t('people.name')} value={displayName} onChangeText={setName} maxLength={120} />
      <Field
        label={t('common.email')}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field
        label={t('people.phone')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="+4915112345678"
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {RELATIONSHIPS.map((r) => (
          <Chip
            key={r}
            label={t(`people.relationships.${r}`)}
            selected={relationship === r}
            onPress={() => setRelationship(relationship === r ? null : r)}
          />
        ))}
      </View>
      <Field
        label={t('people.notes')}
        value={notes}
        onChangeText={setNotes}
        multiline
        maxLength={2000}
      />
      <ErrorMessage error={save.error} />
      <Button
        label={t('common.save')}
        onPress={submit}
        disabled={!displayName.trim()}
        loading={save.isPending}
      />
    </>
  );
}
