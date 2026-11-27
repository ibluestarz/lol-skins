import { LEGAL_JIBBER_JABBER_NOTICE, PRODUCT_NAME, RIOT_NOTICE, SOURCE_CREDITS } from './legal.ts';

// Page d'attente de T03 : T04 la remplace par l'accueil à six choix et la bascule de thème.
export function App() {
  return (
    <div className="shell">
      <main id="main" className="hero" aria-labelledby="hero-title">
        <p className="hero__eyebrow reveal">Fan-made tier lists</p>
        <h1 id="hero-title" className="hero__title reveal">
          {PRODUCT_NAME}
        </h1>
        <p className="hero__lead reveal">
          Rank every League of Legends skin — your whole collection, the best skin per champion, skin lines, or rarities.
        </p>
        <p className="hero__status reveal">
          <span className="hero__dot" aria-hidden="true" />
          Coming soon
        </p>
      </main>
      <footer className="legal">
        <p>{RIOT_NOTICE}</p>
        <p>{LEGAL_JIBBER_JABBER_NOTICE}</p>
        <p>{SOURCE_CREDITS}</p>
      </footer>
    </div>
  );
}
