import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import { ModeCard } from '../components/ModeCard.tsx';
import { useCatalogInfo } from '../data/catalog.ts';
import { useDraftSummary } from '../editor/draftStore.ts';
import { MODES } from '../home/modes.ts';

/** Accueil (maquette : Home — dark / light, Mobile — home) : titre, promesse, chiffres du catalogue, huit modes. */
export function HomePage() {
  useDocumentTitle('Choose a tier list');
  // « Draft: N ranked » : dernier brouillon ouvert de chaque mode (T11), lu sans attendre le catalogue.
  const drafts = useDraftSummary();
  const info = useCatalogInfo();

  return (
    <section className="los-home" aria-labelledby="home-title">
      <div className="los-home-head">
        <div>
          <h1 className="los-h1" id="home-title">
            Choose a tier list
          </h1>
          <p className="los-lede">Rank League of Legends splash art your way. No account needed — your drafts stay on this device.</p>
        </div>
        <p className="los-muted" aria-live="polite">
          {info ? `${info.champions} champions · ${info.skins} skins · ${info.listedLines} skin lines` : ' '}
        </p>
      </div>
      <nav className="los-modes" aria-label="Tier list modes">
        {MODES.map((mode, index) => (
          <ModeCard key={mode.id} mode={mode} priority={index === 0} draftCount={drafts[mode.id]?.ranked} />
        ))}
      </nav>
    </section>
  );
}
