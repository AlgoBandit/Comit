import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { CommitmentRow } from '../../commitment-ui';
import { AddButton, PagedList, TitleRow } from '../../list-ui';
import { useCommitments } from '../../queries';
import { space } from '../../theme';
import { Chip, Field } from '../../ui';

const STATUSES = ['active', 'completed', 'cancelled', 'archived'] as const;
const DIRECTIONS = [undefined, 'mine', 'theirs', 'shared'] as const;

export default function Commitments() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('active');
  const [direction, setDirection] = useState<(typeof DIRECTIONS)[number]>();
  const [q, setQ] = useState('');
  const shared = direction === 'shared';
  // Shared with me is one short list from another endpoint; it has no filters.
  const query = useCommitments(
    shared ? {} : { status, direction, q: q.trim() || undefined },
    shared ? '/shared-commitments' : '/commitments',
  );

  return (
    <PagedList
      query={query}
      render={(c) => <CommitmentRow c={c} />}
      empty={
        shared
          ? t('commitments.empty.shared')
          : q
            ? t('commitments.noMatches')
            : t(`commitments.empty.${status}`)
      }
      header={
        <>
          <TitleRow title={t('tabs.commitments')}>
            <AddButton label={t('form.newTitle')} onPress={() => router.push('/commitment/new')} />
          </TitleRow>
          {shared ? null : (
            <Field
              label={t('commitments.search')}
              value={q}
              onChangeText={setQ}
              placeholder={t('commitments.searchHint')}
              returnKeyType="search"
              autoCorrect={false}
            />
          )}
          {shared ? null : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: space.sm }}
            >
              {STATUSES.map((s) => (
                <Chip
                  key={s}
                  label={t(`commitments.status.${s}`)}
                  selected={status === s}
                  onPress={() => setStatus(s)}
                />
              ))}
            </ScrollView>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {DIRECTIONS.map((d) => (
              <Chip
                key={d ?? 'all'}
                label={t(`commitments.filter.${d ?? 'all'}`)}
                selected={direction === d}
                onPress={() => setDirection(d)}
              />
            ))}
          </View>
        </>
      }
    />
  );
}
