import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { formatMoney } from '../format';
import { useAnswerInvitation, useInvitation } from '../queries';
import { usePendingInvite } from '../session';
import { space } from '../theme';
import { Button, ErrorMessage, Loading, Notice, Screen, styles, T } from '../ui';

export default function Invite() {
  const { t } = useTranslation();
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const preview = useInvitation(token);
  const answer = useAnswerInvitation(token);
  useEffect(() => usePendingInvite.setState({ token: undefined }), []);

  if (preview.isPending) return <Loading />;
  if (preview.isError)
    return (
      <Screen>
        <ErrorMessage error={preview.error} />
      </Screen>
    );
  const p = preview.data;
  const open = (id: string) => router.replace(`/commitment/${id}`);
  return (
    <Screen>
      <T variant="title" role="header">
        {t('invite.title', { name: p.ownerName })}
      </T>
      <View style={styles.card}>
        <T variant="heading">{p.title}</T>
        <T muted>{t(`invite.direction.${p.direction}`, { name: p.ownerName })}</T>
        {p.amount ? <T>{formatMoney(p.amount.minor, p.amount.currency)}</T> : null}
        {p.deadline ? <T muted>{t('invite.due', { when: p.deadline })}</T> : null}
        {p.description ? <T>{p.description}</T> : null}
      </View>
      <T variant="caption" muted>
        {t(`invite.access.${p.access}`)}
      </T>
      {p.status === 'pending' ? (
        <View style={{ gap: space.sm }}>
          <ErrorMessage error={answer.error} />
          <Button
            label={t('invite.accept')}
            loading={answer.isPending && answer.variables === 'accept'}
            onPress={() => answer.mutate('accept', { onSuccess: (r) => r && open(r.commitmentId) })}
          />
          <Button
            variant="secondary"
            label={t('invite.reject')}
            loading={answer.isPending && answer.variables === 'reject'}
            onPress={() => answer.mutate('reject', { onSuccess: () => router.replace('/') })}
          />
        </View>
      ) : (
        <>
          <Notice>{t(`invite.status.${p.status}`)}</Notice>
          {p.commitmentId ? (
            <Button label={t('invite.open')} onPress={() => open(p.commitmentId!)} />
          ) : null}
        </>
      )}
    </Screen>
  );
}
