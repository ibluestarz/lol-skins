import { Link } from 'react-router';
import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import { Footer } from '../components/Footer.tsx';
import { Header } from '../components/Header.tsx';

function NotFoundContent() {
  useDocumentTitle('Page not found');
  return (
    <section className="los-ed">
      <div className="los-panel los-error" aria-labelledby="not-found-title">
        <p className="los-label" style={{ margin: 0 }}>
          404
        </p>
        <h1 id="not-found-title" className="los-h3">
          Page not found
        </h1>
        <p className="los-muted">This address doesn’t match any tier list. Pick one from the home page.</p>
        <Link to="/" className="los-btn los-btn-primary">
          All tier lists
        </Link>
      </div>
    </section>
  );
}

/** Adresse inconnue. `standalone` : rendu hors du layout (erreur de route), avec sa propre coquille. */
export function NotFoundPage({ standalone = false }: { standalone?: boolean }) {
  if (!standalone) return <NotFoundContent />;
  return (
    <div className="los">
      <div className="los-shell">
        <Header variant="plain" />
        <main id="main" tabIndex={-1} style={{ flex: 1, minWidth: 0 }}>
          <NotFoundContent />
        </main>
        <Footer />
      </div>
    </div>
  );
}
