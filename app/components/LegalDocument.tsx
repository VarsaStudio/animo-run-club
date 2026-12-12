import type {ReactElement} from 'react';
import {Link} from 'react-router';
import {Trans, useTranslation} from 'react-i18next';
import {useLocalePrefix} from '~/lib/i18n';

/**
 * Renders a long legal page (privacy policy, cookie policy) from the i18n
 * files, so its whole text is translated like the rest of the UI.
 *
 * The content lives under `<docKey>` in en.json / es.json:
 *   { title, last_updated, sections: [{title, content: Block[]}] }
 *
 * Strings may use these tags: <b>, <email>, <privacyLink>, <contactLink>.
 */
type CookieRow = {
  name: string;
  provider: string;
  purpose: string;
  duration: string;
};

type Block =
  | {p: string}
  | {ul: string[]}
  | {contact: string}
  | {table: CookieRow[]}
  | {sub: string; content: Block[]};

type LegalDoc = {
  title: string;
  last_updated: string;
  sections: {title: string; content: Block[]}[];
};

const CONTACT_EMAIL = 'info@animorunclub.com';

export function LegalDocument({docKey}: {docKey: 'privacy_policy' | 'cookie_policy'}) {
  const {t} = useTranslation();
  const localePrefix = useLocalePrefix();
  const doc = t(docKey, {returnObjects: true}) as LegalDoc;

  const components: Record<string, ReactElement> = {
    b: <strong />,
    email: <a href={`mailto:${CONTACT_EMAIL}`} className="underline" />,
    privacyLink: (
      <Link to={`${localePrefix}/privacy-policy`} className="underline" />
    ),
    contactLink: <Link to={`${localePrefix}/contact-us`} className="underline" />,
  };

  const text = (key: string) => (
    <Trans i18nKey={key} components={components} />
  );

  const renderBlocks = (blocks: Block[], base: string) =>
    blocks.map((block, i) => {
      const key = `${base}.${i}`;

      if ('p' in block) return <p key={key}>{text(`${key}.p`)}</p>;

      if ('ul' in block) {
        return (
          <ul key={key} className="list-disc list-inside space-y-1">
            {block.ul.map((_, j) => (
              <li key={j}>{text(`${key}.ul.${j}`)}</li>
            ))}
          </ul>
        );
      }

      if ('contact' in block) {
        return (
          <ul key={key} className="list-none space-y-1">
            <li>
              <strong>{t('legal.email_label')}:</strong>{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline">
                {CONTACT_EMAIL}
              </a>
            </li>
            <li>
              <strong>{block.contact}:</strong>{' '}
              <Link to={`${localePrefix}/contact-us`} className="underline">
                animorunclub.com/contact-us
              </Link>
            </li>
          </ul>
        );
      }

      if ('table' in block) return <CookieTable key={key} rows={block.table} />;

      return (
        <div key={key} className="pt-1">
          <p className="font-medium mb-2">{block.sub}</p>
          <div className="space-y-3">
            {renderBlocks(block.content, `${key}.content`)}
          </div>
        </div>
      );
    });

  return (
    <div className="px-8 sm:px-12 lg:px-16 py-12 max-w-3xl">
      <h1 className="text-2xl font-bold mb-2 tracking-wide">{doc.title}</h1>
      <p className="text-xs text-gray-500 mb-10">{doc.last_updated}</p>

      {doc.sections.map((section, i) => (
        <section key={i} className="mb-10">
          <h2 className="text-xs font-semibold tracking-wide mb-4">
            {section.title}
          </h2>
          <div className="text-sm text-gray-700 leading-relaxed space-y-3">
            {renderBlocks(section.content, `${docKey}.sections.${i}.content`)}
          </div>
        </section>
      ))}
    </div>
  );
}

function CookieTable({rows}: {rows: CookieRow[]}) {
  const {t} = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-gray-300">
            <th className="text-left py-2 pr-4 font-semibold tracking-wide w-32">
              {t('legal.table_name')}
            </th>
            <th className="text-left py-2 pr-4 font-semibold tracking-wide w-32">
              {t('legal.table_provider')}
            </th>
            <th className="text-left py-2 pr-4 font-semibold tracking-wide">
              {t('legal.table_purpose')}
            </th>
            <th className="text-left py-2 font-semibold tracking-wide w-24">
              {t('legal.table_duration')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-b border-gray-100">
              <td className="py-2 pr-4 font-mono text-gray-800 align-top">
                {row.name}
              </td>
              <td className="py-2 pr-4 text-gray-700 align-top">{row.provider}</td>
              <td className="py-2 pr-4 text-gray-600 align-top">{row.purpose}</td>
              <td className="py-2 text-gray-700 align-top whitespace-nowrap">
                {row.duration}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
