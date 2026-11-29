import { Link } from 'react-router';
import { useCatalogInfo } from '../data/catalog.ts';
import { LEGAL_JIBBER_JABBER_NOTICE, PRODUCT_NAME, RIOT_NOTICE, SOURCE_CREDITS } from '../legal.ts';
import { formatDate } from '../ui/format.ts';

/**
 * Pied de page (maquette : .los-foot) : provenance du catalogue, puis les mentions de docs/policy.md §3,
 * à l'identique, sur toutes les pages et dans les deux thèmes.
 */
export function Footer() {
  const info = useCatalogInfo();
  return (
    <footer className="los-foot">
      {info && (
        <p>
          <strong style={{ color: 'var(--text)' }}>Catalog patch:</strong> {info.version} · <strong style={{ color: 'var(--text)' }}>Last updated:</strong>{' '}
          {formatDate(info.syncedAt)} · {info.skins} skins, {info.champions} champions, {info.listedLines} skin lines listed · source: Data Dragon {info.version},
          CommunityDragon {info.cdragonPatch}
        </p>
      )}
      <p>{RIOT_NOTICE}</p>
      <p>{LEGAL_JIBBER_JABBER_NOTICE}</p>
      <p>{SOURCE_CREDITS}</p>
      {/* T15 : accès à la page About (contact, sources, mentions). Écart à la maquette documenté dans design.md. */}
      <p>
        <Link to="/about" className="los-foot-link">
          About {PRODUCT_NAME}
        </Link>
      </p>
    </footer>
  );
}
