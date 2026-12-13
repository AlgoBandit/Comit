import { type Suggestion } from '@commit/core';
import { randomUUID } from 'expo-crypto';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useShareIntentContext } from 'expo-share-intent';
import { extractTextFromImage, isSupported } from 'expo-text-extractor';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { formatMoney } from '../format';
import { useAiUsage, useCapture, useCaptureJob } from '../queries';
import { colors, radius, space } from '../theme';
import { Button, ErrorMessage, Field, Notice, Screen, T } from '../ui';

type Source = 'ai_text' | 'ai_image' | 'share';

/** Paste, share or scan text; the server suggests commitments; the user reviews each one before saving. */
export default function Capture() {
  const { t } = useTranslation();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const share = useShareIntentContext();
  const usage = useAiUsage();
  const capture = useCapture();
  const [text, setText] = useState('');
  const [source, setSource] = useState<Source>('ai_text');
  const [key, setKey] = useState(() => randomUUID());
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const job = useCaptureJob(capture.data?.id);

  // Text read on the phone; images never leave it (on-device OCR).
  async function readImage(uri: string) {
    setScanning(true);
    setProblem(null);
    try {
      const lines = await extractTextFromImage(uri);
      if (!lines.length) setProblem(t('capture.noText'));
      else {
        setText(lines.join('\n'));
        setSource('ai_image');
      }
    } catch {
      setProblem(t('capture.ocrFailed'));
    } finally {
      setScanning(false);
    }
  }

  useEffect(() => {
    if (!shared || !share.hasShareIntent) return;
    const { text: sharedText, files } = share.shareIntent;
    const image = files?.find((f) => f.mimeType.startsWith('image/'));
    if (sharedText) {
      setText(sharedText);
      setSource('share');
    } else if (image) void readImage(image.path);
    share.resetShareIntent();
  }, [shared, share.hasShareIntent]); // runs once per incoming share

  async function pickImage() {
    const res = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    const uri = res.assets?.[0]?.uri;
    if (!res.canceled && uri) await readImage(uri);
  }

  function submit() {
    if (text.trim().length < 3) return setProblem(t('capture.tooShort'));
    setProblem(null);
    capture.mutate({ body: { text: text.trim(), source }, key });
  }

  function again() {
    capture.reset();
    setText('');
    setSource('ai_text');
    setKey(randomUUID()); // a new request, not a retry
  }

  const result = job.data;
  const busy =
    capture.isPending ||
    (!!capture.data && !result) ||
    result?.status === 'queued' ||
    result?.status === 'running';

  if (result?.status === 'succeeded' || result?.status === 'failed') {
    return (
      <Screen>
        {result.status === 'failed' ? (
          <View accessibilityRole="alert">
            <T style={{ color: colors.error }}>
              {t(`errors.${result.errorCode}`, { defaultValue: t('errors.unknown') })}
            </T>
          </View>
        ) : result.suggestions.length === 0 ? (
          <Notice>{t('capture.none')}</Notice>
        ) : (
          <T muted>{t('capture.review')}</T>
        )}
        {result.suggestions.map((s, i) => (
          <SuggestionCard key={i} s={s} source={result.source} />
        ))}
        {result.rejected > 0 ? (
          <T variant="caption" muted>
            {t('capture.rejected', { count: result.rejected })}
          </T>
        ) : null}
        <Button variant="secondary" label={t('capture.again')} onPress={again} />
      </Screen>
    );
  }

  return (
    <Screen>
      <T muted>{t('capture.intro')}</T>
      {usage.data && !usage.data.available ? <Notice>{t('errors.AI_UNAVAILABLE')}</Notice> : null}
      <Field
        label={t('capture.text')}
        value={text}
        onChangeText={(v) => {
          setText(v);
          if (source === 'share' && !v) setSource('ai_text');
        }}
        multiline
        maxLength={8000}
        style={{ minHeight: 160 }}
        placeholder={t('capture.hint')}
      />
      {isSupported ? (
        <Button
          variant="secondary"
          label={t('capture.scan')}
          onPress={() => void pickImage()}
          loading={scanning}
        />
      ) : null}
      {problem ? <T style={{ color: colors.error }}>{problem}</T> : null}
      <ErrorMessage error={capture.error ?? job.error} />
      {busy ? (
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accentSoft} />
          <T muted>{t('capture.working')}</T>
        </View>
      ) : (
        <Button label={t('capture.find')} onPress={submit} />
      )}
      {usage.data ? (
        <T variant="caption" muted>
          {t('capture.usage', { used: usage.data.used, limit: usage.data.limit })}
        </T>
      ) : null}
    </Screen>
  );
}

function SuggestionCard({ s, source }: { s: Suggestion; source: Source }) {
  const { t } = useTranslation();
  const lines = [
    t(`capture.direction.${s.direction}`, { name: s.personName ?? '' }),
    s.deadlineDate ? `${s.deadlineDate}${s.deadlineTime ? ` ${s.deadlineTime}` : ''}` : null,
    s.amount ? formatMoney(s.amount.minor, s.amount.currency) : null,
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('capture.reviewHint')}
      onPress={() =>
        router.push({
          pathname: '/commitment/new',
          params: { draft: JSON.stringify({ suggestion: s, source }) },
        })
      }
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        padding: space.md,
        gap: space.xs,
      }}
    >
      <T variant="label">{s.title}</T>
      <T muted>{lines.join(' · ')}</T>
      <T variant="caption" muted>
        “{s.quote}”
      </T>
      <T variant="caption" style={{ color: colors.accentSoft }}>
        {t('capture.reviewAndSave')}
      </T>
    </Pressable>
  );
}
