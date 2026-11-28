import { type KeyboardEvent, useId, useMemo, useRef, useState } from 'react';
import { imageUrl } from '../catalog/images.ts';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import { type Catalog, type CardKey, type Champion, type Draft, indexCatalog, type SkinId } from '../domain/index.ts';
import { initials } from './cardText.ts';
import { describePosition } from './dnd.ts';
import { RarityIcon } from './RarityIcon.tsx';
import { currentSkinId, pickerOptions, type SkinOption } from './skinPicker.ts';
import './SkinPicker.css';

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
 * Galerie de skins (T10) : grand aperçu à gauche, grille de splashs à droite ; panneau bas à deux colonnes,
 * sans aperçu, sous 700 px. Choisir un skin ne change jamais la place du champion (même clé de carte).
 */
export function SkinPicker({ open, cardKey, draft, catalog, onChoose, onMove, onClose }: SkinPickerProps) {
  const titleId = useId();
  const champion = cardKey === null ? undefined : indexCatalog(catalog).champions.get(cardKey);
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} className="skin-picker">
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
  const count = options.length;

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
    <div className="skin-picker__inner">
      <DialogHeader titleId={titleId} title={<>Choose a skin for <span translate="no">{champion.name}</span></>} onClose={onClose}>
        <p className="dialog__lead">
          {count === 1 ? '1 skin' : `${count} skins`} · Stays in {describePosition(draft, cardKey)}
        </p>
      </DialogHeader>

      <div className="skin-picker__layout">
        {/* Visuel seulement : chaque option porte déjà son nom, sa rareté et « Current choice ». */}
        {shown && <Preview option={shown} champion={champion} current={shown.skin.id === current} />}

        <ul
          ref={gridRef}
          className="skin-picker__grid"
          aria-label={`${champion.name} skins`}
        >
          {options.map((option) => {
            const id = option.skin.id;
            const isCurrent = id === current;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="skin-option"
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
                  <Splash champion={champion} option={option} className="skin-option__art" />
                  <span className="skin-option__caption">
                    <span className="skin-option__name" translate="no">
                      {option.label}
                    </span>{' '}
                    <span className="skin-option__rarity">
                      <RarityIcon rarity={option.rarity} base={option.skin.isBase} className="skin-option__gem" />
                      {option.rarityLabel}
                    </span>
                  </span>
                  {isCurrent && (
                    <>
                      {' '}
                      <span className="skin-option__check">
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                          <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="visually-hidden">Current choice</span>
                      </span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <footer className="dialog__foot skin-picker__foot">
        <button
          type="button"
          className="button skin-picker__move"
          aria-haspopup="dialog"
          onClick={() => {
            onMove(cardKey);
          }}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Move <span translate="no">{champion.name}</span> to…
        </button>
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
      </footer>
    </div>
  );
}

function Preview({ option, champion, current }: { option: SkinOption; champion: Champion; current: boolean }) {
  return (
    <aside className="skin-preview" aria-hidden="true">
      {/* `key` : l'image et le texte repartent en fondu à chaque skin ciblé. */}
      <div key={option.skin.id} className="skin-preview__content">
        <Splash champion={champion} option={option} className="skin-preview__art" eager />
        <div className="skin-preview__text">
          <p className="skin-preview__rarity">
            <RarityIcon rarity={option.rarity} base={option.skin.isBase} className="skin-preview__gem" />
            {option.rarityLabel}
          </p>
          <p className="skin-preview__name" translate="no">
            {option.label}
          </p>
          {option.families.length > 0 && (
            <ul className="skin-preview__lines">
              {option.families.map((name) => (
                <li key={name} translate="no">
                  {name}
                </li>
              ))}
            </ul>
          )}
          {current ? (
            <p className="skin-preview__tag">
              <svg viewBox="0 0 16 16" width="14" height="14" focusable="false">
                <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Current choice
            </p>
          ) : (
            <p className="skin-preview__hint">Select to show this skin on the card</p>
          )}
        </div>
      </div>
    </aside>
  );
}

/** Splash entier (ratio 1215/717), en fondu à l'arrivée ; initiales si l'image manque. */
function Splash({ champion, option, className, eager = false }: { champion: Champion; option: SkinOption; className: string; eager?: boolean }) {
  const src = imageUrl(champion, option.skin, 'splash');
  const [state, setState] = useState<{ src: string; value: 'loading' | 'ready' | 'failed' }>({ src, value: 'loading' });
  const value = state.src === src ? state.value : 'loading';
  if (value === 'failed') {
    return (
      <span className={`${className} splash splash--missing`} aria-hidden="true">
        {initials(champion.name)}
      </span>
    );
  }
  return (
    <span className={`${className} splash`} data-state={value}>
      <img
        src={src}
        alt=""
        width={1215}
        height={717}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onLoad={() => {
          setState({ src, value: 'ready' });
        }}
        onError={() => {
          setState({ src, value: 'failed' });
        }}
      />
    </span>
  );
}
