import type { Commitment, CommitmentEvent, Party } from '@commit/core';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { formatDeadline, formatMoney } from './format';
import { useMe } from './queries';
import { colors, minTouch, radius, space } from './theme';
import { T } from './ui';

export const partyName = (p: Party, t: TFunction) => ('self' in p ? t('detail.you') : p.name);

/** "To Anna", "From Sam", or "Just me", seen from the signed-in user's side. */
export function counterpart(c: Commitment, t: TFunction): string {
  const others = (list: Party[]) =>
    list
      .filter((p) => !('self' in p))
      .map((p) => partyName(p, t))
      .join(', ');
  if (c.direction === 'mine') {
    const names = others(c.beneficiaries);
    return names ? t('commitments.direction.mine', { names }) : t('commitments.direction.personal');
  }
  if (c.direction === 'theirs')
    return t('commitments.direction.theirs', { names: others(c.responsible) });
  return [...c.responsible, ...c.beneficiaries].map((p) => partyName(p, t)).join(', ');
}

const CONDITION_COLOR = {
  overdue: colors.error,
  due_today: colors.warning,
  upcoming: colors.textMuted,
  none: colors.textMuted,
};

export function DeadlineText({ c }: { c: Commitment }) {
  const { t } = useTranslation();
  const me = useMe().data;
  if (!me) return null;
  const date = formatDeadline(c.deadline, me);
  if (!date) return null;
  const label =
    c.deadlineCondition === 'overdue'
      ? t('commitments.condition.overdue', { date })
      : c.deadlineCondition === 'due_today'
        ? t('commitments.condition.due_today', { date })
        : t('commitments.condition.upcoming', { date });
  return (
    <T variant="caption" style={{ color: CONDITION_COLOR[c.deadlineCondition] }}>
      {label}
    </T>
  );
}

/** Short state summary, only where it says something the list does not already imply. */
export function stateLabel(c: Commitment, t: TFunction): string | null {
  if (c.agreementState === 'cancelled') return t('commitments.agreement.cancelled');
  if (c.fulfillmentState === 'completed') return t('commitments.fulfillment.completed');
  const parts = [];
  if (c.agreementState !== 'confirmed') parts.push(t(`commitments.agreement.${c.agreementState}`));
  if (c.fulfillmentState !== 'not_started')
    parts.push(t(`commitments.fulfillment.${c.fulfillmentState}`));
  return parts.length ? parts.join(' · ') : null;
}

export function CommitmentRow({ c }: { c: Commitment }) {
  const { t } = useTranslation();
  const state = stateLabel(c, t);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={c.title}
      onPress={() => router.push(`/commitment/${c.id}`)}
      style={({ pressed }) => ({
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        padding: space.md,
        minHeight: minTouch,
        gap: space.xs,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <T variant="label" style={{ flex: 1 }}>
          {c.title}
        </T>
        {c.amount ? (
          <T variant="label" style={{ color: colors.accentSoft }}>
            {formatMoney(c.amount.minor, c.amount.currency)}
          </T>
        ) : null}
      </View>
      <T variant="caption" muted>
        {counterpart(c, t)}
        {state ? ` · ${state}` : ''}
      </T>
      <DeadlineText c={c} />
    </Pressable>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <T variant="heading" role="header">
        {title}
      </T>
      {children}
    </View>
  );
}

/** One line per history entry, in the user's language. */
export function describeEvent(e: CommitmentEvent, t: TFunction): string {
  const after = e.after ?? {};
  switch (e.type) {
    case 'state_changed':
      return t(`events.action.${String(after.action)}`, {
        defaultValue: t('events.state_changed'),
      });
    case 'updated':
      return t('events.updated', {
        fields: Object.keys(after)
          .map((k) => t(`events.fields.${k}`, { defaultValue: k }))
          .join(', '),
      });
    case 'dependency_added':
      return t('events.dependency_added', { title: String(after.title ?? '') });
    default:
      return t(`events.${e.type}`);
  }
}
