import type {Route} from './+types/privacy-policy._index';
import {LegalDocument} from '~/components/LegalDocument';
import {metaT} from '~/lib/i18n';

export const meta: Route.MetaFunction = ({location}) => {
  const t = metaT(location);
  return [{title: t('privacy_policy.page_title')}];
};

export default function PrivacyPolicyPage() {
  return <LegalDocument docKey="privacy_policy" />;
}
