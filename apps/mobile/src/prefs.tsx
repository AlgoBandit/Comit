import { DATE_FORMATS, formatDateOnly, isValidTimeZone, localDate, USE_CASES } from '@commit/core';
import { getCalendars } from 'expo-localization';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { colors, minTouch, space } from './theme';
import ZONES from './timezones.json';
import { Chip, Field, T } from './ui';

export type DateFormat = (typeof DATE_FORMATS)[number];
export type UseCase = (typeof USE_CASES)[number];

export function deviceTimeZone(): string {
  const tz = getCalendars()[0]?.timeZone;
  return tz && isValidTimeZone(tz) ? tz : 'UTC';
}

// Hermes lacks Intl.supportedValuesOf, so the list ships with the app (regenerate: Intl.supportedValuesOf('timeZone') in Node).
const ALL_ZONES = ZONES.filter(isValidTimeZone);

export function TimeZonePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (tz: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/\s+/g, '_');
    if (!q) return [];
    return ALL_ZONES.filter((z) => z.toLowerCase().includes(q)).slice(0, 8);
  }, [query]);

  return (
    <View style={{ gap: space.sm }}>
      <T variant="label">{t('onboarding.timezone')}</T>
      <T style={{ color: colors.accentSoft }}>{value.replace(/_/g, ' ')}</T>
      <Field
        label={t('onboarding.timezoneSearch')}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {matches.map((z) => (
        <Pressable
          key={z}
          accessibilityRole="button"
          accessibilityLabel={z}
          onPress={() => {
            onChange(z);
            setQuery('');
          }}
          style={{ minHeight: minTouch, justifyContent: 'center' }}
        >
          <T>{z.replace(/_/g, ' ')}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function DateFormatPicker({
  value,
  onChange,
  timeZone,
}: {
  value: DateFormat;
  onChange: (f: DateFormat) => void;
  timeZone: string;
}) {
  const { t } = useTranslation();
  const today = localDate(new Date(), timeZone);
  return (
    <View style={{ gap: space.sm }}>
      <T variant="label">{t('onboarding.dateFormat')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {DATE_FORMATS.map((f) => (
          <Chip
            key={f}
            label={formatDateOnly(today, f)}
            selected={value === f}
            onPress={() => onChange(f)}
          />
        ))}
      </View>
    </View>
  );
}

export function UseCasePicker({
  value,
  onChange,
}: {
  value: UseCase[];
  onChange: (v: UseCase[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {USE_CASES.map((u) => (
        <Chip
          key={u}
          label={t(`useCases.${u}`)}
          selected={value.includes(u)}
          onPress={() => onChange(value.includes(u) ? value.filter((x) => x !== u) : [...value, u])}
        />
      ))}
    </View>
  );
}
