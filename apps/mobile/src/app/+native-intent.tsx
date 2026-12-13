import { getShareExtensionKey } from 'expo-share-intent';

/** Content shared from another app opens the capture screen. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    return path.includes(`dataUrl=${getShareExtensionKey()}`) ? '/capture?shared=1' : path;
  } catch {
    return '/';
  }
}
