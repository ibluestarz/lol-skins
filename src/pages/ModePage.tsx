import { Link } from 'react-router';
import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import { splashUrl, type ModeInfo } from '../home/modes.ts';
import './ModePage.css';

interface ModePageProps {
  mode: ModeInfo;
  stage: 'select' | 'edit';
}

/** Page d'attente des sélecteurs (T09) et de l'éditeur (T08) : la route existe, le contenu arrive. */
export function ModePage({ mode, stage }: ModePageProps) {
  useDocumentTitle(mode.title);
  const what = stage === 'select' ? 'The selector for this tier list' : 'The editor for this tier list';

  return (
    <section className="mode-page" aria-labelledby="mode-title">
      <div className="mode-page__art reveal" aria-hidden="true">
        <img src={splashUrl(mode)} alt="" width={1215} height={717} decoding="async" style={{ objectPosition: mode.focal }} />
      </div>
      <div className="mode-page__body">
        <p className="mode-page__status reveal" style={{ '--i': 1 }}>
          <span className="mode-page__dot" aria-hidden="true" />
          Coming soon
        </p>
        <h1 id="mode-title" className="mode-page__title reveal" style={{ '--i': 2 }}>
          {mode.title}
        </h1>
        <p className="mode-page__lead reveal" style={{ '--i': 3 }}>
          {mode.blurb}
        </p>
        <p className="mode-page__note reveal" style={{ '--i': 4 }}>
          {what} is on its way. Check back soon.
        </p>
        <div className="reveal" style={{ '--i': 5 }}>
          <Link to="/" className="button button--primary">
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
              <path d="M16 10H5M9 5.5 4.5 10 9 14.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back to home
          </Link>
        </div>
      </div>
    </section>
  );
}
