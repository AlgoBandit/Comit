import { suggestionSchema } from '@commit/core';
import { useLocalSearchParams } from 'expo-router';
import { CommitmentForm, type Draft } from '../../commitment-form';

const SOURCES: readonly string[] = ['ai_text', 'ai_image', 'share'];

/** A route parameter is outside input: checked before it fills the form. */
function parseDraft(raw?: string): Draft | undefined {
  try {
    const v = JSON.parse(raw ?? 'null') as { suggestion?: unknown; source?: unknown } | null;
    const s = suggestionSchema.safeParse(v?.suggestion);
    return s.success && SOURCES.includes(v?.source as string)
      ? { suggestion: s.data, source: v!.source as Draft['source'] }
      : undefined;
  } catch {
    return undefined;
  }
}

export default function NewCommitment() {
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  return <CommitmentForm draft={parseDraft(draft)} />;
}
