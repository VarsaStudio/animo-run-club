import {useLocation} from 'react-router';
import {useTranslation} from 'react-i18next';
import type {I18nBase} from '@shopify/hydrogen';
import i18n from '~/i18n/config';

/**
 * Translates Shopify collection content on the frontend while the Storefront
 * API only serves English (see SHOPIFY_SUPPORTED_LANGUAGES). Looks up
 * `collection_names.<handle>.title|description` in the i18n files and falls
 * back to the text Shopify returned when there is no translation.
 */
export function useCollectionText() {
  const {t} = useTranslation();
  return {
    title: (collection: {handle: string; title: string}) =>
      t(`collection_names.${collection.handle}.title`, {
        defaultValue: collection.title,
      }),
    description: (collection: {handle: string; description?: string | null}) =>
      t(`collection_names.${collection.handle}.description`, {
        defaultValue: collection.description ?? '',
      }),
  };
}

export interface I18nLocale extends I18nBase {
  pathPrefix: string;
}

/**
 * Languages published in Shopify for this store, passed to the Storefront API
 * through `@inContext(language:)` so products, cart and checkout come back
 * translated. Frontend translations (i18next) are handled separately.
 */
const SHOPIFY_SUPPORTED_LANGUAGES = new Set(['EN', 'ES']);

export function getLocaleFromRequest(request: Request): I18nLocale {
  const url = new URL(request.url);
  const firstPathPart = url.pathname.split('/')[1]?.toUpperCase() ?? '';

  type I18nFromUrl = [I18nLocale['language'], I18nLocale['country']];

  let pathPrefix = '';
  let [language, country]: I18nFromUrl = ['EN', 'US'];

  if (/^[A-Z]{2}-[A-Z]{2}$/i.test(firstPathPart)) {
    pathPrefix = '/' + firstPathPart;
    const [urlLang, urlCountry] = firstPathPart.split('-') as I18nFromUrl;
    country = urlCountry;
    // Only pass the language to Shopify if the store supports it;
    // otherwise keep EN so the Storefront API doesn't 400.
    language = SHOPIFY_SUPPORTED_LANGUAGES.has(urlLang) ? urlLang : 'EN';
  }

  return {language, country, pathPrefix};
}

/**
 * Returns the current locale URL prefix (e.g. "/ES-US" or "").
 * Use this to build locale-aware links: `${prefix}/collections`
 */
export function useLocalePrefix(): string {
  const {pathname} = useLocation();
  const firstSegment = pathname.split('/')[1]?.toUpperCase() ?? '';
  const hasLocalePrefix = /^[A-Z]{2}-[A-Z]{2}$/.test(firstSegment);
  return hasLocalePrefix ? `/${firstSegment}` : '';
}

/**
 * The cart route in the current language ("/ES-US/cart" or "/cart"). Cart
 * forms post here so the cart action runs with the page's language, and the
 * cart (and its checkout) is created in that language.
 */
export function useCartRoute(): string {
  return `${useLocalePrefix()}/cart`;
}

/** Languages the UI is translated into; English is the unprefixed default. */
export const LANGUAGES = [
  {code: 'en', label: 'EN', prefix: ''},
  {code: 'es', label: 'ES', prefix: '/ES-US'},
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

/**
 * Cookie holding the language a visitor picked in a language switcher. It
 * beats their browser's language when choosing which version to show (see
 * i18n.server.ts).
 */
export const LANGUAGE_COOKIE = 'lang';
export const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLanguageCode(value: unknown): value is LanguageCode {
  return LANGUAGES.some((language) => language.code === value);
}

/** The UI language a path is shown in, from its locale prefix. */
export function languageFromPath(pathname: string): LanguageCode {
  const firstSegment = pathname.split('/')[1]?.toUpperCase() ?? '';
  const match = LANGUAGES.find(
    (language) => language.prefix && language.prefix.slice(1) === firstSegment,
  );
  return match?.code ?? 'en';
}

/**
 * A translator for route `meta` functions, which can't use hooks. It picks the
 * language from the URL being rendered, so titles match the page's language
 * even before i18next has switched on a client-side navigation.
 */
export function metaT(location: {pathname: string}) {
  return i18n.getFixedT(languageFromPath(location.pathname));
}

/** `pathname` in another language: its locale prefix swapped for that language's. */
export function localizePath(pathname: string, language: LanguageCode) {
  const [, firstSegment = '', ...rest] = pathname.split('/');
  const path = /^[A-Z]{2}-[A-Z]{2}$/i.test(firstSegment)
    ? '/' + rest.join('/')
    : pathname;
  const prefix = LANGUAGES.find(({code}) => code === language)?.prefix ?? '';
  if (!prefix) return path;
  return path === '/' ? prefix : prefix + path;
}

/** Remember a language picked in a switcher, so later visits open in it. */
export function rememberLanguage(language: LanguageCode) {
  document.cookie = `${LANGUAGE_COOKIE}=${language}; Max-Age=${LANGUAGE_COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}
