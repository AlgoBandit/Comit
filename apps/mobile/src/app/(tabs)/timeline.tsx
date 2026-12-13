import { formatDateOnly, localDate } from '@commit/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { describeEvent } from '../../commitment-ui';
import { formatTime } from '../../format';
import { PagedList, TitleRow } from '../../list-ui';
import { useMe, useTimeline } from '../../queries';
import { space } from '../../theme';
import { T } from '../../ui';

export default function Timeline() {
  const { t } = useTranslation();
  const me = useMe().data!;
  const query = useTimeline();
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const dayOf = (iso: string) => localDate(new Date(iso), me.timezone);

  return (
    <PagedList
      query={query}
      empty={t('timeline.empty')}
      header={<TitleRow title={t('tabs.timeline')} />}
      render={(e) => {
        const i = items.indexOf(e);
        const day = dayOf(e.occurredAt);
        const newDay = i <= 0 || dayOf(items[i - 1]!.occurredAt) !== day;
        return (
          <View style={{ gap: space.sm }}>
            {newDay ? (
              <T variant="heading" role="header" style={{ marginTop: space.sm }}>
                {formatDateOnly(day, me.dateFormat)}
              </T>
            ) : null}
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push(`/commitment/${e.commitmentId}`)}
            >
              <T variant="label">{e.commitmentTitle}</T>
              <T muted>{describeEvent(e, t)}</T>
              <T variant="caption" muted>
                {formatTime(new Date(e.occurredAt), me.timezone)}
              </T>
            </Pressable>
          </View>
        );
      }}
    />
  );
}
