import { EXPORT_TTL_HOURS, formatDateOnly, localDate } from '@commit/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { formatTime } from '../../format';
import { exportUrl, useDataExport, useMe, useRequestExport } from '../../queries';
import { space } from '../../theme';
import { Button, ErrorMessage, Loading, Screen, T } from '../../ui';

export default function Privacy() {
  const { t } = useTranslation();
  const me = useMe().data!;
  const latest = useDataExport();
  const request = useRequestExport();
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<unknown>(null);
  if (latest.isPending) return <Loading />;
  const e = latest.data?.export;
  const busy = e?.status === 'queued' || e?.status === 'building';
  const ready = e?.status === 'ready' && e.expiresAt !== null;

  const download = async () => {
    setOpening(true);
    setOpenError(null);
    try {
      await Linking.openURL((await exportUrl(e!.id)).url);
    } catch (err) {
      setOpenError(err);
    } finally {
      setOpening(false);
    }
  };

  return (
    <Screen>
      <View style={{ gap: space.sm }}>
        <T variant="label">{t('privacy.exportTitle')}</T>
        <T muted>{t('privacy.exportIntro', { hours: EXPORT_TTL_HOURS })}</T>
        {busy ? <T>{t('privacy.exportBusy')}</T> : null}
        {e?.status === 'failed' ? <T>{t('privacy.exportFailed')}</T> : null}
        {ready ? (
          <>
            <T>
              {t('privacy.exportReady', {
                until: `${formatDateOnly(localDate(new Date(e.expiresAt!), me.timezone), me.dateFormat)} ${formatTime(new Date(e.expiresAt!), me.timezone)}`,
                size: `${Math.max(1, Math.round((e.sizeBytes ?? 0) / 1024))} KB`,
              })}
            </T>
            <Button label={t('privacy.download')} loading={opening} onPress={download} />
            <ErrorMessage error={openError} />
          </>
        ) : null}
        {!busy && !ready ? (
          <Button
            label={t('privacy.requestExport')}
            loading={request.isPending}
            onPress={() => request.mutate()}
          />
        ) : null}
        <ErrorMessage error={request.error ?? latest.error} />
      </View>

      <View style={{ gap: space.sm }}>
        <T variant="label">{t('privacy.deleteTitle')}</T>
        <T muted>{t('privacy.deleteIntro')}</T>
        <Button
          variant="secondary"
          label={t('privacy.deleteButton')}
          onPress={() => router.push('/privacy/delete')}
        />
      </View>
    </Screen>
  );
}
