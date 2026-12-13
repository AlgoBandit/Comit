import {
  applyTransition,
  type CommitmentAction,
  type CommitmentDetail,
  formatDateOnly,
  isActive,
  localDate,
  TRANSITION_ACTIONS,
} from '@commit/core';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, View } from 'react-native';
import {
  counterpart,
  DeadlineText,
  describeEvent,
  Section,
  stateLabel,
} from '../../../commitment-ui';
import { formatMoney, formatTime } from '../../../format';
import {
  useAddComment,
  useCommitment,
  useCommitments,
  useComments,
  useDeleteCommitment,
  useDependency,
  useEvents,
  useMe,
  useTransition,
} from '../../../queries';
import { colors, space } from '../../../theme';
import { Button, Chip, ErrorMessage, Field, Loading, Screen, styles, T } from '../../../ui';

/** Buttons for every action the state machine allows right now; the server checks again. */
function allowedActions(c: CommitmentDetail): CommitmentAction[] {
  if (c.archivedAt) return ['restore'];
  const state = { agreement: c.agreementState, fulfillment: c.fulfillmentState };
  const moves: CommitmentAction[] = TRANSITION_ACTIONS.filter((a) => applyTransition(state, a).ok);
  return isActive(state) ? moves : [...moves, 'archive'];
}
const CONFIRM: CommitmentAction[] = ['cancel', 'dispute'];

export default function CommitmentScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe().data!;
  const query = useCommitment(id);
  const transition = useTransition(id);
  const remove = useDeleteCommitment(id);

  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <Screen>
        <ErrorMessage error={query.error} />
      </Screen>
    );
  const c = query.data;
  const state = stateLabel(c, t);
  const frozen = c.agreementState === 'cancelled' || !!c.archivedAt;

  const run = (action: CommitmentAction) => {
    const go = () => transition.mutate({ action, version: c.version });
    if (!CONFIRM.includes(action)) return go();
    Alert.alert(t(`actions.${action}`), t(`actions.confirmText.${action}`), [
      { text: t('common.back'), style: 'cancel' },
      { text: t(`actions.${action}`), style: 'destructive', onPress: go },
    ]);
  };
  const confirmDelete = () =>
    Alert.alert(t('detail.delete'), t('detail.deleteConfirm'), [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('detail.delete'),
        style: 'destructive',
        onPress: () => remove.mutate(undefined, { onSuccess: () => router.back() }),
      },
    ]);

  return (
    <Screen>
      <Stack.Screen
        options={{ title: t(`categories.${c.category.key}`, { defaultValue: c.category.name }) }}
      />
      <T variant="title" role="header">
        {c.title}
      </T>
      <T muted>{counterpart(c, t)}</T>
      {state ? (
        <T variant="label" style={{ color: colors.accentSoft }}>
          {state}
        </T>
      ) : null}
      {c.archivedAt ? <T muted>{t('detail.archived')}</T> : null}
      <DeadlineText c={c} />
      {c.amount ? <T variant="heading">{formatMoney(c.amount.minor, c.amount.currency)}</T> : null}
      <T variant="caption" muted>
        {t(`priority.${c.priority}`)}
      </T>
      {c.description ? <T>{c.description}</T> : null}
      {c.conditions ? (
        <View style={styles.card}>
          <T variant="label">{t('form.conditions')}</T>
          <T>{c.conditions}</T>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {allowedActions(c).map((a) => (
          <Chip key={a} label={t(`actions.${a}`)} selected={false} onPress={() => run(a)} />
        ))}
      </View>
      <ErrorMessage error={transition.error} />
      {!frozen ? (
        <Button
          variant="secondary"
          label={t('detail.edit')}
          onPress={() => router.push(`/commitment/${c.id}/edit`)}
        />
      ) : null}

      <Dependencies c={c} />
      <Comments id={c.id} />
      <History id={c.id} tz={me.timezone} dateFormat={me.dateFormat} />

      <ErrorMessage error={remove.error} />
      <Button
        variant="link"
        label={t('detail.delete')}
        onPress={confirmDelete}
        loading={remove.isPending}
      />
    </Screen>
  );
}

function Dependencies({ c }: { c: CommitmentDetail }) {
  const { t } = useTranslation();
  const dep = useDependency(c.id);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const candidates = useCommitments({ q: q.trim() || undefined, limit: '20' });
  const taken = new Set([c.id, ...c.dependsOn.map((d) => d.id)]);
  const options = (candidates.data?.pages[0]?.items ?? [])
    .filter((x) => !taken.has(x.id))
    .slice(0, 6);

  return (
    <Section title={t('detail.dependsOn')}>
      {c.dependsOn.length === 0 ? <T muted>{t('detail.noDependencies')}</T> : null}
      {c.dependsOn.map((d) => (
        <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Pressable
            accessibilityRole="link"
            style={{ flex: 1 }}
            onPress={() => router.push(`/commitment/${d.id}`)}
          >
            <T>{d.title}</T>
            <T variant="caption" muted>
              {t(`commitments.fulfillment.${d.fulfillmentState}`)}
            </T>
          </Pressable>
          <Chip
            label={t('detail.remove')}
            selected={false}
            onPress={() => dep.mutate({ dependsOnId: d.id, remove: true })}
          />
        </View>
      ))}
      {c.blocks.length ? (
        <T variant="caption" muted>
          {t('detail.blocks', { titles: c.blocks.map((b) => b.title).join(', ') })}
        </T>
      ) : null}
      {adding ? (
        <>
          <Field
            label={t('detail.findCommitment')}
            value={q}
            onChangeText={setQ}
            autoCorrect={false}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {options.map((o) => (
              <Chip
                key={o.id}
                label={o.title}
                selected={false}
                onPress={() =>
                  dep.mutate({ dependsOnId: o.id }, { onSuccess: () => setAdding(false) })
                }
              />
            ))}
          </View>
        </>
      ) : (
        <Button
          variant="secondary"
          label={t('detail.addDependency')}
          onPress={() => setAdding(true)}
        />
      )}
      <ErrorMessage error={dep.error} />
    </Section>
  );
}

function Comments({ id }: { id: string }) {
  const { t } = useTranslation();
  const comments = useComments(id);
  const add = useAddComment(id);
  const [body, setBody] = useState('');
  return (
    <Section title={t('detail.comments')}>
      {comments.data?.items.map((c) => (
        <View key={c.id} style={styles.card}>
          <T>{c.body}</T>
        </View>
      ))}
      <ErrorMessage error={comments.error} />
      <Field
        label={t('detail.addComment')}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={5000}
      />
      <Button
        variant="secondary"
        label={t('detail.send')}
        disabled={!body.trim()}
        loading={add.isPending}
        onPress={() => add.mutate(body.trim(), { onSuccess: () => setBody('') })}
      />
      <ErrorMessage error={add.error} />
    </Section>
  );
}

function History({
  id,
  tz,
  dateFormat,
}: {
  id: string;
  tz: string;
  dateFormat: 'DMY' | 'MDY' | 'YMD';
}) {
  const { t } = useTranslation();
  const events = useEvents(id);
  const items = events.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Section title={t('detail.history')}>
      {items.map((e) => {
        const at = new Date(e.occurredAt);
        return (
          <View key={e.id} style={{ gap: 2 }}>
            <T>{describeEvent(e, t)}</T>
            {e.note ? <T muted>“{e.note}”</T> : null}
            <T
              variant="caption"
              muted
            >{`${formatDateOnly(localDate(at, tz), dateFormat)} ${formatTime(at, tz)}`}</T>
          </View>
        );
      })}
      <ErrorMessage error={events.error} />
      {events.hasNextPage ? (
        <Button
          variant="link"
          label={t('detail.older')}
          loading={events.isFetchingNextPage}
          onPress={() => void events.fetchNextPage()}
        />
      ) : null}
    </Section>
  );
}
