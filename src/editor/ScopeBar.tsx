import { Link, useNavigate } from 'react-router';
import { editPath, selectPath } from '../app/scopeUrl.ts';
import { imageUrl } from '../catalog/images.ts';
import { RARITIES } from '../catalog/schema.ts';
import { canonicalize, type Catalog, type Draft, indexCatalog, rankedKeys, type Selection } from '../domain/index.ts';
import { useToast } from '../feedback/context.ts';
import { openNeighbour } from './draftStore.ts';
import { RarityIcon } from './RarityIcon.tsx';
import '../ui/chip.css';
import './ScopeBar.css';

interface Chip {
  readonly id: string | number;
  readonly label: string;
  readonly thumb?: string;
  readonly rarity?: (typeof RARITIES)[number]['id'];
}

function chipsOf(catalog: Catalog, sel: Selection): Chip[] {
  const index = indexCatalog(catalog);
  switch (sel.mode) {
    case 'full':
    case 'best':
      return [];
    case 'single':
    case 'multi':
      return sel.scope.map((id) => {
        const c = index.champions.get(id);
        const base = index.baseOf.get(id);
        return { id, label: c?.name ?? String(id), ...(c && base ? { thumb: imageUrl(c, base, 'loading') } : {}) };
      });
    case 'lines':
      return sel.scope.map((id) => ({ id, label: index.families.get(id)?.name ?? id }));
    case 'rarity': {
      // Ordre d'affichage du §4 (Transcendent → Standard), pas l'ordre de la clé.
      const chosen = new Set<string>(sel.scope);
      return RARITIES.filter((r) => chosen.has(r.id)).map((r) => ({ id: r.id, label: r.label, rarity: r.id }));
    }
  }
}

const NOUN = { single: 'Champion', multi: 'Champions', lines: 'Skin lines', rarity: 'Rarities' } as const;

interface ScopeBarProps {
  catalog: Catalog;
  selection: Selection;
  draft: Draft;
}

/**
 * Pastilles du périmètre sous le titre de l'éditeur (T09 étape 4). Retirer une pastille ouvre le brouillon
 * voisin, ou le crée en reprenant les rangs (`carryOver`) ; « Edit… » rouvre le sélecteur pré-rempli.
 * Le brouillon courant n'est jamais modifié : le remettre dans le périmètre le restaure tel quel.
 */
export function ScopeBar({ catalog, selection, draft }: ScopeBarProps) {
  const navigate = useNavigate();
  const toast = useToast();
  if (selection.mode === 'full' || selection.mode === 'best') return null;

  const chips = chipsOf(catalog, selection);
  const removable = chips.length > 1;
  const here = editPath(catalog, selection);

  const remove = (chip: Chip) => {
    const rest = (selection.scope as readonly (string | number)[]).filter((id) => id !== chip.id);
    const next = canonicalize(catalog, selection.mode, rest);
    const { draft: target, restored } = openNeighbour(draft, catalog, next);
    void navigate(editPath(catalog, next));
    const kept = rankedKeys(target).length;
    toast({
      id: 'scope',
      message: restored
        ? `Removed ${chip.label} · opened your ${target.title} list`
        : `Removed ${chip.label} · ${kept === 0 ? 'new list' : `${kept} ranked ${kept === 1 ? 'card' : 'cards'} kept`}`,
      duration: 6000,
      action: {
        label: 'Undo',
        onAction: () => {
          void navigate(here);
        },
      },
    });
  };

  return (
    <nav className="scope reveal" style={{ '--i': 1 }} aria-label="Tier list scope">
      <span className="scope__noun">{NOUN[selection.mode]}</span>
      <ul className="chip-list">
        {chips.map((chip) => (
          <li key={chip.id} className="scope-chip">
            {chip.thumb && <img className="scope-chip__thumb" src={chip.thumb} alt="" width={22} height={22} loading="lazy" decoding="async" />}
            {chip.rarity && <RarityIcon rarity={chip.rarity} className="scope-chip__gem" />}
            <span className="scope-chip__label" translate={selection.mode === 'rarity' ? undefined : 'no'}>
              {chip.label}
            </span>
            {removable && (
              <button
                type="button"
                className="scope-chip__remove"
                aria-label={`Remove ${chip.label}`}
                onClick={() => {
                  remove(chip);
                }}
              >
                <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" focusable="false">
                  <path d="m6 6 8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="scope__actions">
        {selection.mode === 'single' ? (
          <>
            <Link to={selectPath('single', catalog, selection)} className="scope__link">
              Change…
            </Link>
            <Link to={selectPath('multi', catalog, selection)} className="scope__link">
              Add champions…
            </Link>
          </>
        ) : (
          <Link to={selectPath(selection.mode, catalog, selection)} className="scope__link">
            Edit…
          </Link>
        )}
      </div>
    </nav>
  );
}
