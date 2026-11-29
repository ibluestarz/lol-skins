import { type KeyboardEvent, useId, useMemo, useRef, useState } from 'react';
import { imageUrl } from '../catalog/images.ts';
import { CloseButton, Dialog } from '../components/Dialog.tsx';
import { type Catalog, type CardKey, type Champion, type Draft, indexCatalog, type SkinId } from '../domain/index.ts';
import { initials, splitYear } from './cardText.ts';
import { positionOf } from './dnd.ts';
import { RarityIcon } from './RarityIcon.tsx';
import { currentSkinId, pickerOptions, type SkinOption } from './skinPicker.ts';

interface SkinPickerProps {
  open: boolean;
  /** Champion dont on choisit le skin (mode `best`) ; gardé après la fermeture pour l'animation de sortie. */
  cardKey: CardKey | null;
  draft: Draft;
  catalog: Catalog;
  onChoose: (key: CardKey, skinId: SkinId) => void;
  /** « Move <champion> to… » : ferme le sélecteur et ouvre MoveDialog. */
  onMove: (key: CardKey) => void;
  onClose: () => void;
}

/**
 * Galerie de skins (T10, maquette : Skin picker open — Swain, Mobile — skin picker sheet) : grand aperçu à
 * gauche, grille de splashs à droite ; sans aperçu sous 1100 px ; panneau bas à deux colonnes sous 700 px.
 * Choisir un skin ne change jamais la place du champion (même clé de carte).
 */
export function SkinPicker({ open, cardKey, draft, catalog, onChoose, onMove, onClose }: SkinPickerProps) {
  const titleId = useId();
  const champion = cardKey === null ? undefined : indexCatalog(catalog).champions.get(cardKey);
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} className="is-gallery">
      {cardKey !== null && champion && (
        <PickerBody
          key={`${cardKey}:${String(open)}`}
          titleId={titleId}
          cardKey={cardKey}
          champion={champion}
          draft={draft}
          catalog={catalog}
          onChoose={onChoose}
          onMove={onMove}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

interface PickerBodyProps extends Omit<SkinPickerProps, 'open' | 'cardKey'> {
  titleId: string;
  cardKey: CardKey;
  champion: Champion;
}

function PickerBody({ titleId, cardKey, champion, draft, catalog, onChoose, onMove, onClose }: PickerBodyProps) {
  const options = useMemo(() => pickerOptions(catalog, cardKey), [catalog, cardKey]);
  const current = currentSkinId(catalog, draft, cardKey);
  /** Option qui porte l'arrêt de tabulation (tabindex mobile) : le choix actuel au départ. */
  const [focused, setFocused] = useState<SkinId | null>(current);
  /** Option survolée à la souris ; sinon l'aperçu suit le focus. */
  const [hovered, setHovered] = useState<SkinId | null>(null);
  const gridRef = useRef<HTMLUListElement>(null);

  const shownId = hovered ?? focused ?? current;
  const shown = options.find((o) => o.skin.id === shownId) ?? options[0];
  const currentOption = options.find((o) => o.skin.id === current);
  const count = options.length;
  const place = positionOf(draft, cardKey);

  /** Flèches, Début et Fin dans la grille ; Haut et Bas sautent d'une ligne (colonnes mesurées). */
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const buttons = [...(gridRef.current?.querySelectorAll<HTMLButtonElement>('[data-skin-id]') ?? [])];
    const at = buttons.indexOf(event.currentTarget);
    if (at < 0) return;
    const top = buttons[0]?.offsetTop ?? 0;
    const cols = Math.max(1, buttons.filter((b) => b.offsetTop === top).length);
    const moves: Record<string, number> = {
      ArrowRight: at + 1,
      ArrowLeft: at - 1,
      ArrowDown: at + cols,
      ArrowUp: at - cols,
      Home: 0,
      End: buttons.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[Math.min(Math.max(next, 0), buttons.length - 1)]?.focus();
  };

  return (
    <>
      <div className="los-gal-head">
        <div>
          <h2 className="los-h3" id={titleId} style={{ fontSize: 24 }}>
            Choose a skin for <span translate="no">{champion.name}</span>
          </h2>
          <p className="los-muted">
            {count === 1 ? '1 skin' : `${count} skins`}, base skin first · Current: {currentOption?.skin.isBase === false ? currentOption.skin.name : 'Base skin'}
          </p>
        </div>
        <CloseButton onClose={onClose} />
      </div>

      <div className="los-gal-body">
        {/* Visuel seulement : chaque option porte déjà son nom, sa rareté et son état « choisi ». */}
        {shown && <Preview option={shown} champion={champion} current={shown.skin.id === current} />}

        <ul ref={gridRef} className="los-gal-grid" aria-label={`${champion.name} skins`}>
          {options.map((option) => {
            const id = option.skin.id;
            const isCurrent = id === current;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="los-pick"
                  data-skin-id={id}
                  aria-current={isCurrent || undefined}
                  tabIndex={id === (focused ?? current) ? 0 : -1}
                  data-autofocus={isCurrent || undefined}
                  onFocus={() => {
                    setFocused(id);
                  }}
                  onKeyDown={onKeyDown}
                  onMouseEnter={() => {
                    setHovered(id);
                  }}
                  onMouseLeave={() => {
                    setHovered(null);
                  }}
                  onClick={() => {
                    onChoose(cardKey, id);
                  }}
                >
                  <span className="los-pick-art" aria-hidden="true">
                    <Splash champion={champion} option={option} />
                    <RarityIcon rarity={option.rarity} base={option.skin.isBase} className="los-ri" />
                    {splitYear(option.label).year && <span className="los-card-year" data-year={splitYear(option.label).year} />}
                    {isCurrent && (
                      <span className="los-pick-check">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      </span>
                    )}
                  </span>
                  <span className="los-pick-name" translate="no">
                    {splitYear(option.label).name}
                  </span>{' '}
                  <span className="los-pick-meta">
                    <span className="los-rar">
                      <RarityIcon rarity={option.rarity} base={option.skin.isBase} className="los-ri-sm" />
                      {option.rarityLabel}
                    </span>
                  </span>
                  {/* L'année est sur l'illustration (masquée aux lecteurs d'écran) : lue après le texte visible (WCAG 2.5.3). */}
                  {splitYear(option.label).year && <span className="los-sr">, {splitYear(option.label).year} edition</span>}
                  {isCurrent && <span className="los-sr"> Current choice</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="los-pop-foot">
        <span className="los-muted">{place ? `In tier ${place.label} · changing the skin keeps its place.` : 'Unranked · drag the card or use Move to place it.'}</span>
        <button
          type="button"
          className="los-btn"
          aria-haspopup="dialog"
          onClick={() => {
            onMove(cardKey);
          }}
        >
          {`Move ${champion.name} to…`}
        </button>
      </div>
    </>
  );
}

function Preview({ option, champion, current }: { option: SkinOption; champion: Champion; current: boolean }) {
  return (
    <div className="los-preview" aria-hidden="true">
      <div className="los-preview-art">
        <Splash key={option.skin.id} champion={champion} option={option} eager alt />
        {splitYear(option.label).year && <span className="los-card-year is-large" data-year={splitYear(option.label).year} />}
      </div>
      <div>
        <p className="los-preview-name" translate="no">
          {splitYear(option.label).name}
        </p>
        <div className="los-preview-meta" style={{ marginTop: 8 }}>
          <span className="los-rar">
            <RarityIcon rarity={option.rarity} base={option.skin.isBase} className="los-ri-md" />
            {option.rarityLabel}
          </span>
          {option.families.length > 0 && <span translate="no">{option.families.join(' · ')}</span>}
          {current && (
            <span className="los-current-tag">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              Current choice
            </span>
          )}
        </div>
      </div>
      <p className="los-muted">Hover or focus a skin to preview it. Click a card to choose it.</p>
    </div>
  );
}

/** Splash entier (ratio 1215/717, cadré 50 % 30 %) ; initiales et nom du skin si l'image manque. */
function Splash({ champion, option, eager = false, alt = false }: { champion: Champion; option: SkinOption; eager?: boolean; alt?: boolean }) {
  const src = imageUrl(champion, option.skin, 'splash');
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) {
    return (
      <span className="los-ph">
        <span className="los-ph-mono">{initials(champion.name)}</span>
        <span className="los-ph-note">{alt ? `Splash art · ${option.label}` : option.label}</span>
      </span>
    );
  }
  return (
    <img
      className="los-img"
      src={src}
      alt={alt ? `${option.label} splash art` : ''}
      width={1215}
      height={717}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      style={{ objectPosition: '50% 30%' }}
      onError={() => {
        setFailed(src);
      }}
    />
  );
}
