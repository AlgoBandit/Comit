import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import {
  type DateFormat,
  DateFormatPicker,
  deviceTimeZone,
  TimeZonePicker,
  type UseCase,
  UseCasePicker,
} from '../prefs';
import { useMe, useUpdateMe } from '../queries';
import { colors, space } from '../theme';
import { Button, ErrorMessage, Field, Screen, T } from '../ui';

const TOTAL = 3;

/** Profile → time and language → use cases (optional). Saved once at the end, so nothing half-done is stored. */
export default function Onboarding() {
  const { t } = useTranslation();
  const me = useMe();
  const update = useUpdateMe();
  const [step, setStep] = useState(1);
  const [displayName, setDisplayName] = useState(me.data?.displayName ?? '');
  const [timezone, setTimezone] = useState(deviceTimeZone);
  const [dateFormat, setDateFormat] = useState<DateFormat>(me.data?.dateFormat ?? 'DMY');
  const [useCases, setUseCases] = useState<UseCase[]>([]);

  const finish = (cases: UseCase[]) =>
    update.mutate({
      displayName: displayName.trim(),
      locale: 'en',
      timezone,
      dateFormat,
      useCases: cases,
      onboardingCompleted: true,
    });

  return (
    <Screen>
      <T variant="caption" muted>
        {t('onboarding.step', { current: step, total: TOTAL })}
      </T>

      {step === 1 && (
        <>
          <T variant="title" role="header">
            {t('onboarding.nameTitle')}
          </T>
          <Field
            label={t('register.name')}
            value={displayName}
            onChangeText={setDisplayName}
            autoCapitalize="words"
            maxLength={80}
          />
          <Button
            label={t('common.continue')}
            disabled={!displayName.trim()}
            onPress={() => setStep(2)}
          />
        </>
      )}

      {step === 2 && (
        <>
          <T variant="title" role="header">
            {t('onboarding.prefsTitle')}
          </T>
          <T muted>{t('onboarding.prefsBody')}</T>
          <View style={{ gap: space.sm }}>
            <T variant="label">{t('onboarding.language')}</T>
            <T style={{ color: colors.accentSoft }}>{t('onboarding.english')}</T>
            <T variant="caption" muted>
              {t('onboarding.moreLanguages')}
            </T>
          </View>
          <TimeZonePicker value={timezone} onChange={setTimezone} />
          <DateFormatPicker value={dateFormat} onChange={setDateFormat} timeZone={timezone} />
          <Button label={t('common.continue')} onPress={() => setStep(3)} />
          <Button label={t('common.back')} variant="link" onPress={() => setStep(1)} />
        </>
      )}

      {step === 3 && (
        <>
          <T variant="title" role="header">
            {t('onboarding.useCasesTitle')}
          </T>
          <T muted>{t('onboarding.useCasesBody')}</T>
          <UseCasePicker value={useCases} onChange={setUseCases} />
          <ErrorMessage error={update.error} />
          <Button
            label={t('onboarding.finish')}
            loading={update.isPending}
            onPress={() => finish(useCases)}
          />
          <Button
            label={t('common.skip')}
            variant="link"
            disabled={update.isPending}
            onPress={() => finish([])}
          />
          <Button
            label={t('common.back')}
            variant="link"
            disabled={update.isPending}
            onPress={() => setStep(2)}
          />
        </>
      )}
    </Screen>
  );
}
