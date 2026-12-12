import {data, Form, useActionData, useNavigation} from 'react-router';
import {useTranslation} from 'react-i18next';
import type {Route} from './+types/newsletter.subscribe';
import {
  subscribeToNewsletter,
  type NewsletterError,
} from '~/lib/newsletter.server';

type ActionResponse =
  | {success: true; error?: never}
  | {success?: never; error: NewsletterError};

export async function action({request, context}: Route.ActionArgs) {
  const formData = await request.formData();
  const result = await subscribeToNewsletter(
    context.storefront,
    formData.get('email'),
  );

  if (result.success) return data<ActionResponse>({success: true});
  return data<ActionResponse>({error: result.error}, {status: result.status});
}

export default function NewsletterSubscribePage() {
  const {t} = useTranslation();
  const actionData = useActionData<ActionResponse>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';

  return (
    <div className="px-8 sm:px-12 lg:px-16 py-12 max-w-lg">
      <h1 className="text-2xl font-bold mb-4">{t('newsletter.title')}</h1>
      <p className="text-sm text-gray-600 mb-8">{t('newsletter.intro')}</p>

      {actionData?.success ? (
        <p className="text-sm font-medium">{t('newsletter.thanks')}</p>
      ) : (
        <Form method="post">
          <div className="flex items-center border-b border-black pb-1">
            <input
              type="email"
              name="email"
              required
              pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
              title={t('common.invalid_email_title')}
              placeholder={t('common.email_placeholder')}
              className="flex-1 bg-transparent text-sm outline-none focus:outline-none focus:ring-0 placeholder:text-gray-500"
            />
            <button
              type="submit"
              disabled={isSubmitting}
              aria-label={t('common.subscribe')}
              className="ml-2 disabled:opacity-50"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                className="text-black"
              >
                <path
                  d="M4 10h12M12 6l4 4-4 4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
            </button>
          </div>

          {actionData?.error && (
            <p className="text-sm text-red-600 mt-3">
              {t(`newsletter.errors.${actionData.error}`)}
            </p>
          )}
        </Form>
      )}
    </div>
  );
}
