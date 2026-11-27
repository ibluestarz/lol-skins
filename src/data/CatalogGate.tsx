import { Component, type ReactNode, Suspense, use, useState } from 'react';
import { Link } from 'react-router';
import type { Catalog } from '../catalog/schema.ts';
import { CatalogLoadError, loadCatalog, retryCatalog } from './catalog.ts';
import './CatalogGate.css';

interface CatalogGateProps {
  /** Squelette affiché pendant le chargement : même géométrie que la page, sans saut à l'arrivée. */
  fallback: ReactNode;
  /** Titre de l'erreur (« The tier list could not open »). */
  errorTitle: string;
  children: (catalog: Catalog) => ReactNode;
}

/**
 * Catalogue chargé (Suspense + `use`) pour l'éditeur et les sélecteurs (T08, T09). Échec : message clair
 * et « Retry », qui oublie d'abord la promesse rejetée (`retryCatalog`) puis remonte la frontière.
 */
export function CatalogGate({ fallback, errorTitle, children }: CatalogGateProps) {
  const [attempt, setAttempt] = useState(0);
  return (
    <CatalogErrorBoundary
      key={attempt}
      title={errorTitle}
      onRetry={() => {
        retryCatalog();
        setAttempt((n) => n + 1);
      }}
    >
      <Suspense fallback={fallback}>
        <Loaded>{children}</Loaded>
      </Suspense>
    </CatalogErrorBoundary>
  );
}

function Loaded({ children }: { children: (catalog: Catalog) => ReactNode }) {
  return children(use(loadCatalog()));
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
    return <CatalogProblem title={this.props.title} text={`${error instanceof CatalogLoadError ? error.message : 'Something went wrong while loading the page.'} Your other tier lists are not affected.`} onRetry={this.props.onRetry} />;
  }
}

interface ProblemProps {
  title: string;
  text: string;
  onRetry?: () => void;
  /** Action secondaire (lien), en plus de « Back to home ». */
  action?: { readonly label: string; readonly to: string };
}

/** Panneau d'erreur commun (catalogue, périmètre inconnu). */
export function CatalogProblem({ title, text, onRetry, action }: ProblemProps) {
  return (
    <section className="editor-error" role="alert" aria-labelledby="editor-error-title">
      <h1 id="editor-error-title" className="editor-error__title">
        {title}
      </h1>
      <p className="editor-error__text">{text}</p>
      <div className="editor-error__actions">
        {onRetry && (
          <button type="button" className="button button--primary" onClick={onRetry}>
            Retry
          </button>
        )}
        {action && (
          <Link to={action.to} className="button button--primary">
            {action.label}
          </Link>
        )}
        <Link to="/" className="button">
          Back to home
        </Link>
      </div>
    </section>
  );
}
