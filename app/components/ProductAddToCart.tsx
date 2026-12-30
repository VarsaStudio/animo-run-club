import {useTranslation} from 'react-i18next';
import type {ProductFragment} from 'storefrontapi.generated';
import {AddToCartButton} from '~/components/AddToCartButton';
import {useAside} from '~/components/Aside';
import {isPreorderVariant, usePreorderAttribute} from '~/lib/preorder';
import {getLowStockCount} from '~/lib/stock';

export function ProductAddToCart({
  selectedVariant,
  preorderDate,
  className = '',
}: {
  selectedVariant: ProductFragment['selectedOrFirstAvailableVariant'];
  preorderDate?: string | null;
  className?: string;
}) {
  const {t} = useTranslation();
  const {open} = useAside();
  const isPreorder = isPreorderVariant(selectedVariant, preorderDate);
  // In the page's language; its value is also the pickup text shown below
  const preorderAttribute = usePreorderAttribute(preorderDate);
  const lowStockCount = getLowStockCount(selectedVariant);

  return (
    <>
      {lowStockCount !== null && (
        <div className="text-sm font-medium text-red-600 mb-3">
          {t(isPreorder ? 'product.low_stock_preorder' : 'product.low_stock', {
            count: lowStockCount,
          })}
        </div>
      )}
      <AddToCartButton
        className={`w-full py-4 bg-black text-white text-xs tracking-[0.2em] uppercase font-medium hover:bg-black/80 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
        disabled={!selectedVariant || !selectedVariant.availableForSale}
        onClick={() => {
          open('cart');
        }}
        lines={
          selectedVariant
            ? [
                {
                  merchandiseId: selectedVariant.id,
                  quantity: 1,
                  selectedVariant,
                  ...(isPreorder && {attributes: [preorderAttribute]}),
                },
              ]
            : []
        }
      >
        {!selectedVariant?.availableForSale
          ? t('product.sold_out')
          : isPreorder
            ? t('product.pre_order')
            : t('product.add_to_bag')}
      </AddToCartButton>
      {isPreorder && (
        <div className="text-xs text-black/40 mt-2">
          {preorderAttribute.value}
        </div>
      )}
    </>
  );
}
