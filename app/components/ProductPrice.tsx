import {Money} from '@shopify/hydrogen';
import {useTranslation} from 'react-i18next';
import type {MoneyV2} from '@shopify/hydrogen/storefront-api-types';

export function ProductPrice({
  price,
  compareAtPrice,
  className = '',
}: {
  price?: MoneyV2;
  compareAtPrice?: MoneyV2 | null;
  className?: string;
}) {
  const {t} = useTranslation();
  return (
    <div aria-label={t('common.price')} className={className} role="group">
      {compareAtPrice ? (
        <div className="flex items-baseline gap-2">
          {price ? <Money data={price} /> : null}
          <s className="text-black/40 text-[0.7em]">
            <Money data={compareAtPrice} />
          </s>
        </div>
      ) : price ? (
        <Money data={price} />
      ) : (
        <span>&nbsp;</span>
      )}
    </div>
  );
}
