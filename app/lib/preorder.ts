import type {TFunction} from 'i18next';
import {useTranslation} from 'react-i18next';
import i18n, {supportedLanguages} from '~/i18n/config';

type VariantStock = {
  availableForSale: boolean;
};

/** Whether the product's `custom.preorder_date` metafield has a value. */
export function hasPreorderDate(dateValue?: string | null): boolean {
  return Boolean(dateValue?.trim());
}

/**
 * A variant is on pre-order when it can be bought and its product has a
 * `custom.preorder_date`. Pre-orders are limited with the normal inventory:
 * with "Sell when out of stock" off, the variant sells out at 0.
 */
export function isPreorderVariant(
  variant: VariantStock | null | undefined,
  dateValue?: string | null,
): boolean {
  return Boolean(variant?.availableForSale && hasPreorderDate(dateValue));
}

/** Whether any of a product's variants is on pre-order (catalog badge). */
export function hasPreorderVariant(
  variants: VariantStock[],
  dateValue?: string | null,
): boolean {
  return variants.some((variant) => isPreorderVariant(variant, dateValue));
}

/**
 * Formats the `custom.preorder_date` metafield ("2026-12-24") as a month and
 * day in the given language ("December 24", "24 de diciembre"). Read in UTC
 * so the day doesn't shift with the visitor's or server's time zone.
 * Returns null when the value is missing or isn't a date.
 */
export function formatPreorderDate(
  value: string | null | undefined,
  language: string,
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(language, {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** "Ready for pickup from {date}", or "Ready for pickup soon" without a date. */
export function getPreorderText(
  t: TFunction,
  language: string,
  dateValue?: string | null,
): string {
  const date = formatPreorderDate(dateValue, language);
  return date
    ? t('product.ready_for_pickup_from', {date})
    : t('product.ready_for_pickup_soon');
}

/** The pre-order pickup text in the current UI language. */
export function usePreorderText(dateValue?: string | null): string {
  const {t, i18n: current} = useTranslation();
  return getPreorderText(t, current.language, dateValue);
}

type CartAttribute = {key: string; value: string};

export function getPreorderAttribute(
  language: string,
  dateValue?: string | null,
): CartAttribute {
  const t = i18n.getFixedT(language);
  return {
    key: t('product.pre_order_attribute'),
    value: getPreorderText(t, language, dateValue),
  };
}

/** The pre-order cart attribute in the current UI language. */
export function usePreorderAttribute(dateValue?: string | null): CartAttribute {
  const {i18n: current} = useTranslation();
  return getPreorderAttribute(current.language, dateValue);
}

export function isPreorderAttributeKey(key: string): boolean {
  return supportedLanguages.some(
    (language) => i18n.getFixedT(language)('product.pre_order_attribute') === key,
  );
}

type PreorderCartLine = {
  id: string;
  quantity: number;
  attributes: {key: string; value?: string | null}[];
  merchandise: {
    id: string;
    product: {preorderDate?: {value: string} | null};
  };
};

/** Rewrites pre-order attributes in `language` with the current preorder_date,
 * merging lines of the same variant that end up identical. */
export function getPreorderLineChanges(
  lines: PreorderCartLine[],
  language: string,
) {
  const kept = new Map<
    string,
    {id: string; quantity: number; attributes: CartAttribute[]; changed: boolean}
  >();
  const removals: string[] = [];

  for (const line of lines) {
    if (!line.attributes.some(({key}) => isPreorderAttributeKey(key))) continue;
    const current = line.attributes.map(({key, value}) => ({
      key,
      value: value ?? '',
    }));
    const attributes = [
      ...current.filter(({key}) => !isPreorderAttributeKey(key)),
      getPreorderAttribute(language, line.merchandise.product.preorderDate?.value),
    ];
    const signature = JSON.stringify([line.merchandise.id, attributes]);
    const match = kept.get(signature);
    if (match) {
      match.quantity += line.quantity;
      match.changed = true;
      removals.push(line.id);
      continue;
    }
    kept.set(signature, {
      id: line.id,
      quantity: line.quantity,
      attributes,
      changed: JSON.stringify(current) !== JSON.stringify(attributes),
    });
  }

  const updates = [...kept.values()]
    .filter(({changed}) => changed)
    .map(({id, quantity, attributes}) => ({id, quantity, attributes}));

  return {updates, removals};
}
