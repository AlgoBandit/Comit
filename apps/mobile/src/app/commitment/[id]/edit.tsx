import { useLocalSearchParams } from 'expo-router';
import { CommitmentForm } from '../../../commitment-form';
import { useCommitment } from '../../../queries';
import { ErrorMessage, Loading, Screen } from '../../../ui';

export default function EditCommitment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useCommitment(id);
  if (c.isPending) return <Loading />;
  if (c.isError)
    return (
      <Screen>
        <ErrorMessage error={c.error} />
      </Screen>
    );
  return <CommitmentForm initial={c.data} />;
}
