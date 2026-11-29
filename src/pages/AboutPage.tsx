// T15 — Page « About » (en anglais) : projet de fan gratuit, sans compte ni pistage, sources et crédits, mentions
// légales à l'identique (docs/policy.md §3), contact. Pas de vue dans la maquette : la page reprend ses composants
// (.los-page, .los-back, .los-h2, .los-lede, .los-panel, .los-h3) ; écart documenté dans design/claude/design.md.
import { Link } from 'react-router';
import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import { useCatalogInfo } from '../data/catalog.ts';
import { CONTACT_HANDLE, SOCIAL_LINKS } from '../contact.ts';
import { LEGAL_JIBBER_JABBER_NOTICE, PRODUCT_NAME, RIOT_NOTICE, SOURCE_CREDITS } from '../legal.ts';
import { formatDate } from '../ui/format.ts';

export function AboutPage() {
  useDocumentTitle('About');
  const info = useCatalogInfo();
  return (
    <section className="los-page" aria-labelledby="about-title">
      <Link to="/" className="los-back">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        All tier lists
      </Link>
      <h1 className="los-h2" id="about-title">
        About {PRODUCT_NAME}
      </h1>
      <p className="los-lede">An independent fan site for ranking League of Legends PC skin artwork in your own tier lists.</p>

      <div className="los-about-grid">
        <section className="los-panel los-about-card" aria-labelledby="about-how">
          <h2 className="los-h3" id="about-how">
            Free, with no account
          </h2>
          <ul className="los-about-list">
            <li>Free, with no ads, no payments and no sign-up.</li>
            <li>Your tier lists stay in this browser (local storage). Nothing is sent anywhere.</li>
            <li>No analytics, no cookies, no tracking.</li>
            <li>The skin catalog follows each patch on its own, usually within a few hours.</li>
          </ul>
        </section>

        <section className="los-panel los-about-card" aria-labelledby="about-data">
          <h2 className="los-h3" id="about-data">
            Data and artwork
          </h2>
          <p className="los-about-text">{SOURCE_CREDITS}</p>
          <p className="los-about-text los-muted">Artwork is shown straight from Data Dragon, never copied or altered.</p>
          {info && (
            <p className="los-about-text los-muted">
              Catalog: patch {info.version}, {info.skins} skins and {info.champions} champions, updated {formatDate(info.syncedAt)}.
            </p>
          )}
        </section>

        <section className="los-panel los-about-card" aria-labelledby="about-legal">
          <h2 className="los-h3" id="about-legal">
            Legal
          </h2>
          <p className="los-about-text">{RIOT_NOTICE}</p>
          <p className="los-about-text">{LEGAL_JIBBER_JABBER_NOTICE}</p>
        </section>

        <section className="los-panel los-about-card" aria-labelledby="about-contact">
          <h2 className="los-h3" id="about-contact">
            Contact
          </h2>
          <p className="los-about-text los-muted">Made by {CONTACT_HANDLE}. Questions, ideas or a broken skin? Reach out here:</p>
          <ul className="los-socials">
            {SOCIAL_LINKS.map((s) => (
              <li key={s.network}>
                {/* Nom accessible = texte visible, dans l'ordre (WCAG 2.5.3) : « ibluestarz on X (opens in a new tab) ». */}
                <a className="los-social" href={s.href} target="_blank" rel="noopener noreferrer">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                    <path d={s.iconPath} />
                  </svg>
                  <span className="los-social-name">{CONTACT_HANDLE}</span>
                  <span className="los-sr"> on </span>
                  <span className="los-social-net">{s.network}</span>
                  <span className="los-sr"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
