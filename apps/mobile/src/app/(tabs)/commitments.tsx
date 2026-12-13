import { useTranslation } from 'react-i18next';
import { NotYet } from '../../not-yet';

export default function Screen() {
  const { t } = useTranslation();
  return <NotYet title={t('tabs.commitments')} />;
}
