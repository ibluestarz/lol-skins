import { Component, type ReactNode, Suspense, use, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CatalogLoadError, loadCatalog, retryCatalog } from '../data/catalog.ts';
import { canonicalize } from '../domain/index.ts';
import type { ModeInfo } from '../home/modes.ts';
import { Editor } from './Editor.tsx';
import './EditorPage.css';

/**
 * `/edit/full` et `/edit/best` (T08). Les modes à périmètre passeront par ici quand T09 décodera `:scope`
 * en `Selection` (`<Editor selection={…} />`).
 */
export default function EditorPage({ mode }: { mode: ModeInfo }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <CatalogErrorBoundary
      key={attempt}
      onRetry={() => {
        retryCatalog();
        setAttempt((n) => n + 1);
      }}
    >
      <Suspense fallback={<EditorSkeleton title={mode.title} />}>
        <LoadedEditor mode={mode} />
      </Suspense>
    </CatalogErrorBoundary>
  );
}

function LoadedEditor({ mode }: { mode: ModeInfo }) {
  const catalog = use(loadCatalog());
  const selection = useMemo(() => canonicalize(catalog, mode.id, []), [catalog, mode.id]);
  return <Editor catalog={catalog} selection={selection} />;
}

/** Squelette : la même géométrie que l'éditeur, sans saut à l'arrivée du catalogue. */
function EditorSkeleton({ title }: { title: string }) {
  return (
    <div className="editor editor--loading" aria-busy="true">
      <header className="editor__head">
        <div className="editor__heading">
          <p className="editor__eyebrow">Tier list</p>
          <h1 className="editor__title">{title}</h1>
          <p className="editor__meta" role="status">
            Loading the skin catalog…
          </p>
        </div>
      </header>
      <ol className="board__tiers" aria-hidden="true">
        {['S', 'A', 'B', 'C', 'D'].map((label, i) => (
          <li key={label} className="tier tier--skeleton" style={{ '--i': i }}>
            <div className="tier__label">
              <span className="tier__name">{label}</span>
            </div>
            <div className="tier__cards" />
            <span className="tier__menu" />
          </li>
        ))}
      </ol>
    </div>
  );
}

interface BoundaryProps {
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
      <section className="editor-error" role="alert" aria-labelledby="editor-error-title">
        <h1 id="editor-error-title" className="editor-error__title">
          The tier list could not open
        </h1>
        <p className="editor-error__text">
          {error instanceof CatalogLoadError ? error.message : 'Something went wrong while opening the editor.'} Your other tier lists are not affected.
        </p>
        <div className="editor-error__actions">
          <button type="button" className="button button--primary" onClick={this.props.onRetry}>
            Retry
          </button>
          <Link to="/" className="button">
            Back to home
          </Link>
        </div>
      </section>
    );
  }
}
