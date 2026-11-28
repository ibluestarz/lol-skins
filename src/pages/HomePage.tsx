import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import { ModeCard } from '../components/ModeCard.tsx';
import { useDraftSummary } from '../editor/draftStore.ts';
import { MODES } from '../home/modes.ts';
import { PRODUCT_NAME } from '../legal.ts';
import './HomePage.css';

export function HomePage() {
  useDocumentTitle('Choose a tier list');
  // « Draft: N ranked » : dernier brouillon ouvert de chaque mode (T11), lu sans attendre le catalogue.
  const drafts = useDraftSummary();

  return (
    <div className="home">
      <div className="home__intro">
        <h1 className="wordmark home__title reveal" style={{ '--i': 0 }}>
          {PRODUCT_NAME}
        </h1>
        <h2 id="modes-title" className="home__subtitle reveal" style={{ '--i': 1 }}>
          Choose a tier list
        </h2>
      </div>
      <ul className="mode-grid" aria-labelledby="modes-title">
        {MODES.map((mode, index) => (
          <li key={mode.id} className="mode-grid__item reveal" data-mode={mode.id} style={{ '--i': index + 2 }}>
            <ModeCard mode={mode} priority={index === 0} draftCount={drafts[mode.id]?.ranked} />
          </li>
        ))}
      </ul>
    </div>
  );
}
