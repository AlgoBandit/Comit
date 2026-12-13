import '../i18n';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ShareIntentProvider } from 'expo-share-intent';
import { useTranslation } from 'react-i18next';
import { useMe } from '../queries';
import { queryClient, restoreSession, useSession } from '../session';
import { colors } from '../theme';
import { Button, ErrorMessage, Loading, Screen } from '../ui';

const header = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.text,
  headerBackButtonDisplayMode: 'minimal', // otherwise iOS shows the group name "(tabs)"
} as const;

export default function RootLayout() {
  useEffect(() => {
    void restoreSession();
  }, []);
  return (
    <ShareIntentProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" />
        <RootNavigator />
      </QueryClientProvider>
    </ShareIntentProvider>
  );
}

function RootNavigator() {
  const { t } = useTranslation();
  const status = useSession((s) => s.status);
  const signedIn = status === 'signedIn';
  const me = useMe(signedIn);

  if (status === 'loading' || (signedIn && me.isPending)) return <Loading />;
  if (signedIn && me.isError) {
    // Usually offline at startup. The session is kept; the user can retry.
    return (
      <Screen scroll={false}>
        <ErrorMessage error={me.error} />
        <Button label={t('common.retry')} onPress={() => void me.refetch()} />
      </Screen>
    );
  }
  const onboarded = me.data?.onboardingCompleted === true;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="profile" options={{ ...header, title: t('profile.title') }} />
        <Stack.Screen name="commitment/new" options={{ ...header, title: t('form.newTitle') }} />
        <Stack.Screen name="capture" options={{ ...header, title: t('capture.title') }} />
        <Stack.Screen name="commitment/[id]/index" options={{ ...header, title: '' }} />
        <Stack.Screen
          name="commitment/[id]/edit"
          options={{ ...header, title: t('form.editTitle') }}
        />
        <Stack.Screen name="contact/new" options={{ ...header, title: t('people.newTitle') }} />
        <Stack.Screen name="contact/[id]" options={{ ...header, title: '' }} />
        <Stack.Screen name="invite" options={{ ...header, title: t('invite.screen') }} />
        <Stack.Screen name="inbox" options={{ ...header, title: t('inbox.title') }} />
        <Stack.Screen name="plans" options={{ ...header, title: t('plans.title') }} />
        <Stack.Screen name="support/index" options={{ ...header, title: t('support.title') }} />
        <Stack.Screen name="support/new" options={{ ...header, title: t('support.new') }} />
        <Stack.Screen name="support/[id]" options={{ ...header, title: t('support.ticket') }} />
        <Stack.Screen name="privacy/index" options={{ ...header, title: t('privacy.title') }} />
        <Stack.Screen
          name="privacy/delete"
          options={{ ...header, title: t('privacy.deleteTitle') }}
        />
      </Stack.Protected>
    </Stack>
  );
}
