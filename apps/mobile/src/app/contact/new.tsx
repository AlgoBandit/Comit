import { router } from 'expo-router';
import { ContactForm } from '../../contact-form';
import { Screen } from '../../ui';

export default function NewContact() {
  return (
    <Screen>
      <ContactForm onDone={(c) => router.replace(`/contact/${c.id}`)} />
    </Screen>
  );
}
