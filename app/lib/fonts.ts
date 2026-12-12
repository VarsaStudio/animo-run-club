import aileron400 from '~/assets/fonts/aileron-400.woff2?url';
import aileron700 from '~/assets/fonts/aileron-700.woff2?url';

/** The brand font, used for the logo and all text on the site. */
export const FONT = 'Aileron, Arial, sans-serif';

const AILERON_FILES = [
  [400, aileron400],
  [700, aileron700],
] as const;

/** Preloaded so text and the logo don't wait on the stylesheet to find them. */
export const fontPreloadLinks = AILERON_FILES.map(([, href]) => ({
  rel: 'preload',
  as: 'font',
  type: 'font/woff2',
  crossOrigin: 'anonymous',
  href,
}));

/**
 * The @font-face rules, built here because the file URLs only exist once Vite
 * hashes them. Render as HTML: React escapes the quotes in style text on the
 * server.
 */
export const fontFaceCss = AILERON_FILES.map(
  ([weight, url]) =>
    `@font-face{font-family:"Aileron";font-weight:${weight};font-display:block;src:url(${url}) format("woff2");}`,
).join('');
