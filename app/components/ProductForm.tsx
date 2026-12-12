import {type MappedProductOptions} from '@shopify/hydrogen';
import type {ProductFragment} from 'storefrontapi.generated';
import {ProductAddToCart} from '~/components/ProductAddToCart';
import {ProductOptions} from '~/components/ProductOptions';

/** Option pickers plus the add-to-cart button. */
export function ProductForm({
  productOptions,
  selectedVariant,
  preorderDate,
}: {
  productOptions: MappedProductOptions[];
  selectedVariant: ProductFragment['selectedOrFirstAvailableVariant'];
  preorderDate?: string | null;
}) {
  return (
    <div>
      <ProductOptions productOptions={productOptions} />
      <ProductAddToCart
        selectedVariant={selectedVariant}
        preorderDate={preorderDate}
      />
    </div>
  );
}
