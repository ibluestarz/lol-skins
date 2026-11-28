import { Link } from 'react-router';
import { PRODUCT_NAME } from '../legal.ts';
import { SaveStatus } from './SaveStatus.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import './Header.css';

export type HeaderVariant = 'home' | 'selector' | 'editor' | 'plain';

interface HeaderProps {
  variant: HeaderVariant;
  /** Nom de la page courante (fil d'Ariane), hors accueil. */
  current?: string | undefined;
}

/**
 * En-tête commun. À l'accueil, le nom du produit est le titre de la page (dans <main>) :
 * l'en-tête n'affiche alors que la bascule. Ailleurs, le nom ramène à l'accueil
 * (sans effacer le brouillon) et le fil indique le mode. L'état de sauvegarde (T11) précède la bascule.
 */
export function Header({ variant, current }: HeaderProps) {
  return (
    <header className="site-header" data-variant={variant}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="site-header__inner">
        {variant === 'home' ? (
          <p className="site-header__tag">Fan-made tier lists</p>
        ) : (
          <nav className="crumbs" aria-label="Breadcrumb">
            <ol>
              <li>
                <Link to="/" className="wordmark wordmark--link">
                  {PRODUCT_NAME}
                </Link>
              </li>
              {current && (
                <li>
                  <span className="crumbs__sep" aria-hidden="true">
                    /
                  </span>
                  <span className="crumbs__current" aria-current="page">
                    {current}
                  </span>
                </li>
              )}
            </ol>
          </nav>
        )}
        <SaveStatus editor={variant === 'editor'} />
        <div className="site-header__actions">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
