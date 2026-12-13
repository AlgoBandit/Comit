import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';

/** Public RevenueCat SDK keys (safe in the app). Unset: purchases are off in this build, nothing is faked. */
const KEY =
  Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;

export const purchasesAvailable = !!KEY;
let configuredFor: string | undefined;

/** The RevenueCat user is always our user id, so the server can find the purchase. */
export async function ensurePurchases(userId: string): Promise<boolean> {
  if (!KEY) return false;
  if (!configuredFor) Purchases.configure({ apiKey: KEY, appUserID: userId });
  else if (configuredFor !== userId) await Purchases.logIn(userId);
  configuredFor = userId;
  return true;
}

export async function resetPurchases() {
  if (!configuredFor) return;
  configuredFor = undefined;
  await Purchases.logOut().catch(() => undefined); // already anonymous is fine
}
