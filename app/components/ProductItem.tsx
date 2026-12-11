import {Link} from 'react-router';
import {Image, Money} from '@shopify/hydrogen';
import type {
  ProductItemFragment,
  CollectionItemFragment,
  RecommendedProductFragment,
} from 'storefrontapi.generated';
import {useTranslation} from 'react-i18next';
import {useVariantUrl} from '~/lib/variants';
import {hasPreorderVariant} from '~/lib/preorder';

export function ProductItem({
  product,
  loading,
}: {
  product:
    | CollectionItemFragment
    | ProductItemFragment
    | RecommendedProductFragment;
  loading?: 'eager' | 'lazy';
}) {
  const variantUrl = useVariantUrl(product.handle);
  const image = product.featuredImage;
  const {t} = useTranslation();
  const isPreorder = hasPreorderVariant(
    product.variants.nodes,
    product.preorderDate?.value,
  );
  return (
    <Link
      className="product-item"
      key={product.id}
      prefetch="intent"
      to={variantUrl}
    >
      {image && (
        // 4:5 frame; no `aspectRatio` on Image so the CDN doesn't crop it
        <div className="product-item-image">
          <Image
            alt={image.altText || product.title}
            data={image}
            loading={loading}
            sizes="(min-width: 45em) 33vw, 50vw"
          />
          {isPreorder && (
            <span className="absolute top-2 left-2 bg-black text-white text-[10px] tracking-[0.2em] uppercase font-medium px-2 py-1">
              {t('product.pre_order')}
            </span>
          )}
        </div>
      )}
      <h4 className="mt-3 text-center text-lg font-bold">{product.title}</h4>
      <small className="block text-center text-sm text-gray-600">
        <Money data={product.priceRange.minVariantPrice} />
      </small>
    </Link>
  );
}
