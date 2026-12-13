import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { registerDevice } from './queries';
import { pushState, queryClient } from './session';

Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
});

/** The commitment a notification is about: our APNs/FCM payloads carry `commitmentId`. */
function commitmentOf(n: Notifications.Notification): string | undefined {
  const data = n.request.content.data as Record<string, unknown> | undefined;
  const trigger = n.request.trigger as { payload?: Record<string, unknown> } | null;
  const id = data?.commitmentId ?? trigger?.payload?.commitmentId;
  return typeof id === 'string' ? id : undefined;
}

/** Signed in: asks once for permission, sends the native APNs/FCM token, opens tapped notifications. */
export function usePush() {
  useEffect(() => {
    void (async () => {
      const { granted } = await Notifications.requestPermissionsAsync();
      if (!granted) return; // the inbox still works
      const token = await Notifications.getDevicePushTokenAsync();
      if (typeof token.data !== 'string') return;
      await registerDevice({
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        pushToken: token.data,
        appVersion: Constants.expoConfig?.version,
      });
      pushState.token = token.data;
    })().catch(() => undefined); // simulator without push support, or offline: try next launch
    const open = (n: Notifications.Notification) => {
      void queryClient.invalidateQueries({ queryKey: ['inbox'] });
      const id = commitmentOf(n);
      if (id) router.push(`/commitment/${id}`);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last.notification);
    const tapped = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification),
    );
    const received = Notifications.addNotificationReceivedListener(
      () => void queryClient.invalidateQueries({ queryKey: ['inbox'] }),
    );
    return () => {
      tapped.remove();
      received.remove();
    };
  }, []);
}
