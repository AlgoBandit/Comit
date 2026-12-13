import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import { CommitmentRow, Section } from '../../commitment-ui';
import { ContactForm } from '../../contact-form';
import { useCommitments, useContact, useDeleteContact } from '../../queries';
import { space } from '../../theme';
import { Button, ErrorMessage, Loading, Screen, styles, T } from '../../ui';

export default function ContactScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const contact = useContact(id);
  const commitments = useCommitments({ status: 'all' }, `/contacts/${id}/commitments`);
  const remove = useDeleteContact(id);
  const [editing, setEditing] = useState(false);

  if (contact.isPending) return <Loading />;
  if (contact.isError)
    return (
      <Screen>
        <ErrorMessage error={contact.error} />
      </Screen>
    );
  const c = contact.data;
  const items = commitments.data?.pages.flatMap((p) => p.items) ?? [];
  const confirmDelete = () =>
    Alert.alert(t('people.delete'), t('people.deleteConfirm', { name: c.displayName }), [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('people.delete'),
        style: 'destructive',
        onPress: () => remove.mutate(undefined, { onSuccess: () => router.back() }),
      },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: c.displayName }} />
      {editing ? (
        <ContactForm initial={c} onDone={() => setEditing(false)} />
      ) : (
        <>
          <T variant="title" role="header">
            {c.displayName}
          </T>
          {c.relationship ? <T muted>{t(`people.relationships.${c.relationship}`)}</T> : null}
          {c.email ? <T>{c.email}</T> : null}
          {c.phone ? <T>{c.phone}</T> : null}
          {c.notes ? <T muted>{c.notes}</T> : null}
          <View style={[styles.card, { flexDirection: 'row', gap: space.lg }]}>
            <T>{t('people.theyOwe', { count: c.activeTheyOwe })}</T>
            <T>{t('people.iOwe', { count: c.activeIOwe })}</T>
          </View>
          <Button variant="secondary" label={t('detail.edit')} onPress={() => setEditing(true)} />
        </>
      )}
      <Section title={t('tabs.commitments')}>
        {items.length === 0 && !commitments.isPending ? (
          <T muted>{t('people.noCommitments')}</T>
        ) : null}
        {items.map((x) => (
          <CommitmentRow key={x.id} c={x} />
        ))}
        <ErrorMessage error={commitments.error} />
        {commitments.hasNextPage ? (
          <Button
            variant="link"
            label={t('detail.older')}
            onPress={() => void commitments.fetchNextPage()}
          />
        ) : null}
      </Section>
      <ErrorMessage error={remove.error} />
      <Button
        variant="link"
        label={t('people.delete')}
        onPress={confirmDelete}
        loading={remove.isPending}
      />
    </Screen>
  );
}
