import type {Route} from './+types/cookie-policy._index';
import {LegalDocument} from '~/components/LegalDocument';
import {metaT} from '~/lib/i18n';

export const meta: Route.MetaFunction = ({location}) => {
  const t = metaT(location);
  return [{title: t('cookie_policy.page_title')}];
};

export default function CookiePolicyPage() {
  return <LegalDocument docKey="cookie_policy" />;
}
