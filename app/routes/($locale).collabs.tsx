import {Link} from 'react-router';
import {useTranslation} from 'react-i18next';
import {useLocalePrefix} from '~/lib/i18n';
import type {Route} from './+types/collabs';

export const meta: Route.MetaFunction = () => {
  return [
    {title: 'Collabs | Animo Run Club'},
    {
      name: 'description',
      content:
        'Special sessions, recovery events and exclusive drops born from the collaborations of Ánimo Run Club with creators, local businesses and brands.',
    },
  ];
};

const CDN_URL =
  'https://varsa-studio-content.nyc3.cdn.digitaloceanspaces.com/animo';

// Partner logos served from the CDN. Update `logo` with the real file names.
const PARTNERS = [
  {key: '11937', name: '11937 Fitness', logo: `${CDN_URL}/11937_fitness.png`},
  {key: 'whalestale', name: 'Whalestale', logo: `${CDN_URL}/whalestale.png`},
  {
    key: 'redhorse',
    name: 'Red Horse Market',
    logo: `${CDN_URL}/red_horse_market.png`,
  },
  {
    key: 'nycm',
    name: 'TCS New York City Marathon',
    logo: `${CDN_URL}/nyc_marathon.png`,
  },
] as const;

export default function CollabsPage() {
  const {t} = useTranslation();
  const localePrefix = useLocalePrefix();

  return (
    <div className="collabs-page">
      <section className="collabs-hero">
        <div className="collabs-hero-text">
          <h1 className="collabs-title">{t('collabs.title')}</h1>
          <p className="collabs-intro">
            {t('collabs.intro')}{' '}
            <strong className="collabs-club">{t('collabs.club_name')}</strong>
          </p>
          <Link
            className="collabs-cta"
            prefetch="intent"
            to={`${localePrefix}/collabs`}
          >
            {t('collabs.cta')}
          </Link>
        </div>

        <div className="collabs-logos-wrap">
          <ul
            className="collabs-logos"
            aria-label={t('collabs.partners_label')}
          >
            {PARTNERS.map((p, i) => (
              <li
                key={p.key}
                className={`collabs-logo collabs-logo-${i + 1}`}
                style={{'--i': i} as React.CSSProperties}
              >
                <img src={p.logo} alt={p.name} loading="lazy" />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
