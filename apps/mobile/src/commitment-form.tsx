import {
  type CommitmentDetail,
  type CreateCommitmentInput,
  type DeadlineInput,
  formatDateOnly,
  isValidCurrency,
  localDate,
  PRIORITIES,
  type PartyRef,
  startOfLocalDay,
} from '@commit/core';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Switch, View } from 'react-native';
import { formatTime, minorToInput, parseMoney } from './format';
import {
  useCategories,
  useContacts,
  useCreateCommitment,
  useMe,
  useSaveContact,
  useUpdateCommitment,
} from './queries';
import { colors, space } from './theme';
import { Button, Chip, ErrorMessage, Field, Screen, T } from './ui';

type Who = 'mine' | 'theirs' | 'personal';
type DeadlineKind = DeadlineInput['kind'];

/** The form edits the common shapes: me alone, me to one person, or one person to me. */
function initialWho(c?: CommitmentDetail): {
  who: Who;
  contact: { id: string; name: string } | null;
  editable: boolean;
} {
  if (!c) return { who: 'mine', contact: null, editable: true };
  const parties = [...c.responsible, ...c.beneficiaries];
  const contacts = parties.filter((p) => !('self' in p));
  const first = contacts[0];
  const simple = parties.length <= 2 && contacts.length <= 1 && c.direction !== 'other';
  if (!simple) return { who: 'mine', contact: null, editable: false };
  if (!first || 'self' in first) return { who: 'personal', contact: null, editable: true };
  return {
    who: c.direction === 'theirs' ? 'theirs' : 'mine',
    contact: { id: first.contactId, name: first.name },
    editable: true,
  };
}

export function CommitmentForm({ initial }: { initial?: CommitmentDetail }) {
  const { t } = useTranslation();
  const me = useMe().data!;
  const categories = useCategories();
  const create = useCreateCommitment();
  const update = useUpdateCommitment(initial?.id ?? '');
  const [idempotencyKey] = useState(() => randomUUID()); // one per form, so a retried submit never creates twice

  const start = initialWho(initial);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [who, setWho] = useState<Who>(start.who);
  const [contact, setContact] = useState(start.contact);
  const [categoryId, setCategoryId] = useState(initial?.category.id);
  const [priority, setPriority] = useState(initial?.priority ?? 'normal');
  const d = initial?.deadline ?? { kind: 'none' as const };
  const [kind, setKind] = useState<DeadlineKind>(d.kind);
  const [tz] = useState(d.kind === 'none' ? me.timezone : d.tz);
  const [picked, setPicked] = useState(() =>
    d.kind === 'date'
      ? new Date(startOfLocalDay(d.date, d.tz).getTime() + 12 * 3_600_000)
      : d.kind === 'datetime'
        ? new Date(d.at)
        : new Date(Date.now() + 86_400_000),
  );
  const [currency, setCurrency] = useState(initial?.amount?.currency ?? 'EUR'); // shortcut: EUR default, until a currency preference exists
  const [amount, setAmount] = useState(
    initial?.amount ? minorToInput(initial.amount.minor, initial.amount.currency) : '',
  );
  const [description, setDescription] = useState(initial?.description ?? '');
  const [conditions, setConditions] = useState(initial?.conditions ?? '');
  const [agreed, setAgreed] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

  const category = categoryId ?? categories.data?.items.find((c) => c.key === 'personal')?.id;
  const pending = create.isPending || update.isPending;

  function deadline(): DeadlineInput {
    if (kind === 'none') return { kind: 'none' };
    if (kind === 'date') return { kind: 'date', date: localDate(picked, tz), tz };
    return { kind: 'datetime', at: picked.toISOString(), tz };
  }

  function submit() {
    setProblem(null);
    const cur = currency.trim().toUpperCase();
    const minor = amount.trim() ? parseMoney(amount, cur) : null;
    if (!title.trim()) return setProblem(t('form.errors.title'));
    if (who !== 'personal' && start.editable && !contact)
      return setProblem(t('form.errors.person'));
    if (amount.trim() && (!isValidCurrency(cur) || minor === null))
      return setProblem(t('form.errors.amount'));
    if (!category) return setProblem(t('errors.unknown'));

    const self: PartyRef = { self: true };
    const other: PartyRef[] = contact ? [{ contactId: contact.id }] : [];
    const body = {
      title: title.trim(),
      description: description.trim() || null,
      categoryId: category,
      priority,
      deadline: deadline(),
      amount: minor === null ? null : { minor, currency: cur },
      conditions: conditions.trim() || null,
      ...(start.editable && {
        responsible: who === 'theirs' ? other : [self],
        beneficiaries: who === 'mine' ? other : who === 'theirs' ? [self] : [],
      }),
    };

    if (!initial) {
      create.mutate(
        {
          body: { ...(body as CreateCommitmentInput), agreed: who === 'personal' || agreed },
          key: idempotencyKey,
        },
        { onSuccess: (c) => router.replace(`/commitment/${c.id}`) },
      );
      return;
    }
    // The server compares every field and records only real changes.
    update.mutate({ version: initial.version, ...body }, { onSuccess: () => router.back() });
  }

  return (
    <Screen>
      <Field
        label={t('form.title')}
        value={title}
        onChangeText={setTitle}
        placeholder={t('form.titleHint')}
        maxLength={200}
      />

      {start.editable ? (
        <>
          <T variant="label">{t('form.who')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {(['mine', 'theirs', 'personal'] as const).map((w) => (
              <Chip
                key={w}
                label={t(`form.whoOptions.${w}`)}
                selected={who === w}
                onPress={() => setWho(w)}
              />
            ))}
          </View>
          {who !== 'personal' ? <ContactPicker value={contact} onChange={setContact} /> : null}
        </>
      ) : (
        <T muted>{t('form.partiesLocked')}</T>
      )}

      <T variant="label">{t('form.category')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {categories.data?.items.map((c) => (
          <Chip
            key={c.id}
            label={t(`categories.${c.key}`, { defaultValue: c.name })}
            selected={category === c.id}
            onPress={() => setCategoryId(c.id)}
          />
        ))}
      </View>
      <ErrorMessage error={categories.error} />

      <T variant="label">{t('form.priority')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {PRIORITIES.map((p) => (
          <Chip
            key={p}
            label={t(`priority.${p}`)}
            selected={priority === p}
            onPress={() => setPriority(p)}
          />
        ))}
      </View>

      <T variant="label">{t('form.deadline')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {(['none', 'date', 'datetime'] as const).map((k) => (
          <Chip
            key={k}
            label={t(`form.deadlineKinds.${k}`)}
            selected={kind === k}
            onPress={() => setKind(k)}
          />
        ))}
      </View>
      {kind !== 'none' ? (
        <DatePicker value={picked} onChange={setPicked} withTime={kind === 'datetime'} tz={tz} />
      ) : null}

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 2 }}>
          <Field
            label={t('form.amount')}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label={t('form.currency')}
            value={currency}
            onChangeText={setCurrency}
            autoCapitalize="characters"
            maxLength={3}
            autoCorrect={false}
          />
        </View>
      </View>

      <Field
        label={t('form.description')}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={10_000}
        style={{ minHeight: 80 }}
      />
      <Field
        label={t('form.conditions')}
        value={conditions}
        onChangeText={setConditions}
        multiline
        maxLength={2000}
        placeholder={t('form.conditionsHint')}
      />

      {!initial && who !== 'personal' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <T style={{ flex: 1 }}>{t('form.agreed')}</T>
          <Switch
            accessibilityLabel={t('form.agreed')}
            value={agreed}
            onValueChange={setAgreed}
            trackColor={{ true: colors.accent }}
          />
        </View>
      ) : null}

      {problem ? <T style={{ color: colors.error }}>{problem}</T> : null}
      <ErrorMessage error={create.error ?? update.error} />
      <Button
        label={initial ? t('form.save') : t('form.create')}
        onPress={submit}
        loading={pending}
      />
    </Screen>
  );
}

function ContactPicker({
  value,
  onChange,
}: {
  value: { id: string; name: string } | null;
  onChange: (c: { id: string; name: string } | null) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const contacts = useContacts(q.trim());
  const add = useSaveContact();

  if (value) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Chip label={value.name} selected onPress={() => onChange(null)} />
        <T variant="caption" muted>
          {t('form.tapToChange')}
        </T>
      </View>
    );
  }
  const name = q.trim();
  const matches = contacts.data?.items.slice(0, 6) ?? [];
  const exact = matches.some((c) => c.displayName.toLowerCase() === name.toLowerCase());
  return (
    <View style={{ gap: space.sm }}>
      <Field
        label={t('form.person')}
        value={q}
        onChangeText={setQ}
        placeholder={t('form.personHint')}
        autoCorrect={false}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {matches.map((c) => (
          <Chip
            key={c.id}
            label={c.displayName}
            selected={false}
            onPress={() => onChange({ id: c.id, name: c.displayName })}
          />
        ))}
        {name && !exact ? (
          <Chip
            label={t('form.addPerson', { name })}
            selected={false}
            onPress={() =>
              add.mutate(
                { displayName: name },
                { onSuccess: (c) => onChange({ id: c.id, name: c.displayName }) },
              )
            }
          />
        ) : null}
      </View>
      <ErrorMessage error={add.error ?? contacts.error} />
    </View>
  );
}

/** Native picker, shown in the commitment's time zone. iOS draws it inline; Android opens dialogs. */
function DatePicker({
  value,
  onChange,
  withTime,
  tz,
}: {
  value: Date;
  onChange: (d: Date) => void;
  withTime: boolean;
  tz: string;
}) {
  const me = useMe().data!;
  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        value={value}
        mode={withTime ? 'datetime' : 'date'}
        display="compact"
        timeZoneName={tz}
        themeVariant="dark"
        accentColor={colors.accentSoft}
        onValueChange={(_, date) => onChange(date)}
        style={{ alignSelf: 'flex-start' }}
      />
    );
  }
  const openTime = (date: Date) =>
    DateTimePickerAndroid.open({
      value: date,
      mode: 'time',
      is24Hour: true,
      timeZoneName: tz,
      onValueChange: (_, d) => onChange(d),
    });
  const label = `${formatDateOnly(localDate(value, tz), me.dateFormat)}${withTime ? ` ${formatTime(value, tz)}` : ''}`;
  return (
    <Button
      variant="secondary"
      label={label}
      onPress={() =>
        DateTimePickerAndroid.open({
          value,
          mode: 'date',
          timeZoneName: tz,
          onValueChange: (_, d) => {
            onChange(d);
            if (withTime) openTime(d);
          },
        })
      }
    />
  );
}
