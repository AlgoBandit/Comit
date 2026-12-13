import { getShareExtensionKey } from 'expo-share-intent';
import { usePendingInvite } from '../session';

/** Content shared from another app opens the capture screen. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) return '/capture?shared=1';
    // Kept, so the invitation still opens if the user must sign in first.
    const invite = /^\/?invite\?token=([A-Za-z0-9_-]{43})/.exec(path.replace(/^commit:\/\//, ''));
    if (invite) usePendingInvite.setState({ token: invite[1] });
    return path;
  } catch {
    return '/';
  }
}
