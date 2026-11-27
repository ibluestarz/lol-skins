import { Link } from 'react-router';
import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import { Footer } from '../components/Footer.tsx';
import { Header } from '../components/Header.tsx';
import './ModePage.css';

function NotFoundContent() {
  useDocumentTitle('Page not found');
  return (
    <section className="mode-page mode-page--solo" aria-labelledby="not-found-title">
      <div className="mode-page__body">
        <p className="mode-page__status reveal">404</p>
        <h1 id="not-found-title" className="mode-page__title reveal" style={{ '--i': 1 }}>
          Page not found
        </h1>
        <p className="mode-page__note reveal" style={{ '--i': 2 }}>
          This address doesn’t match any tier list. Pick one from the home page.
        </p>
        <div className="reveal" style={{ '--i': 3 }}>
          <Link to="/" className="button button--primary">
            Back to home
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Adresse inconnue. `standalone` : rendu hors du layout (erreur de route), avec sa propre coquille. */
export function NotFoundPage({ standalone = false }: { standalone?: boolean }) {
  if (!standalone) return <NotFoundContent />;
  return (
    <div className="shell">
      <Header variant="plain" />
      <main id="main" tabIndex={-1} className="shell__main">
        <NotFoundContent />
      </main>
      <Footer />
    </div>
  );
}
