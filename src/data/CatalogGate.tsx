import { Component, type ReactNode, Suspense, use, useState } from 'react';
import { Link } from 'react-router';
import type { Catalog, ModeId } from '../domain/model.ts';
import { CatalogLoadError, loadCatalog } from './catalog.ts';
import { loadModeCatalog, retryModeCatalog } from './modeCatalog.ts';

interface CatalogGateProps {
  /** Squelette affiché pendant le chargement : même géométrie que la page, sans saut à l'arrivée. */
  fallback: ReactNode;
  /** Titre de l'erreur (« The tier list could not open »). */
  errorTitle: string;
  /** Éditeur : charge aussi les emotes, les icônes ou les dates de ce mode (T19). Sinon, les skins seuls. */
  mode?: ModeId;
  children: (catalog: Catalog) => ReactNode;
}

/**
 * Catalogue chargé (Suspense + `use`) pour l'éditeur et les sélecteurs (T08, T09). Échec : message clair
 * et « Retry », qui oublie d'abord la promesse rejetée (`retryCatalog`) puis remonte la frontière.
 */
export function CatalogGate({ fallback, errorTitle, mode, children }: CatalogGateProps) {
  const [attempt, setAttempt] = useState(0);
  return (
    <CatalogErrorBoundary
      key={`${mode ?? ''}:${attempt}`}
      title={errorTitle}
      onRetry={() => {
        retryModeCatalog();
        setAttempt((n) => n + 1);
      }}
    >
      <Suspense fallback={fallback}>
        <Loaded mode={mode}>{children}</Loaded>
      </Suspense>
    </CatalogErrorBoundary>
  );
}

function Loaded({ mode, children }: { mode: ModeId | undefined; children: (catalog: Catalog) => ReactNode }) {
  return children(use<Catalog>(mode ? loadModeCatalog(mode) : loadCatalog()));
}

interface BoundaryProps {
  title: string;
  children: ReactNode;
  onRetry: () => void;
}

/** Catalogue injoignable ou invalide : message clair et « Retry », jamais un écran blanc. */
class CatalogErrorBoundary extends Component<BoundaryProps, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <CatalogProblem
        title={error instanceof CatalogLoadError ? 'Catalog unavailable' : this.props.title}
        text={
          error instanceof CatalogLoadError
            ? "We couldn't load the catalog. Your drafts are safe on this device and will reopen as soon as it loads."
            : 'Something went wrong while opening this page. Your drafts are safe on this device.'
        }
        onRetry={this.props.onRetry}
      />
    );
  }
}

interface ProblemProps {
  title: string;
  text: string;
  onRetry?: () => void;
  /** Action secondaire (lien), en plus de « Back to home ». */
  action?: { readonly label: string; readonly to: string };
}

/**
 * Panneau d'erreur commun (maquette : State — catalog unavailable) : icône, titre, texte, « Try again »
 * ou une action, et le retour à l'accueil.
 */
export function CatalogProblem({ title, text, onRetry, action }: ProblemProps) {
  return (
    <section className="los-ed">
      <div className="los-panel los-error" role="alert" aria-labelledby="catalog-problem-title">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M12 3.5 2.5 20h19z" />
          <path d="M12 10v4.5M12 17.2v.3" />
        </svg>
        <h1 id="catalog-problem-title" className="los-h3">
          {title}
        </h1>
        <p className="los-muted">{text}</p>
        <div className="los-actions" style={{ marginTop: 0, justifyContent: 'center' }}>
          {onRetry && (
            <button type="button" className="los-btn los-btn-primary" onClick={onRetry}>
              Try again
            </button>
          )}
          {action && (
            <Link to={action.to} className="los-btn los-btn-primary">
              {action.label}
            </Link>
          )}
          {!onRetry && (
            <Link to="/" className="los-btn">
              Back to home
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
