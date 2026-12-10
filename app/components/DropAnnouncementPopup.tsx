import {useCallback, useEffect, useRef, useState} from 'react';
import {useFetcher} from 'react-router';
import {useTranslation} from 'react-i18next';

const COOKIE_NAME = 'popup_drop_seen';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 365 days

/**
 * Call this from any route loader to check whether the popup
 * has already been dismissed. Returns `{ showDropPopup: boolean }`.
 */
export function getDropPopupState(request: Request) {
  const cookie = request.headers.get('Cookie') ?? '';
  const seen = cookie
    .split(';')
    .some((c) => c.trim().startsWith(`${COOKIE_NAME}=1`));
  return {showDropPopup: !seen};
}

function setSeenCookie() {
  document.cookie = `${COOKIE_NAME}=1; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}

export function DropAnnouncementPopup({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {t} = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const newsletter = useFetcher<{success?: boolean; error?: string}>();
  const subscribed = newsletter.data?.success;
  const [emailValid, setEmailValid] = useState(false);

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const dismiss = useCallback(() => {
    setSeenCookie();
    onClose();
  }, [onClose]);

  // Focus trap + ESC key
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement;
    dialogRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        dismiss();
        return;
      }

      if (e.key !== 'Tab') return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable || focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, dismiss]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={dismiss}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60" />

      {/* Modal */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drop-popup-heading"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-[90vw] max-w-md max-h-[95dvh] overflow-hidden bg-neutral-200 outline-none"
      >
        <img
          src="https://cdn.shopify.com/s/files/1/0670/7930/7470/files/ANIMO_HYDRANGEA_ALCHEMY_SS26_COLLECTION_9.png?v=1780199047"
          alt={t('drop_popup.image_alt')}
          className="aspect-video sm:aspect-4/3 w-full object-cover -mt-1"
        />

        {/* Content */}
        <div className="px-6 sm:px-8 py-8 text-center">
          <h2
            id="drop-popup-heading"
            className="text-xl font-bold tracking-wide uppercase mb-2"
          >
            {t('drop_popup.title')}
          </h2>
          <p className="text-sm text-gray-600 mb-6 sm:pb-5">
            {/* Edit drop_popup.text in app/i18n when the date / product name is confirmed */}
            {t('drop_popup.text')}
          </p>

          {subscribed ? (
            <p className="text-sm font-medium">{t('drop_popup.thanks')}</p>
          ) : (
            <newsletter.Form
              method="post"
              action="/newsletter/subscribe"
              onSubmit={() => setSeenCookie()}
            >
              {/* Phones: the field gets the full width (its placeholder won't fit
                  beside the button) with a full-width button below. sm and up:
                  the button sits inline at the end of the underline. */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-2 sm:border-b sm:border-black sm:pb-1">
                <div className="flex-1 min-w-0 border-b border-black pb-1 sm:border-b-0 sm:pb-0">
                  <input
                    type="email"
                    name="email"
                    required
                    pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
                    title={t('common.invalid_email_title')}
                    placeholder={t('common.email_placeholder')}
                    onChange={(e) => setEmailValid(EMAIL_PATTERN.test(e.target.value))}
                    className="drop-popup-email-input w-full bg-transparent text-sm placeholder:text-gray-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={newsletter.state === 'submitting'}
                  className={`w-full sm:w-auto shrink-0 whitespace-nowrap border text-xs font-semibold tracking-widest uppercase px-4 py-3 sm:py-2 transition-colors disabled:opacity-50 ${
                    emailValid
                      ? 'bg-black text-white border-black'
                      : 'bg-transparent text-gray-400 border-gray-300'
                  }`}
                >
                  {t('drop_popup.notify_me')}
                </button>
              </div>
              {newsletter.data?.error && (
                <p className="text-sm text-red-600 mt-2">
                  {t(`newsletter.errors.${newsletter.data.error}`)}
                </p>
              )}
            </newsletter.Form>
          )}
        </div>

        {/* Dismiss button */}
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('common.close')}
          className="absolute top-3 right-3 p-1 text-neutral-600 hover:text-black transition-colors"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>
    </div>
  );
}
