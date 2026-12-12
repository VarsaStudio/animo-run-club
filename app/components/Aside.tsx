import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import {useId} from 'react';
import {useTranslation} from 'react-i18next';

type AsideType = 'search' | 'cart' | 'mobile' | 'closed';
type AsideContextValue = {
  type: AsideType;
  open: (mode: AsideType) => void;
  close: () => void;
};

/**
 * A side bar component with Overlay
 * @example
 * ```jsx
 * <Aside type="search" heading="SEARCH">
 *  <input type="search" />
 *  ...
 * </Aside>
 * ```
 */
export function Aside({
  children,
  heading,
  type,
  side = 'right',
  customHeader,
}: {
  children?: React.ReactNode;
  type: AsideType;
  heading: React.ReactNode;
  side?: 'left' | 'right';
  customHeader?: React.ReactNode;
}) {
  const {type: activeType, close} = useAside();
  const {t} = useTranslation();
  const expanded = type === activeType;
  const id = useId();
  useEffect(() => {
    const abortController = new AbortController();

    if (expanded) {
      document.addEventListener(
        'keydown',
        function handler(event: KeyboardEvent) {
          if (event.key === 'Escape') {
            close();
          }
        },
        {signal: abortController.signal},
      );
    }
    return () => abortController.abort();
  }, [close, expanded]);

  return (
    <div
      aria-modal
      className={`overlay${expanded ? ' expanded' : ''}${side === 'left' ? ' overlay--left' : ''}`}
      role="dialog"
      aria-labelledby={customHeader !== undefined ? undefined : id}
      aria-label={customHeader !== undefined ? t('common.navigation_menu') : undefined}
    >
      <button className="close-outside" onClick={close} />
      <aside className={side === 'left' ? 'aside--left' : undefined}>
        <header>
          {customHeader !== undefined ? (
            customHeader
          ) : (
            <>
              <h3 id={id}>{heading}</h3>
              <button className="close reset" onClick={close} aria-label={t('common.close')}>
                &times;
              </button>
            </>
          )}
        </header>
        <main>{children}</main>
      </aside>
    </div>
  );
}

const AsideContext = createContext<AsideContextValue | null>(null);

Aside.Provider = function AsideProvider({children}: {children: ReactNode}) {
  const [type, setType] = useState<AsideType>('closed');

  return (
    <AsideContext.Provider
      value={{
        type,
        open: setType,
        close: () => setType('closed'),
      }}
    >
      {children}
    </AsideContext.Provider>
  );
};

export function useAside() {
  const aside = useContext(AsideContext);
  if (!aside) {
    throw new Error('useAside must be used within an AsideProvider');
  }
  return aside;
}
