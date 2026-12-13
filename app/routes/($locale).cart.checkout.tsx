import {redirect} from 'react-router';
import type {Route} from './+types/($locale).cart.checkout';
import type {CartApiQueryFragment} from 'storefrontapi.generated';
import {localeToLanguage} from '~/i18n/config';
import {getLocaleFromRequest} from '~/lib/i18n';
import {getPreorderLineChanges} from '~/lib/preorder';

/** Checkout button entry: rewrites pre-order attributes in the URL's language,
 * then redirects to Shopify's checkout. */
export async function loader({request, context}: Route.LoaderArgs) {
  const {cart} = context;
  const {language, pathPrefix} = getLocaleFromRequest(request);
  const current = (await cart.get()) as CartApiQueryFragment | null;

  if (!current?.checkoutUrl) {
    return redirect(`${pathPrefix}/cart`);
  }

  const {updates, removals} = getPreorderLineChanges(
    current.lines.nodes,
    localeToLanguage(language),
  );

  if (removals.length) await cart.removeLines(removals);
  if (updates.length) await cart.updateLines(updates);

  return redirect(current.checkoutUrl);
}

export default function Component() {
  return null;
}
