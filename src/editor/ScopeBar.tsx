import { Link, useNavigate } from 'react-router';
import { editPath, selectPath } from '../app/scopeUrl.ts';
import { RARITIES } from '../catalog/schema.ts';
import { canonicalize, type Catalog, type Draft, indexCatalog, rankedKeys, type Selection } from '../domain/index.ts';
import { useToast } from '../feedback/context.ts';
import { openNeighbour } from './draftStore.ts';
import { EDIT, NOUN } from './scopeLabels.ts';

interface Chip {
  readonly id: string | number;
  readonly label: string;
}

const NAME_ORDER = new Intl.Collator('en', { sensitivity: 'base' });

function chipsOf(catalog: Catalog, sel: Selection): Chip[] {
  const index = indexCatalog(catalog);
  switch (sel.mode) {
    case 'full':
    case 'best':
      return [];
    case 'single':
    case 'multi':
      // Ordre du titre (« Fizz + Swain ») et de la maquette : par nom, pas par identifiant (T13).
      return sel.scope
        .map((id) => ({ id, label: index.champions.get(id)?.name ?? String(id) }))
        .sort((a, b) => NAME_ORDER.compare(a.label, b.label));
    case 'lines':
      return sel.scope.map((id) => ({ id, label: index.families.get(id)?.name ?? id }));
    case 'rarity': {
      // Ordre d'affichage du §4 (Transcendent → Standard), pas l'ordre de la clé.
      const chosen = new Set<string>(sel.scope);
      return RARITIES.filter((r) => chosen.has(r.id)).map((r) => ({ id: r.id, label: r.label }));
    }
  }
}



interface ScopeBarProps {
  catalog: Catalog;
  selection: Selection;
  draft: Draft;
}

/**
 * Pastilles du périmètre sous le titre de l'éditeur (T09 étape 4, maquette : .los-scope). Retirer une pastille
 * ouvre le brouillon voisin, ou le crée en reprenant les rangs (`carryOver`) ; « Edit skin lines » (etc.)
 * rouvre le sélecteur pré-rempli. Une pastille seule n'est pas amovible (bouton désactivé, comme la maquette).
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
    <div className="los-scope" role="group" aria-label="Tier list scope">
      <span className="los-scope-label">{NOUN[selection.mode]}</span>
      <div className="los-chips">
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className="los-chip"
            disabled={!removable}
            aria-label={removable ? `Remove ${chip.label} from this tier list` : undefined}
            onClick={() => {
              remove(chip);
            }}
          >
            <span translate={selection.mode === 'rarity' ? undefined : 'no'}>{chip.label}</span>
            {removable && (
              <span className="los-chip-x" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" focusable="false">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </span>
            )}
          </button>
        ))}
      </div>
      <Link to={selectPath(selection.mode, catalog, selection)} className="los-btn los-btn-quiet">
        {EDIT[selection.mode]}
      </Link>
      {/* Ajout à la maquette (T09 C4) : d'un champion seul, passer à la comparaison sans repartir de l'accueil. */}
      {selection.mode === 'single' && (
        <Link to={selectPath('multi', catalog, selection)} className="los-btn los-btn-quiet">
          Add champions
        </Link>
      )}
    </div>
  );
}
