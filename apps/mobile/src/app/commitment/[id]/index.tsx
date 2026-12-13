import {
  ACCESS_LEVELS,
  type AccessLevel,
  applyTransition,
  canDo,
  type CommitmentAction,
  type CommitmentDetail,
  EVIDENCE_TYPES,
  MAX_EVIDENCE_BYTES,
  formatDateOnly,
  isActive,
  localDate,
  TRANSITION_ACTIONS,
} from '@commit/core';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, Share, View } from 'react-native';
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
  evidenceUrl,
  useDeleteCommitment,
  useDeleteEvidence,
  useDependency,
  useEvents,
  useEvidence,
  useInvite,
  useMe,
  useRemoveMember,
  useRevokeInvitation,
  useSharing,
  useTransition,
  useUploadEvidence,
} from '../../../queries';
import { colors, space } from '../../../theme';
import { Button, Chip, ErrorMessage, Field, Loading, Notice, Screen, styles, T } from '../../../ui';

// Who may do what on a shared commitment; the server enforces the same table.
const NEEDS: Partial<Record<CommitmentAction, AccessLevel>> = {
  confirm: 'comment',
  dispute: 'comment',
  start: 'edit',
  wait: 'edit',
  resume: 'edit',
  complete: 'edit',
  reopen: 'edit',
};

/** Buttons for every action the state machine and the viewer's access allow; the server checks again. */
function allowedActions(c: CommitmentDetail): CommitmentAction[] {
  const mine = (a: CommitmentAction) => canDo(c.access, NEEDS[a] ?? 'owner');
  if (c.archivedAt) return mine('restore') ? ['restore'] : [];
  const state = { agreement: c.agreementState, fulfillment: c.fulfillmentState };
  const moves: CommitmentAction[] = TRANSITION_ACTIONS.filter((a) => applyTransition(state, a).ok);
  return (isActive(state) ? moves : [...moves, 'archive' as const]).filter(mine);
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
      {/* shortcut: parties are the owner's contacts, so a member can't be shown "from whom"; add the viewer's role to the API if members need it. */}
      {c.access === 'owner' ? <T muted>{counterpart(c, t)}</T> : null}
      {c.sharedBy ? (
        <T variant="caption" muted>
          {t('share.sharedBy', { name: c.sharedBy, access: t(`share.access.${c.access}`) })}
        </T>
      ) : null}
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
      {!frozen && canDo(c.access, 'edit') ? (
        <Button
          variant="secondary"
          label={t('detail.edit')}
          onPress={() => router.push(`/commitment/${c.id}/edit`)}
        />
      ) : null}

      {c.access === 'owner' ? <Dependencies c={c} /> : null}
      {c.access === 'owner' ? <Sharing c={c} /> : <Leave id={c.id} myId={me.id} />}
      <EvidenceSection c={c} myId={me.id} />
      {canDo(c.access, 'comment') ? <Comments id={c.id} /> : null}
      <History id={c.id} tz={me.timezone} dateFormat={me.dateFormat} />

      {c.access === 'owner' ? (
        <>
          <ErrorMessage error={remove.error} />
          <Button
            variant="link"
            label={t('detail.delete')}
            onPress={confirmDelete}
            loading={remove.isPending}
          />
        </>
      ) : null}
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

function Sharing({ c }: { c: CommitmentDetail }) {
  const { t } = useTranslation();
  const sharing = useSharing(c.id, true);
  const invite = useInvite(c.id);
  const revoke = useRevokeInvitation(c.id);
  const removeMember = useRemoveMember(c.id);
  const [access, setAccess] = useState<AccessLevel>('comment');
  const [email, setEmail] = useState('');
  const frozen = c.agreementState === 'cancelled';

  const send = (byEmail: boolean) =>
    invite.mutate(byEmail ? { access, email: email.trim() } : { access }, {
      onSuccess: (inv) => {
        setEmail('');
        // A link with no email goes out through the phone's share sheet; it is shown only now.
        if (!byEmail)
          void Share.share({ message: t('share.message', { title: c.title, link: inv.link }) });
      },
    });

  return (
    <Section title={t('share.title')}>
      {sharing.data?.members.map((m) => (
        <View key={m.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <T style={{ flex: 1 }}>{`${m.name} · ${t(`share.access.${m.access}`)}`}</T>
          <Chip
            label={t('detail.remove')}
            selected={false}
            onPress={() => removeMember.mutate(m.userId)}
          />
        </View>
      ))}
      {sharing.data?.invitations.map((i) => (
        <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <T muted style={{ flex: 1 }}>
            {t('share.pending', { who: i.contactName ?? i.email ?? t('share.link') })}
          </T>
          <Chip label={t('share.revoke')} selected={false} onPress={() => revoke.mutate(i.id)} />
        </View>
      ))}
      <ErrorMessage error={sharing.error ?? revoke.error ?? removeMember.error} />
      {frozen ? null : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {ACCESS_LEVELS.map((a) => (
              <Chip
                key={a}
                label={t(`share.access.${a}`)}
                selected={access === a}
                onPress={() => setAccess(a)}
              />
            ))}
          </View>
          <Field
            label={t('share.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button
            variant="secondary"
            label={t('share.sendEmail')}
            disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
            loading={invite.isPending && !!invite.variables?.email}
            onPress={() => send(true)}
          />
          <Button
            variant="secondary"
            label={t('share.shareLink')}
            loading={invite.isPending && !invite.variables?.email}
            onPress={() => send(false)}
          />
          {invite.isSuccess && invite.data.email ? (
            <Notice>{t('share.sent', { email: invite.data.email })}</Notice>
          ) : null}
          <ErrorMessage error={invite.error} />
        </>
      )}
    </Section>
  );
}

function Leave({ id, myId }: { id: string; myId: string }) {
  const { t } = useTranslation();
  const leave = useRemoveMember(id);
  return (
    <>
      <ErrorMessage error={leave.error} />
      <Button
        variant="link"
        label={t('share.leave')}
        loading={leave.isPending}
        onPress={() =>
          Alert.alert(t('share.leave'), t('share.leaveConfirm'), [
            { text: t('common.back'), style: 'cancel' },
            {
              text: t('share.leave'),
              style: 'destructive',
              onPress: () => leave.mutate(myId, { onSuccess: () => router.back() }),
            },
          ])
        }
      />
    </>
  );
}

const MIME_BY_EXT: Record<string, keyof typeof EVIDENCE_TYPES> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  pdf: 'application/pdf',
};

function EvidenceSection({ c, myId }: { c: CommitmentDetail; myId: string }) {
  const { t } = useTranslation();
  const list = useEvidence(c.id);
  const upload = useUploadEvidence(c.id);
  const del = useDeleteEvidence(c.id);
  const [openError, setOpenError] = useState<unknown>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const canAdd = canDo(c.access, 'comment') && c.agreementState !== 'cancelled';

  const add = (file: {
    uri: string;
    name: string;
    size?: number | null;
    mimeType?: string | null;
  }) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const mimeType = (
      file.mimeType && file.mimeType in EVIDENCE_TYPES ? file.mimeType : MIME_BY_EXT[ext]
    ) as keyof typeof EVIDENCE_TYPES | undefined;
    upload.reset();
    if (!mimeType) return setPickError(t('evidence.badType'));
    if (!file.size || file.size > MAX_EVIDENCE_BYTES) return setPickError(t('evidence.tooBig'));
    setPickError(null);
    upload.mutate({ uri: file.uri, fileName: file.name, mimeType, sizeBytes: file.size });
  };
  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    const a = r.assets?.[0];
    if (!r.canceled && a)
      add({ uri: a.uri, name: a.fileName ?? 'photo.jpg', size: a.fileSize, mimeType: a.mimeType });
  };
  const pickPdf = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    const a = r.assets?.[0];
    if (!r.canceled && a) add({ uri: a.uri, name: a.name, size: a.size, mimeType: a.mimeType });
  };
  const open = async (evidenceId: string) => {
    setOpenError(null);
    try {
      await Linking.openURL((await evidenceUrl(c.id, evidenceId)).url);
    } catch (e) {
      setOpenError(e);
    }
  };

  const items = list.data?.items ?? [];
  return (
    <Section title={t('evidence.title')}>
      {items.length === 0 && !list.isPending ? <T muted>{t('evidence.none')}</T> : null}
      {items.map((e) => (
        <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Pressable
            accessibilityRole="link"
            disabled={e.status !== 'clean'}
            onPress={() => void open(e.id)}
            style={{ flex: 1 }}
          >
            <T>{e.fileName}</T>
            <T variant="caption" muted>
              {`${e.uploadedBy} · ${t(`evidence.status.${e.status}`)}`}
            </T>
          </Pressable>
          {c.access === 'owner' || e.uploaderId === myId ? (
            <Chip label={t('detail.remove')} selected={false} onPress={() => del.mutate(e.id)} />
          ) : null}
        </View>
      ))}
      <ErrorMessage error={list.error ?? del.error ?? openError} />
      {canAdd ? (
        <>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                variant="secondary"
                label={t('evidence.addPhoto')}
                loading={upload.isPending}
                onPress={() => void pickPhoto()}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                variant="secondary"
                label={t('evidence.addPdf')}
                loading={upload.isPending}
                onPress={() => void pickPdf()}
              />
            </View>
          </View>
          <T variant="caption" muted>
            {t('evidence.hint')}
          </T>
          {pickError ? (
            <View accessibilityRole="alert" style={styles.errorBox}>
              <T style={{ color: colors.error }}>{pickError}</T>
            </View>
          ) : null}
          <ErrorMessage error={upload.error} />
        </>
      ) : null}
    </Section>
  );
}
