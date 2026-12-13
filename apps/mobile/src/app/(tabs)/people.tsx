import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddButton, TitleRow } from '../../list-ui';
import { useContacts } from '../../queries';
import { colors, minTouch, radius, space } from '../../theme';
import { ErrorMessage, Field, styles, T } from '../../ui';

export default function People() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const contacts = useContacts(q.trim());
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={contacts.data?.items ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: space.lg, gap: space.sm }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            <TitleRow title={t('tabs.people')}>
              <AddButton label={t('people.newTitle')} onPress={() => router.push('/contact/new')} />
            </TitleRow>
            <Field label={t('people.search')} value={q} onChangeText={setQ} autoCorrect={false} />
          </View>
        }
        ListEmptyComponent={
          contacts.isPending ? (
            <ActivityIndicator color={colors.accentSoft} />
          ) : contacts.isError ? (
            <ErrorMessage error={contacts.error} />
          ) : (
            <T muted>{q ? t('commitments.noMatches') : t('people.empty')}</T>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.displayName}
            onPress={() => router.push(`/contact/${item.id}`)}
            style={({ pressed }) => ({
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: space.md,
              minHeight: minTouch,
              gap: space.xs,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <T variant="label">{item.displayName}</T>
            <T variant="caption" muted>
              {t('people.summary', { theyOwe: item.activeTheyOwe, iOwe: item.activeIOwe })}
            </T>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
