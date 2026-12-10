import {Await, useLoaderData, Link} from 'react-router';
import type {Route} from './+types/_index';
import {Suspense, useState} from 'react';
import {Image} from '@shopify/hydrogen';
import {useTranslation} from 'react-i18next';
import {metaT} from '~/lib/i18n';
import type {
  FeaturedCollectionFragment,
  RecommendedProductsQuery,
} from 'storefrontapi.generated';
import {ProductItem} from '~/components/ProductItem';
import {MockShopNotice} from '~/components/MockShopNotice';
import {
  DropAnnouncementPopup,
  getDropPopupState,
} from '~/components/DropAnnouncementPopup';

export const meta: Route.MetaFunction = ({location}) => {
  const t = metaT(location);
  return [
    {title: t('meta.home_title')},
    {name: 'description', content: t('meta.home_description')},
    {property: 'og:title', content: t('meta.home_og_title')},
    {property: 'og:description', content: t('meta.home_description')},
    {property: 'og:image', content: 'https://cdn.shopify.com/s/files/1/0670/7930/7470/files/2.png?v=1780311878'},
    {property: 'og:type', content: 'website'},
    {name: 'twitter:card', content: 'summary_large_image'},
    {name: 'twitter:title', content: t('meta.home_og_title')},
    {name: 'twitter:description', content: t('meta.home_description')},
    {name: 'twitter:image', content: 'https://cdn.shopify.com/s/files/1/0670/7930/7470/files/2.png?v=1780311878'},
  ];
};

export async function loader(args: Route.LoaderArgs) {
  // Start fetching non-critical data without blocking time to first byte
  const deferredData = loadDeferredData(args);

  // Await the critical data required to render initial state of the page
  const criticalData = await loadCriticalData(args);

  const popupState = getDropPopupState(args.request);

  return {...deferredData, ...criticalData, ...popupState};
}

/**
 * Load data necessary for rendering content above the fold. This is the critical data
 * needed to render the page. If it's unavailable, the whole page should 400 or 500 error.
 */
async function loadCriticalData({context}: Route.LoaderArgs) {
  const [{collections}] = await Promise.all([
    context.storefront.query(FEATURED_COLLECTION_QUERY),
    // Add other queries here, so that they are loaded in parallel
  ]);

  return {
    isShopLinked: Boolean(context.env.PUBLIC_STORE_DOMAIN),
    featuredCollection: collections.nodes[0],
  };
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 */
function loadDeferredData({context}: Route.LoaderArgs) {
  const recommendedProducts = context.storefront
    .query(RECOMMENDED_PRODUCTS_QUERY)
    .catch((error: Error) => {
      // Log query errors, but don't throw them so the page can still render
      console.error(error);
      return null;
    });

  return {
    recommendedProducts,
  };
}

export default function Homepage() {
  const data = useLoaderData<typeof loader>();
  const [popupOpen, setPopupOpen] = useState(data.showDropPopup);

  return (
    <div className="home">
      {data.isShopLinked ? null : <MockShopNotice />}
      <HeroSection />
      {/* <FeaturedCollection collection={data.featuredCollection} /> */}
      <RecommendedProducts products={data.recommendedProducts} />
      <DropAnnouncementPopup
        open={popupOpen}
        onClose={() => setPopupOpen(false)}
      />
    </div>
  );
}

const VIDEO_ID = '98152a68a970f7a76d6a2579baae14dc';

function HeroSection() {
  const {t} = useTranslation();
  return (
    <section className="hero" aria-hidden="true">
      <iframe
        src={`https://customer-b6g02vkp783khfb7.cloudflarestream.com/${VIDEO_ID}/iframe?autoplay=true&loop=true&muted=true&controls=false`}
        allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
        title={t('home.background_video')}
      />
      {/* Safari ignores pointer-events:none on cross-origin iframes. This
          transparent overlay sits in front of the iframe so Safari never
          hits the iframe's browsing context, while scroll events bubble up
          through the DOM to the body so the page still scrolls normally. */}
      <div className="hero-overlay" />
    </section>
  );
}

function FeaturedCollection({
  collection,
}: {
  collection: FeaturedCollectionFragment;
}) {
  if (!collection) return null;
  const image = collection?.image;
  return (
    <Link
      className="featured-collection"
      to={`/collections/${collection.handle}`}
    >
      {image && (
        <div className="featured-collection-image">
          <Image
            data={image}
            sizes="100vw"
            alt={image.altText || collection.title}
          />
        </div>
      )}
      <h1>{collection.title}</h1>
    </Link>
  );
}

function RecommendedProducts({
  products,
}: {
  products: Promise<RecommendedProductsQuery | null>;
}) {
  const {t} = useTranslation();
  return (
    <section
      className="recommended-products"
      aria-labelledby="recommended-products"
    >
      <h2 id="recommended-products">{t('home.recommended_products')}</h2>
      <Suspense fallback={<div>{t('common.loading')}</div>}>
        <Await resolve={products}>
          {(response) => (
            <div className="recommended-products-grid">
              {response
                ? response.products.nodes.map((product) => (
                    <ProductItem key={product.id} product={product} />
                  ))
                : null}
            </div>
          )}
        </Await>
      </Suspense>
      <br />
    </section>
  );
}

const FEATURED_COLLECTION_QUERY = `#graphql
  fragment FeaturedCollection on Collection {
    id
    title
    image {
      id
      url
      altText
      width
      height
    }
    handle
  }
  query FeaturedCollection($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
    collections(first: 1, sortKey: UPDATED_AT, reverse: true) {
      nodes {
        ...FeaturedCollection
      }
    }
  }
` as const;

const RECOMMENDED_PRODUCTS_QUERY = `#graphql
  fragment RecommendedProduct on Product {
    id
    title
    handle
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
    }
    featuredImage {
      id
      url
      altText
      width
      height
    }
    variants(first: 25) {
      nodes {
        availableForSale
        currentlyNotInStock
      }
    }
    preorderDate: metafield(namespace: "custom", key: "preorder_date") {
      value
    }
  }
  query RecommendedProducts ($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
    products(first: 6, sortKey: UPDATED_AT, reverse: true) {
      nodes {
        ...RecommendedProduct
      }
    }
  }
` as const;
